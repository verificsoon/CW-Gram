'use strict';
// Run on a trusted host with secrets injected as environment variables.
const {config}=require('../telegram-registration');
async function main(){
 const c=config(), token=process.env.TELEGRAM_BOT_TOKEN||'';
 if(!c.enabled||!/^\d+:[A-Za-z0-9_-]+$/.test(token))throw Error('Missing or invalid bot environment variables');
 const base=new URL(process.env.PUBLIC_BASE_URL||'');
 if(base.protocol!=='https:'||base.username||base.password||base.pathname!=='/'||base.search||base.hash)throw Error('PUBLIC_BASE_URL must be an HTTPS origin');
 async function call(method,body){
  const res=await fetch('https://api.telegram.org/bot'+token+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  const result=await res.json();if(!res.ok||!result.ok)throw Error('Telegram rejected '+method);return result.result;
 }
 const bot=await call('getMe',{});
 if(bot.username.toLowerCase()!==c.username.toLowerCase())throw Error('Bot username does not match the token');
 await call('setWebhook',{url:base.origin+'/api/telegram/webhook',secret_token:c.secret,allowed_updates:['message'],max_connections:1});
 console.log('Telegram webhook configured for @'+bot.username);
}
main().catch(()=>{console.error('Webhook setup failed. Check bot credentials, username and HTTPS URL.');process.exitCode=1;});
