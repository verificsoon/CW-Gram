const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const { Pool } = require('pg');
const WebSocket = require('ws');
const dbUrl = process.env.DATABASE_URL;
assert.ok(dbUrl && new URL(dbUrl).hostname === '127.0.0.1' && new URL(dbUrl).pathname === '/cwgram_test', 'Run only against the isolated local CI database');
const port = '3001';
const base = 'http://127.0.0.1:' + port;
const env = { ...process.env, PORT: port, TELEGRAM_WEBHOOK_SECRET: randomBytes(32).toString('hex'), TELEGRAM_BOT_USERNAME: 'cw_test_bot', OWNER_PASS: randomBytes(24).toString('hex'), OWNER_CLOUD_PASS: randomBytes(24).toString('hex') };
const pool = new Pool({ connectionString: dbUrl });
let child, socket;
async function start() {
  child = spawn(process.execPath, ['server.js'], { env, stdio: 'inherit' });
  for (let i=0; i<80; i++) {
    if (child.exitCode !== null) throw new Error('Server exited');
    try { if ((await fetch(base+'/healthz')).ok) return; } catch {}
    await delay(250);
  }
  throw new Error('Server failed to start');
}
async function stop() {
  if (child && child.exitCode === null) {
    await new Promise(resolve => { child.once('exit',resolve); child.kill('SIGTERM'); });
  }
}
async function api(method, path, body, token, status=200) {
  const response = await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
  assert.equal(response.status,status,method+' '+path);
  return response.json();
}
(async()=>{
  try {
    await start();
    assert.equal((await api('GET','/healthz')).version,'1.0.0-market.1');
    assert.match(await (await fetch(base+'/')).text(), /application-version.*1\.0\.0-market\.1/);
    for(const file of ['/styles.css','/app.js']) assert.equal((await fetch(base+file)).status,200);
    await api('GET','/api/chats',null,null,401);
    assert.equal((await api('GET','/api/auth/registration')).enabled,true);
    const webhook=async(id,secret=env.TELEGRAM_WEBHOOK_SECRET)=>{
      const r=await fetch(base+'/api/telegram/webhook',{method:'POST',headers:{'Content-Type':'application/json','x-telegram-bot-api-secret-token':secret},body:JSON.stringify({message:{chat:{id,type:'private'},from:{id},text:'/start'}})});
      return {status:r.status,...await r.json()};
    };
    assert.equal((await webhook(100,'incorrect')).status,403);
    const creds=async n=>{const r=await webhook(100+n);assert.equal(r.status,200);return {phone:r.text.match(/\+888 \d{2}-\d{3}/)[0],code:r.text.match(/Код регистрации: (\d{6})/)[1],firstName:'Smoke'+n,username:'smoke'+n,password:randomBytes(16).toString('hex'),cloudPassword:randomBytes(16).toString('hex')}};
    const a=await creds(1), b={...await creds(2),password:'CWtest88',cloudPassword:'Cloud889'};
    assert.notEqual(a.phone,b.phone);
    const short=await api('POST','/api/auth/register',{...a,password:'123'},null,400);assert.match(short.error,/Основной пароль/);
    const same=await api('POST','/api/auth/register',{...a,cloudPassword:a.password},null,400);assert.match(same.error,/отличаться/);
    await api('POST','/api/auth/register',{...a,code:undefined},null,400);
    await api('POST','/api/auth/register',{...a,code:a.code==='123456'?'654321':'123456'},null,400);
    await api('POST','/api/auth/register',{...a,phone:'+15551234567'},null,400);
    await api('POST','/api/auth/register',{...a,phone:'+888 88-888'},null,409);
    await api('POST','/api/auth/register',{...a,username:'void'},null,409);
    await api('POST','/api/auth/register',{...a,username:'abcd'},null,409);
    const alice=await api('POST','/api/auth/register',a);
    const bob=await api('POST','/api/auth/register',b);
    await api('POST','/api/auth/register',{...a,username:'different'},null,409);
    assert.match((await webhook(101)).text,/уже связан/);
    assert.equal(alice.user.telegramId,undefined);
    const accountList=await api('POST','/api/auth/accounts',{tokens:[bob.token]},alice.token);
    assert.equal(accountList.limit,3);assert.deepEqual(accountList.accounts.map(a=>a.id),[alice.user.id,bob.user.id]);
    assert.equal(accountList.accounts[0].current,true);
    await api('POST','/api/auth/accounts',{tokens:['bogus']},alice.token,400);
    await api('POST','/api/auth/accounts',{tokens:[bob.token]},null,401);
    await api('PATCH','/api/profile',{username:'orbit'},alice.token,409);
    await api('PATCH','/api/profile',{username:'test'},alice.token,409);
    await api('PATCH','/api/profile/security',{currentPassword:a.password,newPhone:'+888 88-888'},alice.token,409);
    const login=await api('POST','/api/auth/login',a);
    assert.equal((await api('GET','/api/auth/me',null,login.token)).user.id,alice.user.id);
    assert.equal((await api('GET','/api/auth/sessions',null,login.token)).sessions.length,2);
    await api('GET','/api/admin/overview',null,login.token,403);
    const owner=await api('POST','/api/auth/login',{phone:'+8888888888888',password:env.OWNER_PASS,cloudPassword:env.OWNER_CLOUD_PASS});
    const marketGrant={targetUserId:alice.user.id,productId:'username:void',paid:true};
    const inventory=()=>api('GET','/api/market/inventory');
    assert.equal((await inventory()).items.find(p=>p.id==='username:void').status,'available');
    await api('POST','/api/admin/market/grant',marketGrant,alice.token,403);
    await api('POST','/api/admin/market/grant',{...marketGrant,paid:false},owner.token,400);
    const sold=await api('POST','/api/admin/market/grant',marketGrant,owner.token);
    assert.equal(sold.target.username,'@smoke1');
    assert.equal(sold.target.marketPurchases[0].value,'void');
    assert.equal((await inventory()).items.find(p=>p.id==='username:void').status,'sold');
    await api('POST','/api/admin/market/grant',{...marketGrant,targetUserId:bob.user.id},owner.token,409);
    assert.equal((await api('GET','/api/search?q=%40void',null,bob.token)).users[0].id,alice.user.id);
    assert.equal((await api('GET','/api/users/'+alice.user.id,null,bob.token)).user.marketPurchases[0].value,'void');
    assert.equal(alice.user.rating.level,0);
    const high=await api('POST','/api/admin/grant',{targetUserId:alice.user.id,action:'ratingLevel',amount:42},owner.token);
    assert.equal(high.target.rating.level,42);
    await api('POST','/api/admin/grant',{targetUserId:alice.user.id,action:'verified'},owner.token);
    assert.equal((await api('GET','/api/users/'+alice.user.id,null,bob.token)).user.verified,true);
    const ratingGrant={targetUserId:alice.user.id,action:'rating',amount:1500};
    await api('POST','/api/admin/grant',ratingGrant,alice.token,403);
    await api('POST','/api/admin/grant',{...ratingGrant,amount:'1.5'},owner.token,400);
    const grant=await api('POST','/api/admin/grant',ratingGrant,owner.token);
    assert.equal(grant.target.rating.level,3);
    assert.equal((await api('GET','/api/users/'+alice.user.id,null,bob.token)).user.rating.points,1500);
    await api('POST','/api/admin/grant',{targetUserId:alice.user.id,action:'stars',amount:100},owner.token);
    await api('POST','/api/gifts/buy',{kind:'regular',idOrSlug:'heart'},alice.token);
    assert.equal((await api('GET','/api/auth/me',null,alice.token)).user.rating.points,1515);
    const {chat}=await api('POST','/api/chats/dm',{peerId:bob.user.id},login.token);
    assert.equal((await api('GET','/api/chats',null,bob.token)).chats.find(c=>c.id===chat.id).peer.rating.points,1515);
    socket=new WebSocket('ws://127.0.0.1:'+port+'?token='+bob.token);
    await new Promise((resolve,reject)=>{socket.once('open',resolve);socket.once('error',reject);});
    const updatedRating = new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error('WebSocket rating timeout')),5000);
      socket.on('message', raw => {const e=JSON.parse(raw); if(e.event==='rating:update'){clearTimeout(timer);resolve(e.payload);}});
    });
    const directGrant=await api('POST','/api/admin/grant',{targetUserId:alice.user.id,action:'ratingLevel',amount:3},owner.token);
    assert.equal(directGrant.target.rating.level,3);
    assert.equal((await updatedRating).rating.points,1500);
    await api('POST','/api/gifts/buy',{kind:'regular',idOrSlug:'heart'},alice.token);
    const received = new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error('WebSocket message timeout')),5000);
      socket.on('message', raw => {const e=JSON.parse(raw); if(e.event==='message:new'){clearTimeout(timer);resolve(e.payload);}});
    });
    const text='isolated integration smoke test';
    await api('POST','/api/chats/'+chat.id+'/messages',{text},login.token);
    assert.equal((await received).message.text,text);
    assert.equal((await api('GET','/api/chats',null,bob.token)).chats.find(c=>c.id===chat.id).messages[0].text,text);
    // New feature integration: one-time support bonus, bot ownership, GRM privacy, channel and gifts.
    const systemChat=(await api('GET','/api/chats',null,bob.token)).chats.find(c=>c.botId==='cowin-verif');
    assert.ok(systemChat,'Onboarding bot exists immediately');
    await api('POST','/api/bots/cowin-verif/support',{},bob.token,400);
    await api('POST','/api/chats/'+systemChat.id+'/messages',{text:'/start'},bob.token);
    const support=await api('POST','/api/bots/cowin-verif/support',{},bob.token);
    assert.equal(support.user.stars,5000);
    assert.equal(support.user.supporter,true);
    assert.equal(support.user.verified,false);
    assert.equal((await api('POST','/api/bots/cowin-verif/support',{},bob.token)).user.stars,5000);
    const bot=(await api('POST','/api/bots',{name:'Test helper',start:'Ready',keyword:'ping',reply:'pong',fallback:'Unknown'},alice.token)).bot;
    await api('POST','/api/bots',{id:bot.id,name:'Wrong owner'},bob.token,404);
    const botChat=(await api('POST','/api/bots/'+bot.id+'/open',{},bob.token)).chat;
    await api('POST','/api/chats/'+botChat.id+'/messages',{text:'ping'},bob.token);
    assert.equal((await api('GET','/api/chats',null,bob.token)).chats.find(c=>c.id===botChat.id).messages.at(-1).text,'pong');
    const grm=(await api('POST','/api/admin/grant',{targetUserId:alice.user.id,action:'kcoin',amount:3.5},owner.token)).target;
    assert.equal(grm.kcoin,3.5);
    assert.equal((await api('GET','/api/users/'+alice.user.id,null,bob.token)).user.kcoin,null);
    const channel=(await api('POST','/api/chats/create',{type:'channel',title:'Smoke channel',isPublic:true},alice.token)).chat;
    await api('POST','/api/chats/'+channel.id+'/join',{},bob.token);
    await api('PATCH','/api/chats/'+channel.id+'/channel',{paidReactions:true,banner:'#364e5e',chatBackground:'#243548'},alice.token);
    await api('PATCH','/api/chats/'+channel.id+'/channel',{paidReactions:false},bob.token,403);
    await api('PATCH','/api/profile/style',{banner:'#685743',winterHat:true,showCoin:true,profileChannelId:channel.id},alice.token);
    const peer=await api('GET','/api/users/'+alice.user.id,null,bob.token);
    assert.equal(peer.user.kcoin,3.5);assert.equal(peer.user.winterHat,true);assert.equal(peer.channel.id,channel.id);
    assert.equal(peer.user.banner,'#685743');
    await api('PATCH','/api/profile/style',{banner:'javascript:alert(1)'},alice.token,400);
    const post=(await api('POST','/api/chats/'+channel.id+'/messages',{text:'Channel post'},alice.token)).message;
    await api('POST','/api/chats/'+channel.id+'/messages/'+post.id+'/stars',{amount:10},bob.token);
    assert.equal((await api('GET','/api/auth/me',null,bob.token)).user.stars,4990);
    await api('POST','/api/chats/'+channel.id+'/giveaway',{prize:'Example free prize'},alice.token);
    const draw=(await api('POST','/api/chats/'+channel.id+'/giveaway/draw',{},alice.token)).chat;
    assert.equal(draw.giveaway.winnerId,bob.user.id);
    await api('POST','/api/chats/'+channel.id+'/giveaway/draw',{},alice.token,409);
    const gift=(await api('GET','/api/users/'+alice.user.id,null,alice.token)).user.gifts[0];
    const sent=(await api('POST','/api/gifts/'+gift.uid+'/send',{chatId:chat.id,note:'Enjoy your gift!'},alice.token)).message;
    assert.equal(sent.text,'Enjoy your gift!');
    assert.equal(sent.giftSnapshot.ownerId,bob.user.id);
    const cat=await api('GET','/api/catalog',null,bob.token);
    assert.equal(cat.nft.length,126);assert.equal(cat.regular.length,26);assert.ok(cat.nft.some(g=>g.slug==='durovscap'));assert.ok(cat.nft.some(g=>g.slug==='newhoarsehorse'));assert.ok(!cat.nft.some(g=>g.slug==='astrofox'));
    await api('POST','/api/admin/grant',{targetUserId:alice.user.id,action:'gift',giftKind:'nft',giftKey:'lolpop',giftNum:12},owner.token);
    const collectible=(await api('GET','/api/users/'+alice.user.id,null,alice.token)).user.gifts.find(g=>g.slug==='lolpop');
    await api('POST','/api/gifts/'+collectible.uid+'/pin',{},alice.token);
    const extraLogin=await api('POST','/api/auth/login',b);
    const sessions=(await api('GET','/api/auth/sessions',null,bob.token)).sessions;
    const other=sessions.find(x=>!x.current);assert.match(other.id,/^[a-f0-9]{24}$/);
    await api('DELETE','/api/auth/sessions/'+other.id,null,bob.token);
    await api('GET','/api/auth/me',null,extraLogin.token,401);
    await api('POST','/api/admin/grant',{targetUserId:bob.user.id,action:'rating',amount:0},owner.token);
    await api('PATCH','/api/profile/settings',{snow:true},alice.token);
    const number=await api('POST','/api/admin/market/grant',{targetUserId:bob.user.id,productId:'number:88888',paid:true},owner.token);
    assert.equal(number.target.phone,'+888 88-888');
    assert.equal((await inventory()).items.find(p=>p.id==='number:88888').status,'sold');
    const numberLogin=await api('POST','/api/auth/login',{...b,phone:'+888 88-888'});
    assert.equal(numberLogin.user.id,bob.user.id);
    const appearance=await api('PATCH','/api/profile/settings',{wallpaper:'aurora'},alice.token);
    assert.equal(appearance.settings.wallpaper,'aurora');
    assert.equal((await api('PATCH','/api/profile/settings',{wallpaper:'invalid'},alice.token)).settings.wallpaper,'aurora');
    assert.equal(alice.user.founder,1);assert.equal(bob.user.founder,2);
    const help=(await api('GET','/api/chats',null,bob.token)).chats.find(c=>c.botId==='cw-support');
    await api('POST','/api/chats/'+help.id+'/messages',{text:'Help please'},bob.token);
    assert.ok((await api('GET','/api/chats',null,owner.token)).chats.find(c=>c.id===help.id).messages.some(m=>m.text==='Help please'));
    await api('POST','/api/admin/grant',{targetUserId:bob.user.id,action:'scam'},owner.token);
    assert.equal((await api('GET','/api/users/'+bob.user.id,null,alice.token)).user.scam,true);
    await api('POST','/api/admin/grant',{targetUserId:bob.user.id,action:'freeze'},owner.token);
    await api('POST','/api/chats/'+chat.id+'/messages',{text:'blocked'},bob.token,403);
    await api('POST','/api/admin/grant',{targetUserId:bob.user.id,action:'freeze'},owner.token);
    const tempChannel=(await api('POST','/api/chats/create',{type:'channel',title:'Delete test'},alice.token)).chat;
    await api('DELETE','/api/chats/'+tempChannel.id,{confirm:true},alice.token);
    assert.ok(!(await api('GET','/api/chats',null,alice.token)).chats.some(c=>c.id===tempChannel.id));
    await api('POST','/api/admin/grant',{targetUserId:alice.user.id,action:'gift',giftKind:'nft',giftKey:'cowin',giftNum:1},owner.token);
    await api('POST','/api/admin/grant',{targetUserId:bob.user.id,action:'gift',giftKind:'nft',giftKey:'cowin',giftNum:1},owner.token,409);
    const cowin=(await api('GET','/api/users/'+alice.user.id,null,alice.token)).user.gifts.find(g=>g.slug==='cowin');
    await api('POST','/api/gifts/'+cowin.uid+'/sale',{price:2,currency:'kcoin'},alice.token);
    await api('POST','/api/admin/grant',{targetUserId:bob.user.id,action:'kcoin',amount:3},owner.token);
    await api('POST','/api/gifts/'+cowin.uid+'/buy-market',{expectedPrice:2,expectedCurrency:'kcoin'},bob.token);
    assert.equal((await api('GET','/api/auth/me',null,bob.token)).user.kcoin,1);
    assert.equal((await api('GET','/api/auth/me',null,alice.token)).user.kcoin,5.5);
    const media=await api('POST','/api/upload',{dataUrl:'data:image/png;base64,iVBORw0KGgo=',fileName:'test.png'},alice.token);
    assert.equal((await fetch(base+media.url)).status,200);
    let persisted=false;
    for(let i=0;i<80;i++){
      const {rows}=await pool.query('SELECT payload FROM cwgram_state WHERE id=1');
      if(rows[0]?.payload?.chats?.[chat.id]?.messages?.some(m=>m.text===text)){persisted=true;break;}
      await delay(100);
    }
    assert.ok(persisted,'Message written to PostgreSQL');
    socket.close(); await stop(); await start();
    assert.equal((await api('GET','/api/chats',null,bob.token)).chats.find(c=>c.id===chat.id).messages[0].text,text);
    assert.equal((await api('GET','/api/auth/me',null,alice.token)).user.rating.points,1515);
    assert.equal((await api('GET','/api/auth/me',null,bob.token)).user.supporter,true);
    assert.equal((await inventory()).items.find(p=>p.id==='username:void').status,'sold');
    assert.equal((await inventory()).items.find(p=>p.id==='number:88888').status,'sold');
    assert.equal((await api('GET','/api/auth/me',null,alice.token)).user.marketPurchases[0].value,'void');
    assert.equal((await api('GET','/api/auth/me',null,alice.token)).user.settings.snow,true);
    assert.equal((await api('GET','/api/auth/me',null,alice.token)).user.settings.wallpaper,'aurora');
    assert.equal((await fetch(base+media.url)).status,200);
    if (process.env.CW_BROWSER_TEST === '1') await require('./rating-browser.cjs').checkRatingBrowser(base,bob.token,alice.user.id,owner.token);
    console.log('PASS: health, assets, registration, login, sessions, auth/admin checks, DM, WebSocket, PostgreSQL persistence and restart');
  } finally { if(socket) socket.terminate(); await stop(); await pool.end(); }
})().catch(err=>{console.error(err);process.exitCode=1;});

