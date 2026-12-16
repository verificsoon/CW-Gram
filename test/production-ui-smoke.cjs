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
const env = { ...process.env, PORT: port, OWNER_PASS: randomBytes(24).toString('hex'), OWNER_CLOUD_PASS: randomBytes(24).toString('hex') };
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
    assert.equal((await api('GET','/healthz')).version,'1.0.0-debug.10');
    assert.match(await (await fetch(base+'/')).text(), /application-version.*1\.0\.0-debug\.10/);
    for(const file of ['/styles.css','/app.js']) assert.equal((await fetch(base+file)).status,200);
    await api('GET','/api/chats',null,null,401);
    const creds = n => ({phone:'+888 12-34'+n,firstName:'Smoke'+n,username:'smoke'+n,password:randomBytes(16).toString('hex'),cloudPassword:randomBytes(16).toString('hex')});
    const a=creds(1), b=creds(2);
    const alice=await api('POST','/api/auth/register',a);
    const bob=await api('POST','/api/auth/register',b);
    await api('POST','/api/auth/register',{...a,username:'different',phone:'+88812341'},null,409);
    await api('POST','/api/auth/register',{...a,phone:'+15551234567'},null,400);
    const login=await api('POST','/api/auth/login',a);
    assert.equal((await api('GET','/api/auth/me',null,login.token)).user.id,alice.user.id);
    assert.equal((await api('GET','/api/auth/sessions',null,login.token)).sessions.length,2);
    await api('GET','/api/admin/overview',null,login.token,403);
    const owner=await api('POST','/api/auth/login',{phone:'+8888888888888',password:env.OWNER_PASS,cloudPassword:env.OWNER_CLOUD_PASS});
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
    if (process.env.CW_BROWSER_TEST === '1') await require('./rating-browser.cjs').checkRatingBrowser(base,bob.token,alice.user.id,owner.token);
    console.log('PASS: health, assets, registration, login, sessions, auth/admin checks, DM, WebSocket, PostgreSQL persistence and restart');
  } finally { if(socket) socket.terminate(); await stop(); await pool.end(); }
})().catch(err=>{console.error(err);process.exitCode=1;});

