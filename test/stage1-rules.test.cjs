'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),rules=require('../stage1-rules');
function people(){return {alice:{id:'alice',contacts:['bob'],blocked:[],privacy:{lastSeen:'contacts'}},bob:{id:'bob',contacts:[],blocked:[],privacy:{}}};}
test('privacy and presence honor everybody, contacts, nobody and bilateral blocks',()=>{const {alice,bob}=people();assert.equal(rules.canSeePrivacy(alice,bob,'lastSeen'),true);alice.privacy.lastSeen='nobody';assert.equal(rules.canSeePrivacy(alice,bob,'lastSeen'),false);alice.privacy.lastSeen='everybody';assert.equal(rules.canSeePrivacy(alice,bob,'lastSeen'),true);alice.blocked.push('bob');assert.equal(rules.canSeePrivacy(alice,bob,'lastSeen'),false);alice.blocked=[];bob.blocked.push('alice');assert.equal(rules.canSeePrivacy(alice,bob,'lastSeen'),false);});
test('stories enforce expiry, privacy, saved profile and blocks',()=>{const {alice,bob}=people(),story={userId:'alice',privacy:'contacts',expiresAt:5000,savedToProfile:true};assert.equal(rules.canViewStory(story,alice,bob,1000,false),true);assert.equal(rules.canViewStory(story,alice,bob,6000,false),false);assert.equal(rules.canViewStory(story,alice,bob,6000,true),true);story.privacy='nobody';assert.equal(rules.canViewStory(story,alice,bob,1000,false),false);assert.equal(rules.canViewStory(story,alice,alice,6000,true),true);story.privacy='everybody';alice.blocked.push('bob');assert.equal(rules.canViewStory(story,alice,bob,1000,false),false);});
test('frozen users can write only to official support',()=>{const frozen={id:'bob',frozen:true};assert.equal(rules.canWriteWhenFrozen(frozen,{type:'bot',botId:'cw-support'}),true);assert.equal(rules.canWriteWhenFrozen(frozen,{type:'dm'}),false);assert.equal(rules.canWriteWhenFrozen({id:'bob',frozen:false},{type:'dm'}),true);});
test('channel members and pinning are admin-only',()=>{const channel={type:'channel',admins:['alice']};assert.equal(rules.canSeeChannelMembers(channel,'alice'),true);assert.equal(rules.canSeeChannelMembers(channel,'bob'),false);assert.equal(rules.canPinInChat(channel,'bob'),false);assert.equal(rules.canPinInChat(channel,'alice'),true);assert.equal(rules.canSeeChannelMembers({type:'group',admins:[]},'bob'),true);});
test('password changes require eight chars and distinct secrets',()=>{const user={passHash:'p',passSalt:'ps',cloudHash:'c',cloudSalt:'cs'},verify=(v,s,h)=>v===(h==='p'?'Password88':'CloudPass88');assert.match(rules.passwordChangeError(user,'short',undefined,verify),/8 до 256/);assert.match(rules.passwordChangeError(user,undefined,'short',verify),/8 до 256/);assert.match(rules.passwordChangeError(user,'CloudPass88',undefined,verify),/отличаться/);assert.match(rules.passwordChangeError(user,undefined,'Password88',verify),/отличаться/);assert.match(rules.passwordChangeError(user,'NewPass88','NewPass88',verify),/отличаться/);assert.equal(rules.passwordChangeError(user,'NewPass88','NewCloud88',verify),null);});
test('message edits retain newlines and enforce 12k limit',()=>{const value='first line\nsecond line';assert.equal(rules.messageEditError(value),null);assert.equal(value,'first line\nsecond line');assert.match(rules.messageEditError('x'.repeat(12001)),/12 000/);assert.match(rules.messageEditError(null),/строкой/);});
test('received gift conversion does not reduce reputation',()=>{assert.equal(rules.giftConversionAffectsRating({receivedAsGift:true}),false);assert.equal(rules.giftConversionAffectsRating({receivedAsGift:false}),true);});

test('legacy gift history is detected but an explicit marketplace purchase resets it',()=>{
 const legacy={uid:'gift-1',ownerId:'bob'};
 const chats=[{messages:[{type:'gift',senderId:'alice',giftSnapshot:{uid:'gift-1'}}]}];
 assert.equal(rules.giftWasReceived(legacy,chats),true);
 assert.equal(rules.giftConversionAffectsRating(legacy,chats),false);
 assert.equal(rules.giftWasReceived({...legacy,receivedAsGift:false},chats),false);
 assert.equal(rules.giftConversionAffectsRating({...legacy,receivedAsGift:false},chats),true);
});
test('voice recording sends to the chat captured when recording started',()=>{
 const app=fs.readFileSync(path.join(__dirname,'../public/app.js'),'utf8');
 assert.ok(app.includes('const chatId = activeChatId;'));
 assert.ok(app.includes('/api/chats/${chatId}/messages'));
});
