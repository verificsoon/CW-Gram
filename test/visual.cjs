const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const publicDir = path.resolve(__dirname,'../public');
const now = Date.now();
const user = {id:'test-self',firstName:'Алексей',lastName:'Тестов',username:'@test',phone:'+70000000000',avatar:null,color:'#596b71',privacy:{},settings:{theme:'dark',fontSize:15},gifts:[],contacts:[],blocked:[],isAdmin:false,stars:0,ton:0};
const peer = {id:'test-peer',firstName:'Вера',lastName:'Тестова',username:'@testpeer',color:'#51676b',online:true,lastSeen:now};
const message = (id,senderId,text,minutes)=>({id,senderId,type:'text',text,createdAt:now-minutes*60000,readBy:['test-self','test-peer'],reactions:{}});
const chats = [
 {id:'test-dm',type:'dm',title:'Вера Тестова',color:'#51676b',peer,unread:2,members:[{id:user.id,name:user.firstName},{id:peer.id,name:peer.firstName}],messages:[message('m1',peer.id,'Привет! Проверяем новый интерфейс.',45),message('m2',user.id,'Отлично, как отображается на телефоне?',40),message('m3',peer.id,'Проверяем ширину текста, навигацию и сообщения.',32)]},
 {id:'test-group',type:'group',title:'Команда проекта',color:'#4c5468',unread:0,members:[{id:user.id,name:user.firstName},{id:peer.id,name:peer.firstName}],messages:[message('g1',peer.id,'Встреча в пятницу, в 15:00.',70)]},
 {id:'test-saved',type:'saved',title:'Избранное',color:'#495b62',pinned:true,unread:0,members:[{id:user.id,name:user.firstName}],messages:[message('s1',user.id,'Заметки для проекта',120)]},
 {id:'test-channel',type:'channel',title:'Новости команды',color:'#66695b',unread:0,members:[],messages:[]}
];
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const dir=path.resolve(__dirname,'../visual-screens');fs.mkdirSync(dir,{recursive:true});
 for(const [label,width,height] of [['mobile',393,852],['desktop',1440,900],['compact',320,640]]){
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',err=>errors.push(err.message));
  let requests=[];
  await page.route('http://cw.test/**',async route=>{
   const url=new URL(route.request().url()), pathname=url.pathname;
   if(pathname.startsWith('/api/')){
    requests.push(pathname);
    const data=pathname==='/api/auth/login'?{token:'visual-only-token',user}:pathname==='/api/auth/me'?{user}:pathname==='/api/chats'?{chats}:pathname==='/api/contacts'?{contacts:[peer],blocked:[]}:pathname==='/api/stories'?{stories:[{id:'sample-story',authorName:'Вера Тестова',authorAvatar:null,viewers:[],type:'text',text:'Тестовый просмотр',createdAt:now}]}:pathname==='/api/catalog'?{regular:[],nft:[],market:[]}:pathname.startsWith('/api/users/')?{user:{...user,gifts:[]}}:pathname.includes('/messages')?{message:message('sent-test',user.id,'Проверка отправки',0)}:{ok:true};
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
   }
   const name=pathname==='/'?'index.html':pathname.slice(1);
   if(!['index.html','styles.css','app.js'].includes(name))return route.fulfill({status:404,body:''});
   return route.fulfill({path:path.join(publicDir,name),contentType:name.endsWith('.html')?'text/html':name.endsWith('.css')?'text/css':'application/javascript'});
  });
  // Only test transport is stubbed. Production code has no fixture data or login bypass.
  await page.routeWebSocket('ws://cw.test/**',()=>{});
  await page.goto('http://cw.test/');
  await page.screenshot({animations:'disabled',path:path.join(dir,label+'-auth.png')});
  await page.click('#tab-reg'); await page.screenshot({animations:'disabled',path:path.join(dir,label+'-register.png')}); assert.equal(await page.locator('#auth-heading').textContent(),'Создать аккаунт');
  await page.click('#tab-login');
  await page.fill('#l-phone','+70000000000');await page.fill('#l-pass','test-only');await page.fill('#l-cloud','test-only');await page.click('#btn-login');
  await page.waitForSelector('#chats-list .c-row');
  await page.screenshot({animations:'disabled',path:path.join(dir,label+'-list.png')});
  assert.ok(await page.locator('#chats-list .c-row').count() === 4);
  await page.click('[data-chat-id="test-dm"]'); await page.waitForSelector('#chat-room:not(.hidden)');
  await page.waitForFunction(()=>getComputedStyle(document.getElementById('chat-room')).opacity==='1');
  assert.equal(await page.locator('.msg-day').first().textContent(),'Сегодня');
  assert.equal(await page.evaluate(()=>{const r=document.getElementById('chat-room').getBoundingClientRect();return r.width>0 && r.height>0 && r.right<=innerWidth+1;}),true);
  await page.screenshot({animations:'disabled',path:path.join(dir,label+'-chat.png')});
  await page.fill('#m-inp','Черновик для Веры');
  await page.click('#chat-room .room-left .t-btn');await page.click('[data-chat-id="test-group"]');
  assert.equal(await page.locator('#m-inp').inputValue(),'');
  await page.click('#chat-room .room-left .t-btn');await page.click('[data-chat-id="test-dm"]');
  assert.equal(await page.locator('#m-inp').inputValue(),'Черновик для Веры');
  await page.fill('#m-inp','Проверка отправки');await page.click('#btn-send');await page.waitForTimeout(100);
  assert.equal(await page.locator('#m-inp').inputValue(),'');
  assert.ok(requests.some(p=>p.endsWith('/messages')));
  await page.click('#chat-room .room-left .t-btn');
  await page.click('#nav-profile'); await page.screenshot({animations:'disabled',path:path.join(dir,label+'-profile.png')});
  await page.click('#nav-settings'); await page.screenshot({animations:'disabled',path:path.join(dir,label+'-settings.png')});
  await page.evaluate(()=>{currentUser.settings.theme='light';applySettings();});
  await page.screenshot({animations:'disabled',path:path.join(dir,label+'-light.png')});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true);
  assert.deepEqual(errors,[]);
  console.log(label+': auth tabs, login API, list, chat, date label, drafts, send API, settings, light, no page errors');
  await page.close();
 }
 await browser.close();
})().catch(err=>{console.error(err);process.exit(1)});
