const assert=require('node:assert/strict');
const test=require('node:test');
const reg=require('../telegram-registration');
const market=require('../market');
const c=reg.config({TELEGRAM_WEBHOOK_SECRET:'a'.repeat(48),TELEGRAM_BOT_USERNAME:'cw_test_bot'});
const msg=id=>({chat:{id,type:'private'},from:{id},text:'/start'});
function extract(text){return {norm:text.match(/\+888 \d{2}-\d{3}/)[0].replace(/[ -]/g,''),code:text.match(/Код регистрации: (\d{6})/)[1]};}
test('configuration and secret authentication fail closed',()=>{
 assert.equal(reg.config({}).enabled,false);assert.equal(reg.authorized('bad',c),false);assert.equal(reg.authorized(c.secret,c),true);
 assert.equal(reg.issue({users:{}},{...msg(1),chat:{id:1,type:'group'}},c),null);
 assert.equal(reg.verify({users:{}},'+88811112','123456',reg.config({})).status,503);
});
test('allocation, expiry, attempt limit, resend, one account, no plaintext OTP',()=>{
 const db={users:{}},now=1000000;
 const a=extract(reg.issue(db,msg(1),c,now)),b=extract(reg.issue(db,msg(2),c,now));
 assert.notEqual(a.norm,b.norm);assert.equal(market.phoneError(db.users,{norm:a.norm}),null);
 assert.equal(reg.pending(db,a.norm,now),true);
 assert.notEqual(db.telegramRegistrations['1'].hash,a.code);
 assert.match(reg.issue(db,msg(1),c,now+1000),/Подождите/);
 const wrong=a.code==='123456'?'654321':'123456';
 for(let i=0;i<5;i++)assert.equal(reg.verify(db,a.norm,wrong,c,now).status,400);
 assert.equal(reg.verify(db,a.norm,a.code,c,now).status,429);
 const newer=extract(reg.issue(db,msg(1),c,now+61000));assert.equal(newer.norm,a.norm);
 assert.equal(reg.verify(db,newer.norm,newer.code,c,now+61000).id,'1');
 reg.claim(db,'1','u1');assert.equal(reg.pending(db,a.norm,now+61000),false);
 assert.match(reg.issue(db,msg(1),c,now+62000),/уже связан/);
 assert.equal(reg.verify(db,newer.norm,newer.code,c,now+62000).status,400);
 assert.equal(reg.verify(db,b.norm,b.code,c,now+700000).status,400);
});
