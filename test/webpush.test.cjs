const {test}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {keypair,validSubscription,encrypt}=require('../webpush');
test('web push key format, endpoint allowlist and encrypted payload roundtrip',()=>{
 const keys=keypair();assert.equal(Buffer.from(keys.publicKey,'base64url').length,65);
 const e=crypto.createECDH('prime256v1'),ua=e.generateKeys(),auth=crypto.randomBytes(16);
 const sub={endpoint:'https://fcm.googleapis.com/fcm/send/test',keys:{p256dh:ua.toString('base64url'),auth:auth.toString('base64url')}};
 assert.ok(validSubscription(sub));assert.equal(validSubscription({...sub,endpoint:'https://127.0.0.1/test'}),false);
 const data=encrypt(sub,{chatId:'test'}),salt=data.subarray(0,16),as=data.subarray(21,86),cipher=data.subarray(86,-16),tag=data.subarray(-16);
 const hk=(key,salt,info,n)=>Buffer.from(crypto.hkdfSync('sha256',key,salt,info,n));
 const ikm=hk(e.computeSecret(as),auth,Buffer.concat([Buffer.from('WebPush: info\0'),ua,as]),32);
 const cek=hk(ikm,salt,Buffer.from('Content-Encoding: aes128gcm\0'),16),nonce=hk(ikm,salt,Buffer.from('Content-Encoding: nonce\0'),12);
 const d=crypto.createDecipheriv('aes-128-gcm',cek,nonce);d.setAuthTag(tag);
 assert.deepEqual(JSON.parse(Buffer.concat([d.update(cipher),d.final()]).subarray(0,-1).toString()),{chatId:'test'});
});
