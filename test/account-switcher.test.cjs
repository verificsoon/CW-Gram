const assert=require('node:assert/strict');
const test=require('node:test');
const {resolveAccounts}=require('../account-switcher');
const keys=['a','b','c','d','e'].map(x=>x.repeat(64));
function make(){const db={sessions:{},users:{}};keys.forEach((token,i)=>{const id='u'+i;db.sessions[token]={userId:id,valid:true};db.users[id]={id,firstName:'User '+i,phone:'+888 20-00'+i,premium:false};});return db;}
const valid=s=>s?.valid===true;
test('three accounts, Aura fourth, no fifth and server verified premium',()=>{
 const db=make();
 let r=resolveAccounts(db,keys[0],keys.slice(1),valid);assert.equal(r.limit,3);assert.equal(r.accounts.length,3);assert.ok(r.overflow);
 db.users.u1.premium=true;r=resolveAccounts(db,keys[0],keys.slice(1),valid);assert.equal(r.limit,4);assert.equal(r.accounts.length,4);assert.ok(r.overflow);
 db.users.u1.frozen=true;r=resolveAccounts(db,keys[0],keys.slice(1),valid);assert.equal(r.limit,3);
});
test('deduplicate accounts, reject invalid tokens, skip revoked/banned, retain active',()=>{
 const db=make();db.sessions[keys[1]].userId='u0';db.users.u2.banned=true;db.sessions[keys[3]].valid=false;
 const r=resolveAccounts(db,keys[0],keys.slice(1),valid);
 assert.deepEqual(r.accounts.map(a=>a.id),['u0','u4']);assert.equal(r.accounts[0].current,true);
 assert.equal(resolveAccounts(db,keys[0],['fake'],valid),null);
 assert.equal(resolveAccounts(db,keys[0],[...keys,keys[0]],valid),null);
});
