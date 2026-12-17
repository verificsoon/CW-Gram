const crypto=require('node:crypto');
const b64=b=>Buffer.from(b).toString('base64url');
function keypair(){
 const {privateKey}=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'});
 const jwk=privateKey.export({format:'jwk'});
 return {jwk,publicKey:b64(Buffer.concat([Buffer.from([4]),Buffer.from(jwk.x,'base64url'),Buffer.from(jwk.y,'base64url')]))};
}
function validSubscription(s){
 try{
 const u=new URL(s.endpoint);
 if(u.protocol!=='https:'||u.port||u.username||u.password||s.endpoint.length>2200||!['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com','wns2-par02p.notify.windows.com'].includes(u.hostname))return false;
 const pub=Buffer.from(s.keys.p256dh,'base64url'),auth=Buffer.from(s.keys.auth,'base64url');
 if(pub.length!==65||pub[0]!==4||auth.length!==16)return false;
 const e=crypto.createECDH('prime256v1');e.generateKeys();e.computeSecret(pub);return true;
 }catch{return false;}
}
function encrypt(s,payload){
 const ua=Buffer.from(s.keys.p256dh,'base64url'),auth=Buffer.from(s.keys.auth,'base64url');
 const e=crypto.createECDH('prime256v1');const as=e.generateKeys(),salt=crypto.randomBytes(16);
 const hk=(key,salt,info,n)=>Buffer.from(crypto.hkdfSync('sha256',key,salt,info,n));
 const ikm=hk(e.computeSecret(ua),auth,Buffer.concat([Buffer.from('WebPush: info\0'),ua,as]),32);
 const cek=hk(ikm,salt,Buffer.from('Content-Encoding: aes128gcm\0'),16),nonce=hk(ikm,salt,Buffer.from('Content-Encoding: nonce\0'),12);
 const c=crypto.createCipheriv('aes-128-gcm',cek,nonce);
 const plain=Buffer.concat([Buffer.from(JSON.stringify(payload)),Buffer.from([2])]);if(plain.length>3994)throw Error('Payload too large');
 const header=Buffer.alloc(21);salt.copy(header);header.writeUInt32BE(4096,16);header[20]=as.length;
 return Buffer.concat([header,as,c.update(plain),c.final(),c.getAuthTag()]);
}
async function send(keys,s,payload){
 if(!validSubscription(s))return 410;
 const aud=new URL(s.endpoint).origin;
 const jwt=b64(JSON.stringify({typ:'JWT',alg:'ES256'}))+'.'+b64(JSON.stringify({aud,exp:Math.floor(Date.now()/1000)+3600,sub:'https://cw-gram.onrender.com'}));
 const sig=crypto.sign('sha256',Buffer.from(jwt),{key:crypto.createPrivateKey({key:keys.jwk,format:'jwk'}),dsaEncoding:'ieee-p1363'});
 const r=await fetch(s.endpoint,{method:'POST',redirect:'error',headers:{Authorization:'vapid t='+jwt+'.'+b64(sig)+', k='+keys.publicKey,TTL:'3600',Urgency:'normal','Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream'},body:encrypt(s,payload),signal:AbortSignal.timeout(10000)});
 return r.status;
}
module.exports={keypair,validSubscription,encrypt,send};
