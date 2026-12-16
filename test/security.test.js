const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../lib/security');

const alice = {id:'alice', role:'user', contacts:['bob'], blocked:[], privacy:{messages:'contacts', lastSeen:'contacts'}};
const bob = {id:'bob', role:'user', contacts:[], blocked:[], privacy:{messages:'everybody'}};
const mallory = {id:'mallory', role:'user', contacts:[], blocked:[]};
const users = {alice,bob,mallory};
test('reserved aliases and both legacy/new owner numbers', () => {
  for (const name of ['@DEV','@owner','@cowin','@cowinbog']) assert.equal(S.isReservedName(name),true);
  assert.equal(S.isReservedName('@other'),false);
  assert.equal(S.isReservedNumber('+88801'),true);
  assert.equal(S.isReservedNumber('+8888888888888'),true);
});
test('owner/admin allowed; support and user not granted admin privileges', () => {
  for (const role of ['owner','admin']) assert.equal(S.isPrivileged({role}),true);
  for (const role of ['support','user',undefined]) assert.equal(S.isPrivileged({role}),false);
});
test('session expiry and revocation', () => {
  const token = 'a'.repeat(64), now = 10000000;
  const db = {users, sessions:{[token]:{userId:'alice',createdAt:now}}};
  assert.equal(S.migrateSessions(db),true);
  assert.equal(Object.hasOwn(db.sessions,token),false);
  assert.equal(S.migrateSessions(db),false);
  assert.ok(S.activeSession(db,token,now));
  assert.equal(S.activeSession(db,token,now + S.SESSION_TTL),null);
  assert.equal(S.activeSession(db,'__proto__',now),null);
  db.users = {...users,alice:{...alice,banned:true}};
  assert.equal(S.activeSession(db,token,now),null);
  db.users = users; delete db.sessions[S.sessionKey(token)];
  assert.equal(S.activeSession(db,token,now),null);
});
test('message contact and blocking checks', () => {
  assert.equal(S.canMessage(bob,alice),true);
  assert.equal(S.canMessage(mallory,alice),false);
  assert.equal(S.canMessage({...bob,blocked:['alice']},alice),false);
  assert.equal(S.canMessage(bob,{...alice,blocked:['bob']}),false);
  assert.equal(S.canMessage(bob,{...alice,banned:true}),false);
});
test('story contact visibility, expiration, block and saved stories', () => {
  const story = {userId:'alice', privacy:'contacts', expiresAt:1000, savedToProfile:false};
  assert.equal(S.canSeeStory(story,users,'bob',999),true);
  assert.equal(S.canSeeStory(story,users,'mallory',999),false);
  assert.equal(S.canSeeStory(story,users,'bob',1000),false);
  assert.equal(S.canSeeStory({...story,savedToProfile:true},users,'bob',1000),true);
  assert.equal(S.canSeeStory(story,{...users,alice:{...alice,blocked:['bob']}},'bob',999),false);
  assert.equal(S.canSeeStory({...story,privacy:'nobody'},users,'bob',999),false);
  assert.equal(S.canSeeStory({...story,privacy:'nobody'},users,'alice',999),true);
});
test('public and contact privacy do not disclose blocked users', () => {
  assert.equal(S.canSee(alice,'bob','lastSeen'),true);
  assert.equal(S.canSee(alice,'mallory','lastSeen'),false);
  assert.equal(S.canSee({...alice,blocked:['bob']},'bob','phone'),false);
});
test('bounded text, avatar and media validation', () => {
  assert.equal(S.validSecret('a'.repeat(12)),true);
  assert.equal(S.validSecret('short'),false);
  assert.equal(S.validSecret('a'.repeat(257)),false);
  assert.equal(S.isText({},40),false);
  assert.equal(S.validAvatar('data:image/svg+xml;base64,YQ=='),false);
  assert.equal(S.validAvatar('data:image/jpeg;base64,YQ=='),true);
  assert.equal(S.validMedia('/uploads/123_0123456789ab.png'),true);
  assert.equal(S.validMedia('/uploads/../private'),false);
  assert.equal(S.validMedia('javascript:alert(1)'),false);
  assert.equal(S.REACTIONS.has("'<script>"),false);
});
test('rate limit expires and memory cap prevents unbounded keys', () => {
  const allow = S.rateLimiter({limit:2,windowMs:100,maxKeys:2});
  assert.equal(allow('one',0),true);
  assert.equal(allow('one',1),true);
  assert.equal(allow('one',2),false);
  assert.equal(allow('two',2),true);
  assert.equal(allow('three',3),false);
  assert.equal(allow('three',103),true);
});
