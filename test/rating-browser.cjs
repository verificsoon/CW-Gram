const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const WebSocket = require('ws');

async function checkRatingBrowser(base, token, aliceId, ownerToken) {
  const dir = mkdtempSync(join(tmpdir(), 'cw-rating-browser-'));
  const chrome = spawn(process.env.CHROME_BIN || 'google-chrome', [
    '--headless', '--no-sandbox', '--disable-dev-shm-usage',
    '--remote-debugging-port=0', '--user-data-dir='+dir, '--window-size=393,852', 'about:blank'
  ], { stdio:'ignore' });
  let socket;
  try {
    let port;
    for (let i=0;i<100;i++) {
      try { port=readFileSync(join(dir,'DevToolsActivePort'),'utf8').split('\n')[0]; break; } catch {}
      if (chrome.exitCode !== null) throw new Error('Chrome exited');
      await delay(100);
    }
    assert.ok(port,'Chrome debugging port available');
    const targets=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
    socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{socket.once('open',resolve);socket.once('error',reject);});
    let seq=0;
    const pending=new Map();
    socket.on('message', raw=>{
      const m=JSON.parse(raw);
      if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    });
    const send=(method,params={})=>new Promise((resolve,reject)=>{
      const id=++seq, timer=setTimeout(()=>{pending.delete(id);reject(new Error(method+' timeout'));},10000);
      pending.set(id,m=>{clearTimeout(timer);m.error?reject(new Error(m.error.message)):resolve(m.result);});
      socket.send(JSON.stringify({id,method,params}));
    });
    const evaluate=async expression=>{
      const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
      if(result.exceptionDetails) throw new Error(result.exceptionDetails.text+' '+(result.exceptionDetails.exception?.description||''));
      return result.result.value;
    };
    const until=async expression=>{
      for(let i=0;i<100;i++) {
        try { const result=await evaluate(expression); if(result) return result; } catch {}
        await delay(150);
      }
      throw new Error('UI not ready: '+expression);
    };
    await send('Page.enable');
    await send('Page.navigate',{url:base});
    await until("location.origin === "+JSON.stringify(base)+" && document.readyState === 'complete'");
    await evaluate("setAuthMode('reg')");
    await until("!document.getElementById('btn-reg').disabled && document.querySelector('#registration-bot').href === 'https://t.me/cw_test_bot'");
    assert.equal(await evaluate("document.getElementById('r-code').maxLength"),6);
    await evaluate("localStorage.setItem('cw_token',"+JSON.stringify(token)+")");
    await send('Page.reload');
    await until("typeof currentUser !== 'undefined' && currentUser && document.querySelector('#profile-hero .rating-badge')?.textContent === '0'");
    await evaluate("switchTab('settings');document.querySelector('.account-switch-setting').click()");
    await until("document.querySelector('#account-add') && !document.querySelector('#account-add').disabled");
    assert.equal(await evaluate("document.querySelector('.account-count b').textContent"),'1 из 3');
    await evaluate("document.getElementById('account-add').click()");
    assert.equal(await evaluate("!!document.getElementById('account-login-form')"),true);
    await evaluate("closeModal();openIdMarket()");
    await until("document.querySelector('.market-sale-row a')");
    assert.equal(await evaluate("document.querySelector('.market-sale-row a').href.startsWith('https://t.me/cowinbog?text=')"),true);
    await evaluate("closeModal()");
    await evaluate("switchTab('profile')");
    assert.equal(await evaluate("document.querySelector('#profile-hero .rating-badge').textContent"),'0');
    const dmId=await evaluate('chats.find(c=>c.peer?.id==='+JSON.stringify(aliceId)+').id');
    await evaluate('switchTab("chats");openChat('+JSON.stringify(dmId)+');document.querySelector("#r-ava").click()');
    await until("!document.getElementById('peer-profile-screen').classList.contains('hidden') && document.querySelector('#peer-profile-body .profile-display-name')");
    assert.equal(await evaluate("Number(getComputedStyle(document.getElementById('peer-profile-screen')).zIndex)>Number(getComputedStyle(document.getElementById('chat-room')).zIndex)"),true);
    assert.equal(await evaluate("document.querySelectorAll('#peer-profile-body .orbit-collectible').length"),1);
    assert.equal(await evaluate("document.querySelectorAll('#peer-profile-body .winter-cap').length"),1);
    assert.equal(await evaluate("document.querySelectorAll('#peer-profile-body .profile-channel-card').length"),1);

    assert.equal(await until("document.querySelector('#peer-profile-body .profile-presence .rating-badge')?.textContent"),'3');
    await evaluate("document.querySelector('#peer-profile-body .rating-badge').click()");
    assert.equal(await evaluate("document.querySelector('.rating-detail h3').textContent"),'Уровень 3');
    await evaluate("closeModal();document.querySelector('#peer-profile-body .verified-badge').click()");
    assert.equal(await evaluate("document.querySelector('.verification-dialog h3').textContent"),'Аккаунт подтверждён');
    await evaluate("closeModal();closePeerProfile()");
    assert.equal(await evaluate("!document.getElementById('chat-room').classList.contains('hidden')"),true);
    assert.equal(await evaluate("document.querySelectorAll('#chat-composer [aria-label=Подарок]').length"),0);
    assert.equal(await evaluate("document.querySelector('.gift-message p').textContent"),'Enjoy your gift!');
    await evaluate("openSessionsModal()");
    await until("document.querySelector('.session-row')");
    await evaluate("document.querySelector('.session-row').click()");
    assert.equal(await evaluate("document.querySelector('.sheet-heading h3').textContent"),'Сеанс');
    await evaluate("closeModal();openStarsModal()");

    assert.equal(await evaluate("document.querySelector('.sheet-heading h3').textContent"),'Мои звёзды');
    await evaluate("openStarsBuy(500)");
    assert.equal(await evaluate("document.querySelector('.purchase-link').href"),'https://t.me/cowinbog');
    await evaluate("openPremiumModal()");
    assert.equal(await evaluate("document.querySelector('.purchase-link').href"),'https://t.me/cowinbog');
    await evaluate("localStorage.setItem('cw_token',"+JSON.stringify(ownerToken)+")");
    await send('Page.reload');
    await until("typeof currentUser !== 'undefined' && currentUser?.isAdmin && document.querySelector('#profile-hero .rating-badge')");
    await evaluate("openAdminPanel()");
    await until("document.getElementById('adm-rating-level')");
    await evaluate("document.getElementById('au').value="+JSON.stringify(aliceId)+";syncAdminRating()");
    assert.equal(await evaluate("document.getElementById('adm-rating-level').value"),'3');
    console.log('PASS: Chrome mobile viewport, own rating, peer rating, details and admin level selector');
  } finally {
    socket?.terminate();
    if(chrome.exitCode===null) { chrome.kill(); await new Promise(resolve=>chrome.once('exit',resolve)); }
    try { rmSync(dir,{recursive:true,force:true,maxRetries:3,retryDelay:150}); } catch (e) { if (!['ENOTEMPTY','EBUSY'].includes(e.code)) throw e; console.warn('Chrome temporary profile still closing; CI runner will remove it:',e.code); }
  }
}
module.exports = { checkRatingBrowser };
