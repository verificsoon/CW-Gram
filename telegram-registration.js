'use strict';
const crypto = require('node:crypto');
const {parseCwNumber} = require('./phone');
const market = require('./market');
const TTL=10*60*1000;
function config(env=process.env){
 const secret=env.TELEGRAM_WEBHOOK_SECRET||'', username=(env.TELEGRAM_BOT_USERNAME||'cw_gram_bot').replace(/^@/,'');
 return {enabled:/^[A-Za-z0-9_-]{32,256}$/.test(secret)&&/^[A-Za-z0-9_]{5,32}$/.test(username)&&/bot$/i.test(username),secret,username};
}
function authorized(value,c){if(!c.enabled||typeof value!=='string')return false;const a=Buffer.from(value),b=Buffer.from(c.secret);return a.length===b.length&&crypto.timingSafeEqual(a,b);}
function records(db){return db.telegramRegistrations ||= {};}
function pending(db,norm,now=Date.now()){return Object.values(records(db)).some(r=>!r.userId&&r.norm===norm&&r.expires>now);}
function hash(c,id,norm,code){return crypto.createHmac('sha256',c.secret).update(id+':'+norm+':'+code).digest('hex');}
function issue(db,message,c,now=Date.now()){
 if(!c.enabled||message?.chat?.type!=='private'||!Number.isSafeInteger(message.from?.id)||message.from.id<=0||message.from.id!==message.chat.id)return null;
 if(!/^\/(start|code)(?:@\w+)?(?:\s.*)?$/.test(message.text||''))return 'Нажмите /start для регистрации в CW-Gram.';
 const id=String(message.from.id),rows=records(db),old=rows[id];
 const linked=Object.values(db.users).find(u=>u.telegramId===id||u.id===old?.userId);
 if(linked&&(linked.deleted||linked.banned||linked.frozen))return 'Вход недоступен. Обратитесь в поддержку.';
 if(old&&now-old.issued<60000)return 'Код уже отправлен. Подождите минуту перед повторным запросом.';
 const windowStart=old&&now-old.windowStart<3600000?old.windowStart:now,count=windowStart===old?.windowStart?old.count:0;
 if(count>=5)return 'Слишком много запросов. Попробуйте через час.';
 if(linked){const code=String(crypto.randomInt(100000,1000000));rows[id]={userId:linked.id,norm:linked.normPhone,hash:hash(c,id,linked.normPhone,code),expires:now+TTL,issued:now,tries:0,windowStart,count:count+1};return 'CW-Gram\nВаш номер: '+linked.phone+'\nКод входа: '+code+'\nДействует 10 минут. Никому не передавайте код.';}
 const occupied=new Set(Object.values(rows).filter(r=>!r.userId&&r.expires>now).map(r=>r.norm));
 for(const u of Object.values(db.users)){occupied.add(u.normPhone);for(const p of market.ownedIds(u))if(p.type==='number')occupied.add('+888'+p.value);}
 for(const p of market.inventory(db.users))if(p.type==='number')occupied.add('+888'+p.value);
 let cw=old?.expires>now&&old.norm&&!market.phoneError(db.users,parseCwNumber(old.norm))?parseCwNumber(old.norm):null;
 if(!cw){const start=crypto.randomInt(100000);for(let i=0;i<100000;i++){const n=parseCwNumber('+888'+String((start+i)%100000).padStart(5,'0'));if(!occupied.has(n.norm)){cw=n;break;}}}
 if(!cw)return 'Свободных номеров нет. Обратитесь в поддержку.';
 const code=String(crypto.randomInt(100000,1000000));
 rows[id]={norm:cw.norm,hash:hash(c,id,cw.norm,code),expires:now+TTL,issued:now,tries:0,windowStart,count:count+1};
 return 'CW-Gram\nВаш номер: '+cw.display+'\nКод регистрации: '+code+'\nДействует 10 минут. Введите номер и код в CW-Gram. Не передавайте код другим людям.\n/code — новый код.';
}
function verify(db,norm,code,c,now=Date.now()){
 if(!c.enabled)return {error:'Регистрация временно закрыта: бот ещё не подключён',status:503};
 if(typeof code!=='string'||!/^\d{6}$/.test(code))return {error:'Введите шестизначный код из Telegram',status:400};
 const entry=Object.entries(records(db)).find(([,r])=>r.norm===norm&&r.expires>now&&!r.userId);
 if(!entry)return {error:'Получите действующий номер и код у бота',status:400};
 const [id,r]=entry;
 if(r.tries>=5)return {error:'Запросите новый код через /code',status:429};
 r.tries++;
 const actual=Buffer.from(hash(c,id,norm,code),'hex'),expected=Buffer.from(r.hash,'hex');
 if(actual.length!==expected.length||!crypto.timingSafeEqual(actual,expected))return {error:'Неверный код регистрации',status:400};
 return {id};
}
function claim(db,id,userId){records(db)[id]={userId,linkedAt:Date.now()};}
function verifyLogin(db,norm,code,c,now=Date.now()){
 if(!c.enabled||typeof code!=='string'||!/^\d{6}$/.test(code))return null;
 const entry=Object.entries(records(db)).find(([,r])=>r.userId&&r.norm===norm&&r.expires>now&&r.hash);
 if(!entry)return null;const [id,r]=entry;
 if(r.tries>=5)return null;r.tries++;
 const actual=Buffer.from(hash(c,id,norm,code),'hex'),expected=Buffer.from(r.hash,'hex');
 if(actual.length!==expected.length||!crypto.timingSafeEqual(actual,expected))return null;
 const u=db.users[r.userId];if(!u||u.telegramId!==id||u.deleted||u.banned||u.frozen)return null;
 rowsConsume(db,id,r);return u;
}
function rowsConsume(db,id,r){records(db)[id]={userId:r.userId,issued:r.issued,windowStart:r.windowStart,count:r.count};}
module.exports={config,authorized,issue,verify,claim,pending,verifyLogin};
