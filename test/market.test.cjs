const test=require('node:test');
const assert=require('node:assert/strict');
const m=require('../market');
const {parseCwNumber}=require('../phone');
const make=()=>({a:{id:'a',username:'@normal',normPhone:'+88845678'},b:{id:'b',username:'@other',normPhone:'+88865432'}});
test('registration and edit validate minimum, reserved names and numbers, case insensitive',()=>{
 const users=make();
 assert.ok(m.usernameError(users,'@ABCD'));
 assert.ok(m.usernameError(users,'@ORBIT'));
 assert.ok(m.usernameError(users,'@normal'));
 assert.ok(m.usernameError(users,'@a!!bc'));
 assert.equal(m.usernameError(users,'@fresh'),null);
 assert.equal(m.usernameError(users,'',users.a),null);
 assert.equal(m.usernameError(users,'@normal',users.a),null);
 assert.ok(m.phoneError(users,parseCwNumber('+888 88-888')));
 assert.ok(m.phoneError(users,parseCwNumber('+888 45-678')));
 assert.equal(m.phoneError(users,parseCwNumber('+888 45-678'),users.a),null);
});
test('sale grants additional name, removes from inventory and cannot grant twice',()=>{
 const users=make();
 assert.equal(m.grant(users,users.a,'username:void').purchase.value,'void');
 assert.equal(users.a.username,'@normal');
 assert.equal(m.inventory(users).find(p=>p.id==='username:void').status,'sold');
 assert.ok(m.grant(users,users.b,'username:void').error);
 assert.ok(m.grant(users,users.a,'username:void').error);
 assert.equal(m.publicPurchases(users.a)[0].value,'void');
});
test('number sale replaces active login number and hides phone in public privacy',()=>{
 const users=make();
 assert.equal(m.grant(users,users.a,'number:88888').purchase.value,'88888');
 assert.equal(users.a.normPhone,'+88888888');
 assert.equal(users.a.phone,'+888 88-888');
 assert.equal(m.publicPurchases(users.a,false).length,0);
 assert.ok(m.phoneError(users,parseCwNumber('+888 88-888'),users.b));
 assert.ok(m.grant(users,users.b,'number:88888').error);
});
test('legacy occupied inventory is not reassigned',()=>{
 const users=make();users.a.username='@orbit';
 assert.equal(m.inventory(users).find(p=>p.id==='username:orbit').status,'occupied');
 assert.ok(m.grant(users,users.b,'username:orbit').error);
});
test('custom collectible usernames and numbers may be issued by admin only and remain reserved',()=>{
 const users=make();
 assert.ok(m.usernameError(users,'@abcd'));
 assert.ok(m.grant(users,users.a,'username:abcd',15).purchase);
 assert.ok(m.grant(users,users.b,'username:abcd',15).error);
 assert.ok(m.grant(users,users.a,'number:43210',20).purchase);
 users.a.normPhone='+88845678';
 assert.ok(m.phoneError(users,parseCwNumber('+888 43-210'),users.b));
 assert.ok(m.grant(users,users.b,'number:43210',20).error);
 assert.ok(m.grant(users,users.a,'number:12399',21).error);
});
