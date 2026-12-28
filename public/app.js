let token = localStorage.getItem('cw_token') || null;
let reconnectTimer = null, reconnectAttempt = 0, searchTimer = null, searchVersion = 0, refreshPromise = null, sending = false;
let currentUser = null, chats = [], contacts = [], blockedUsers = [], stories = [], savedStories = [];
let catalog = { regular: [], nft: [], market: [] }, myGifts = [], ws = null;
let regAva = null, editAva = null, activeTab = 'chats', activeFolder = 'all', activeChatId = null;
const chatDrafts = new Map();
let replyToId = null, selectedMsgIds = new Set(), typingTimer = null;
let mediaRecorder = null, recordedChunks = [], callTimer = null, callPeerId = null, callMuted = false, storyTimer = null;

const STICKERS = ['🦊','🐬','🍦','🍀','🐱','❄️','🎈','🔥','❤️','😂','😍','😎','🥳','🤯','🥶','😭','🙏','👍','👎','⚡','💎','🚀','🎁','👑','💀','🐸','😈','🫡','👀','🤝','💯'];
const REACTS = ['👍','❤️','🔥','😂','⚡','🎉'];
const $ = id => document.getElementById(id);
const esc = s => String(s || '').replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const uiIcon = name => '<svg class="cw-ico" aria-hidden="true"><use href="#cw-i-'+name+'"></use></svg>';
const fmtTime = ts => { if (!ts) return ''; const d = new Date(ts); return String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0'); };
const fmtDay = ts => { if (!ts) return ''; const d = new Date(ts); const today = new Date(); if (d.toDateString() === today.toDateString()) return 'Сегодня'; today.setDate(today.getDate()-1); if (d.toDateString() === today.toDateString()) return 'Вчера'; return d.toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:d.getFullYear() === new Date().getFullYear()?undefined:'numeric'}); };
const fmtLast = u => !u ? '' : u.online ? 'в сети' : u.lastSeen ? 'был(а) в ' + fmtTime(u.lastSeen) : '';

function showToast(m) {
  const t = $('toast'); t.textContent = m; t.classList.remove('hidden');
  clearTimeout(t._tm); t._tm = setTimeout(() => t.classList.add('hidden'), 2400);
}
function openModal(h, mode = '') { $('m-sheet').classList.toggle('screen-sheet',mode==='screen'); $('m-sheet').classList.toggle('wide-sheet',mode==='admin'); $('m-sheet').innerHTML = h; $('m-sheet').scrollTop=0; $('m-bg').classList.remove('hidden'); }
function closeModal() { if(typeof circleRecorder!=='undefined'&&circleRecorder?.state==='recording'){circleRecorder.cancelled=true;circleRecorder.stop();} $('m-bg').classList.add('hidden'); }

const SUPPORT_URL = 'https://t.me/cowinbog';
function modalHead(title, back = 'closeModal()') {
  return `<header class="sheet-heading"><button class="sheet-icon" aria-label="Назад" onclick="${back}">${uiIcon('back')}</button><h3>${esc(title)}</h3><button class="sheet-icon" aria-label="Закрыть" onclick="closeModal()">${uiIcon('close')}</button></header>`;
}
function verifiedBadge(user, interactive = true) {
  const badge = user?.verified ? (interactive ? `<button class="verified-badge" title="Аккаунт подтверждён" aria-label="Аккаунт подтверждён" onclick="event.stopPropagation();openVerificationModal()">${uiIcon('verified')}</button>` : `<span class="verified-badge" title="Аккаунт подтверждён">${uiIcon('verified')}</span>`) : '';
  return `<span class="identity-badge" data-verified-user="${esc(user?.id)}" data-interactive="${interactive}">${badge}</span>`;
}
function premiumBadge(user) {
  return `${identityExtras(user)}<span class="identity-badge" data-premium-user="${esc(user?.id)}">${user?.premium?`<span class="premium-badge" title="Coin Aura">${uiIcon('aura')}</span>`:''}</span>`;
}
function supporterBadge(u,interactive=true){
  return `<span class="identity-badge supporter-holder" data-supporter-user="${esc(u?.id)}" data-interactive="${interactive}">${u?.supporter?(interactive?`<button class="supporter-badge" title="Поддерживает CW-Gram" aria-label="Поддерживает CW-Gram" onclick="event.stopPropagation();openSupportBadge()">${uiIcon('heart')}${uiIcon('check')}</button>`:`<span class="supporter-badge" title="Поддерживает CW-Gram">${uiIcon('heart')}${uiIcon('check')}</span>`):''}</span>`;
}
function openSupportBadge(){openModal(`<div class="verification-dialog"><div class="supporter-medal">${uiIcon('heart')}${uiIcon('check')}</div><h3>Пользователь поддержал проект CW-Gram</h3><button class="btn1" onclick="closeModal()">OK</button></div>`);}
function openVerificationModal() {
  openModal(`<div class="verification-dialog"><div class="verification-mark">${uiIcon('verified')}</div><h3>Аккаунт подтверждён</h3><button class="btn1" onclick="closeModal()">OK</button></div>`);
}
function formatNumberSuffix(el) {
  const d = el.value.replace(/\D/g,'').slice(0,5);
  el.value = d.length>2 ? d.slice(0,2)+'-'+d.slice(2) : d;
}
function cwNumberValue(id, optional = false) {
  const suffix = $(id).value.trim();
  if (!suffix && optional) return undefined;
  if (!/^\d{2}-\d{3}$/.test(suffix)) throw new Error('Введите пять цифр номера: +888 12-345');
  return '+888 '+suffix;
}

async function api(method, url, body = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = 'Bearer ' + token;
  let r;
  const requestToken = token;
  try { r = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : null, signal: AbortSignal.timeout(20000) }); }
  catch { throw new Error('Нет связи с сервером. Проверьте подключение и повторите.'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { if (r.status === 401 && requestToken && requestToken === token && url === '/api/auth/me') logout(true); throw new Error(d.error || 'Ошибка сервера'); }
  if (requestToken && requestToken !== token && !url.startsWith('/api/auth/')) throw new Error('Сессия изменена');
  return d;
}

function uploadAvatarFile(inp, prevId, phId, cb) {
  const f = inp.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = e => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'), max = 360;
      let w = img.width, h = img.height;
      if (w > h && w > max) { h *= max / w; w = max; } else if (h > max) { w *= max / h; h = max; }
      c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h);
      const url = c.toDataURL('image/jpeg', 0.8);
      if (prevId) { const el = $(prevId); el.src = url; el.classList.remove('hidden'); }
      if (phId) $(phId).classList.add('hidden');
      cb(url);
    };
    img.src = e.target.result;
  };
  r.readAsDataURL(f);
}

// ==================== АВТОРИЗАЦИЯ И WEBSOCKET ====================
function setAuthMode(m) {
  if(m==='reg')loadRegistrationConfig();
  $('tab-login').classList.toggle('active', m === 'login');
  $('tab-reg').classList.toggle('active', m === 'reg');
  $('form-login').classList.toggle('hidden', m !== 'login');
  $('form-reg').classList.toggle('hidden', m !== 'reg');
  $('auth-heading').textContent = m === 'login' ? 'Вход в аккаунт' : 'Создать аккаунт';
  $('auth-description').textContent = m === 'login' ? 'Укажите номер CW-Gram и оба пароля' : 'Номер и код выдаёт бот CW-Gram';
  $('tab-login').setAttribute('aria-pressed',String(m === 'login')); $('tab-reg').setAttribute('aria-pressed',String(m === 'reg'));
}

async function handleLogin() {
  try {
    const res = await api('POST', '/api/auth/login', { phone: $('l-phone').value, password: $('l-pass').value, cloudPassword: $('l-cloud').value });
    token = res.token; localStorage.setItem('cw_token', token); rememberAccount(token); currentUser = res.user; await bootApp();
  } catch (e) { showToast(e.message); }
}

let registrationEnabled=false;
async function loadRegistrationConfig(){
 registrationEnabled=false; $('btn-reg').disabled=true; $('registration-bot').classList.add('hidden');
 try{const c=await api('GET','/api/auth/registration');registrationEnabled=!!c.enabled&&/^[A-Za-z0-9_]{5,32}$/.test(c.botUsername||'');if(registrationEnabled){$('registration-bot').href='https://t.me/'+c.botUsername;$('registration-bot').classList.remove('hidden');$('registration-status').textContent='Нажмите Start и скопируйте номер и код.';}else {$('registration-status').textContent='Регистрация пока закрыта.';}}
 catch(e){$('registration-status').textContent='Не удалось подключиться. Откройте регистрацию заново.';}
 $('btn-reg').disabled=!registrationEnabled;
}
async function handleRegister() {
  const button=$('btn-reg');if(button.disabled)return;
  const password=$('r-pass').value,cloud=$('r-cloud').value;
  if(password.length<8||password.length>256){$('r-pass').focus();return showToast('Основной пароль: от 8 до 256 символов');}
  if(cloud.length<8||cloud.length>256){$('r-cloud').focus();return showToast('Облачный пароль: от 8 до 256 символов');}
  if(password===cloud){$('r-cloud').focus();return showToast('Облачный пароль должен отличаться от основного');}
  if(!/^\d{6}$/.test($('r-code').value.trim()))return showToast('Введите шестизначный код из Telegram');
  button.disabled=true;
  try {
    const res = await api('POST', '/api/auth/register', {
      phone: cwNumberValue('r-phone'), firstName: $('r-first').value, lastName: $('r-last').value,
      username: $('r-user').value, bio: $('r-bio').value, avatar: null,
      password: $('r-pass').value, cloudPassword: $('r-cloud').value,code:$('r-code').value.trim()
    });
    token = res.token; localStorage.setItem('cw_token', token); rememberAccount(token); currentUser = res.user; regAva = null; await bootApp();const support=chats.find(c=>c.botId==='cw-support');if(support)openChat(support.id);
  } catch (e) { showToast(e.message); } finally {button.disabled=!registrationEnabled;}
}

// Save authenticated sessions, never passwords. Reload on a switch to isolate chat state, drafts and sockets.
const ACCOUNT_KEY='cw_saved_accounts_v1';
let accountRows=[],accountLimit=3;
function savedAccounts(){
 try{const items=JSON.parse(localStorage.getItem(ACCOUNT_KEY)||'[]');return Array.isArray(items)?[...new Set(items.filter(t=>typeof t==='string'&&/^[a-f0-9]{64}$/.test(t)))].slice(0,4):[];}catch{return [];}
}
function storeAccounts(tokens){localStorage.setItem(ACCOUNT_KEY,JSON.stringify([...new Set(tokens)].slice(0,4)));}
function rememberAccount(t){storeAccounts([t,...savedAccounts().filter(x=>x!==t)]);}
async function validateAccounts(extra=[]){
 const candidates=[...new Set([...savedAccounts(),...extra])].filter(t=>t!==token).slice(0,4);
 return api('POST','/api/auth/accounts',{tokens:candidates});
}
function acceptAccounts(result){accountRows=result.accounts;accountLimit=result.limit;storeAccounts(accountRows.map(a=>a.token));}
async function openAccountSwitcher(){
 try{
  const result=await validateAccounts();acceptAccounts(result);
  openModal(`${modalHead('Аккаунты')}<div class="account-count"><b>${accountRows.length} из ${accountLimit}</b><span>${accountLimit===4?'Coin Aura · до 4 аккаунтов':'До 3 аккаунтов'}</span></div><div class="account-list">${accountRows.map((a,i)=>`<div class="account-list-row"><button type="button" class="account-select" onclick="switchSavedAccount(${i})"><span class="account-avatar">${esc(a.name[0]||'C')}</span><span class="account-text"><b>${esc(a.name)} ${a.premium?uiIcon('aura'):''}</b><small>${esc(a.phone)}</small></span>${a.current?uiIcon('check'):uiIcon('arrow')}</button>${a.current?'':'<button type="button" class="account-remove" aria-label="Выйти из аккаунта" onclick="removeSavedAccount('+i+')">'+uiIcon('close')+'</button>'}</div>`).join('')}</div>${result.overflow?'<p class="muted">Лимит изменился. Лишний сеанс убран из списка.</p>':''}<button id="account-add" class="btn1" onclick="openAccountLogin()" ${accountRows.length>=accountLimit?'disabled':''}>${uiIcon('plus')} Добавить аккаунт</button>${accountRows.length>=accountLimit?'<p class="muted account-note">Лимит достигнут. Освободите место'+(accountLimit===3?' или подключите Coin Aura':'')+'.</p>':''}`);
 }catch(e){showToast(e.message);}
}
function openAccountLogin(){
 if(accountRows.length>=accountLimit)return showToast('Достигнут лимит аккаунтов');
 openModal(`${modalHead('Добавить аккаунт','openAccountSwitcher()')}<form id="account-login-form" onsubmit="event.preventDefault();addAccountLogin(this)"><div class="fg"><label class="auth-field"><span>Номер CW-Gram</span><input id="add-phone" class="tf" type="tel" autocomplete="tel" placeholder="+888 12-345" required></label><label class="auth-field"><span>Пароль</span><input id="add-pass" class="tf" type="password" maxlength="256" autocomplete="current-password" required></label><label class="auth-field"><span>Облачный пароль</span><input id="add-cloud" class="tf" type="password" maxlength="256" autocomplete="off" required></label></div><button class="btn1" type="submit">Войти и добавить</button></form><p class="muted account-note">Для нового аккаунта получите номер в <a href="https://t.me/cw_gram_bot" target="_blank" rel="noopener noreferrer">@cw_gram_bot</a> и зарегистрируйтесь отдельно. Один Telegram — один новый аккаунт.</p>`);
}
async function revokeSaved(t){try{await fetch('/api/auth/logout',{method:'POST',headers:{Authorization:'Bearer '+t},keepalive:true});}catch{}}
async function addAccountLogin(form){
 const button=form.querySelector('button[type=submit]');if(button.disabled)return;button.disabled=true;let issued=null;
 try{
  const before=await validateAccounts();acceptAccounts(before);
  if(accountRows.length>=accountLimit)throw Error('Достигнут лимит аккаунтов');
  const r=await api('POST','/api/auth/login',{phone:$('add-phone').value,password:$('add-pass').value,cloudPassword:$('add-cloud').value});issued=r.token;
  const existing=accountRows.find(a=>a.id===r.user.id);
  if(existing){await revokeSaved(issued);issued=null;return switchSavedAccount(accountRows.indexOf(existing));}
  const result=await validateAccounts([issued]);
  if(!result.accounts.some(a=>a.token===issued))throw Error('Достигнут лимит аккаунтов');
  acceptAccounts(result);issued=null;await openAccountSwitcher();showToast('Аккаунт добавлен');
 }catch(e){if(issued)await revokeSaved(issued);showToast(e.message);}finally{button.disabled=false;}
}
async function switchSavedAccount(i){
 const chosen=accountRows[i];if(!chosen)return;
 if(chosen.token===token)return closeModal();
 try{
  const result=await validateAccounts();acceptAccounts(result);
  if(!accountRows.some(a=>a.token===chosen.token))throw Error('Сеанс завершён или лимит изменился');
  endCall(true);localStorage.setItem('cw_token',chosen.token);location.reload();
 }catch(e){showToast(e.message);openAccountSwitcher();}
}
async function removeSavedAccount(i){
 const chosen=accountRows[i];if(!chosen||chosen.token===token)return;
 if(!confirm('Выйти из этого аккаунта на устройстве?'))return;
 await revokeSaved(chosen.token);storeAccounts(savedAccounts().filter(t=>t!==chosen.token));await openAccountSwitcher();
}

function logout(silent = false) {
  endCall(true);
  const previousToken=token,remaining=savedAccounts().filter(t=>t!==previousToken);
  storeAccounts(remaining);
  if (!silent && previousToken) revokeSaved(previousToken);
  $('photo-dialog').close();$('gift-filter').value='all';
  document.querySelectorAll('.secret-input input').forEach(field=>{if(field.type==='text')field.nextElementSibling.click();field.value='';});
  token = null; currentUser = null; localStorage.removeItem('cw_token');
  clearTimeout(reconnectTimer); clearTimeout(typingTimer); clearInterval(storyTimer); clearInterval(callTimer);
  if (ws) { const previous = ws; ws = null; previous.close(); }
  chatDrafts.clear(); reconnectAttempt = 0; chats = []; contacts = []; blockedUsers = []; stories = []; myGifts = []; activeChatId = null; replyToId = null; selectedMsgIds.clear();
  document.querySelectorAll('.overlay-screen, .call-ov, .m-bg').forEach(el => el.classList.add('hidden'));
  for (const id of ['msgs-list', 'gs-results', 'peer-profile-body', 'm-sheet']) $(id).replaceChildren();
  $('m-inp').value = ''; setConnectionStatus(false);
  $('app-shell').classList.add('hidden'); $('auth-screen').classList.remove('hidden');
  if(remaining.length){localStorage.setItem('cw_token',remaining[0]);location.reload();}
}

function setConnectionStatus(online) {
  $('ws-status').classList.toggle('online', online);
  $('connection-label').lastChild.textContent = online ? ' Подключено' : ' Нет соединения';
}
function connectWS() {
  clearTimeout(reconnectTimer);
  if (!token || !navigator.onLine || (ws && [0,1].includes(ws.readyState))) return;
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const socket = new WebSocket(`${proto}//${location.host}?token=${encodeURIComponent(token)}`);
  ws = socket;
  socket.onopen = () => {
    if (ws !== socket) return;
    reconnectAttempt = 0; setConnectionStatus(true);
    $('connection-state').classList.add('hidden');
    refreshAllData().catch(e => showToast(e.message));
  };
  socket.onclose = event => {
    if (ws !== socket) return;
    ws = null; setConnectionStatus(false);
    if (!token) return;
    if (event.code === 4001) { logout(true); showToast('Сессия завершена'); return; }
    $('connection-state').classList.remove('hidden');
    const delay = Math.min(30000, 1000 * 2 ** Math.min(reconnectAttempt++,5)) + Math.random() * 500;
    if (navigator.onLine) reconnectTimer = setTimeout(connectWS, delay);
  };
  socket.onmessage = ev => {
    if (ws !== socket || !currentUser) return;
    try {
      const { event, payload } = JSON.parse(ev.data);
      if (event === 'message:new') {
        const c = chats.find(x => x.id === payload.chatId);
        if (!c) { refreshAllData().then(()=>{const found=chats.find(x=>x.id===payload.chatId);if(found&&payload.message.senderId!==currentUser?.id&&!found.muted)notifyIncoming(found,payload.message);}).catch(()=>{});return; }
        if (c.messages.some(m => m.id === payload.message.id)) return;
        c.messages.push(payload.message);
        if (payload.message.senderId!==currentUser.id&&!c.muted&&(document.hidden||activeChatId!==payload.chatId)) notifyIncoming(c,payload.message);
        if (activeChatId === payload.chatId) { renderMessages(); api('POST', `/api/chats/${payload.chatId}/read`).catch(() => {}); }
        else if (payload.message.senderId !== currentUser.id) { c.unread = (c.unread || 0) + 1; if (!c.muted && currentUser.settings?.notifications !== false) showToast(`${c.title}: ${payload.message.text || 'Медиа'}`); }
        renderChats();
      } else if (event === 'message:edit') {
        const m = chats.find(x => x.id === payload.chatId)?.messages.find(m => m.id === payload.message.id);
        if (m) { m.text = payload.message.text; m.edited = true; if (activeChatId === payload.chatId) renderMessages(); renderChats(); }
      } else if (event === 'message:delete' && payload.forAll) {
        const c = chats.find(x => x.id === payload.chatId);
        if (c) { c.messages = c.messages.filter(m => m.id !== payload.msgId); if (activeChatId === payload.chatId) renderMessages(); renderChats(); }
      } else if (event === 'message:react') {
        const m = chats.find(x => x.id === payload.chatId)?.messages.find(m => m.id === payload.msgId);
        if (m) { m.reactions = payload.reactions; if (activeChatId === payload.chatId) renderMessages(); }
      } else if(event==='message:stars'){const m=chats.find(c=>c.id===payload.chatId)?.messages.find(m=>m.id===payload.msgId);if(m){m.paidStars=payload.paidStars;if(activeChatId===payload.chatId)renderMessages();}} else if (event === 'message:read') {
        const c = chats.find(x => x.id === payload.chatId);
        if (c) { c.messages.forEach(m => { if (!m.readBy.includes(payload.userId)) m.readBy.push(payload.userId); }); if (activeChatId === payload.chatId) renderMessages(); }
      } else if (event === 'chat:pin') {
        const c = chats.find(x => x.id === payload.chatId);
        if (c) { c.pinnedMessageId = payload.pinnedMessageId; if (activeChatId === payload.chatId) renderPinnedBar(c); }
      } else if (event === 'chat:new') { if (!chats.some(c => c.id === payload.id)) chats.unshift(payload); renderChats(); }
      else if (event === 'typing' && activeChatId === payload.chatId) {
        const c = chats.find(x => x.id === payload.chatId);
        $('r-sub').textContent = payload.isTyping ? 'печатает...' : (c.type === 'dm' ? fmtLast(c.peer) : `${c.membersCount ?? c.members.length} участн.`);
      } else if (event === 'presence') {
        chats.forEach(c => { if (c.peer?.id === payload.userId) { c.peer.online = payload.online; c.peer.lastSeen = payload.lastSeen; } });
        contacts.forEach(u => { if (u.id === payload.userId) { u.online = payload.online; u.lastSeen = payload.lastSeen; } });
        renderContacts(); renderChats();
      } else if (event === 'rating:update') { updateRatingDisplay(payload);refreshAllData().catch(()=>{}); }
      else if (event === 'user:update') { currentUser = payload; applySettings(); refreshAllData(); }
      else if (event === 'chat:removed') {if(activeChatId===payload.chatId)closeChat();refreshAllData();}
      else if (event === 'call:signal') onWsCall(payload).catch(e=>{showToast(e.message);endCall();});
    } catch {}
  };
}

function openFrozenSupportChat(){const support=chats.find(c=>c.botId==='cw-support');if(!support)return showToast('Чат поддержки недоступен. Напишите на cowingram@gmail.com');closeModal();switchTab('chats');openChat(support.id);}
function showFrozenNotice(){openModal(`${modalHead('Аккаунт заморожен')}<p class="muted shop-confirm">Отправка сообщений и некоторые действия ограничены. Вы можете обратиться в поддержку:</p><p><a href="mailto:cowingram@gmail.com">cowingram@gmail.com</a></p><button class="btn1" onclick="openFrozenSupportChat()">Написать в поддержку CW-Gram</button>`,'screen');}
async function bootApp() {
  $('auth-screen').classList.add('hidden'); $('app-shell').classList.remove('hidden'); $('chats-skeleton').classList.remove('hidden');
  try { await refreshAllData(); connectWS(); bindNativeNotifications(); openNotificationChat(); if (currentUser?.frozen) showFrozenNotice(); } catch (e) { showToast(e.message); if (token) { $('connection-state').classList.remove('hidden'); connectWS(); } } finally { $('chats-skeleton').classList.add('hidden'); }
}

function refreshAllData() {
  if (refreshPromise) return refreshPromise;
  const requestToken = token;
  const pending = loadAllData(requestToken);
  refreshPromise = pending;
  pending.finally(() => { if (refreshPromise === pending) refreshPromise = null; }).catch(() => {});
  return pending;
}
async function loadAllData(requestToken) {
  const [meR, chR, coR, stR, catR] = await Promise.all([api('GET','/api/auth/me'), api('GET','/api/chats'), api('GET','/api/contacts'), api('GET','/api/stories'), api('GET','/api/catalog')]);
  if (!requestToken || requestToken !== token) return;
  currentUser = meR.user; rememberAccount(requestToken); chats = chR.chats; contacts = coR.contacts; blockedUsers = coR.blocked; stories = stR.stories; catalog = catR;
  const uR = await api('GET', `/api/users/${currentUser.id}`);
  if (requestToken !== token) return;
  myGifts = uR.user.gifts || []; savedStories = uR.savedStories || []; selfChannel=uR.channel;
  applySettings(); renderAll();
  if (activeChatId && chats.some(c=>c.id === activeChatId)) renderMessages();else if(activeChatId)closeChat();
}

function applySettings() {
  if (!currentUser) return;
  const s = currentUser.settings || {};
  document.body.classList.toggle('light', s.theme === 'light');
  document.body.classList.toggle('glass-mode', s.theme === 'glass');
  document.body.classList.toggle('snow-on',!!s.snow);
  document.querySelector('.desktop-empty').dataset.scene=selectedScene();
  document.documentElement.style.setProperty('--msg-fs', (s.fontSize || 15) + 'px');
  $('theme-sub').textContent = `${s.theme === 'glass' ? 'Liquid Glass' : s.theme === 'light' ? 'Светлая' : 'Тёмная'} • ${s.fontSize || 15}px`;
  $('notif-sub').textContent = s.notifications !== false ? 'Включены' : 'Выключены';
  $('dl-sub').textContent = `Автозагрузка: ${s.autoDownload !== false ? 'Вкл' : 'Выкл'}`;
}

function renderAll() {
  if (!currentUser) return;
  $('nav-ava').innerHTML = currentUser.avatar ? `<img src="${esc(currentUser.avatar)}">` : esc((currentUser.firstName[0] || 'C').toUpperCase());
  const tot = chats.filter(c => !c.archived).reduce((s, c) => s + (c.unread || 0), 0);
  $('nav-unread-badge').textContent = tot; $('nav-unread-badge').classList.toggle('hidden', tot === 0);
  renderStories(); renderChats(); renderContacts(); renderSettings(); renderProfile();
}

function switchTab(t) {
  if (activeTab !== t && activeChatId) closeChat();
  activeTab = t;
  ['chats', 'contacts', 'settings', 'profile'].forEach(x => { $('view-' + x).classList.toggle('hidden', x !== t); $('nav-' + x).classList.toggle('active', x === t); $('nav-' + x).setAttribute('aria-current',x === t?'page':'false'); });
}

function ratingBadge(u, interactive = true) {
  const r = u?.rating || {level:0,points:0,floor:0,next:100};
  const label = 'Рейтинг CW-Gram: уровень ' + r.level;
  const cls = 'rating-badge ' + (r.level < 0 ? 'rating-negative' : r.level === 0 ? 'rating-neutral' : r.level >= 5 ? 'rating-high' : 'rating-positive');
  return interactive ? `<button class="${cls}" title="${label}" aria-label="${label}" data-rating-user="${esc(u?.id)}" data-rating="${r.points},${r.level},${r.floor},${r.next ?? ''}" onclick="event.stopPropagation();showRating(this)"><span>${r.level}</span></button>` : `<span class="${cls} small-rating" title="${label}"><span>${r.level}</span></span>`;
}
function updateRatingDisplay({userId,rating,verified,premium,supporter}) {
  if (!rating || !currentUser) return;
  const update = u => { u.rating=rating; if(typeof verified==='boolean') u.verified=verified; if(typeof premium==='boolean') u.premium=premium; if(typeof supporter==='boolean')u.supporter=supporter; };
  if (currentUser.id === userId) update(currentUser);
  for (const chat of chats) if (chat.peer?.id === userId) update(chat.peer);
  for (const contact of contacts) if (contact.id === userId) update(contact);
  for (const badge of document.querySelectorAll('[data-rating-user]')) {
    if (badge.dataset.ratingUser === userId) badge.outerHTML = ratingBadge({id:userId,rating});
  }
  if(typeof verified==='boolean') for(const badge of document.querySelectorAll('[data-verified-user]')) if(badge.dataset.verifiedUser===userId) badge.outerHTML=verifiedBadge({id:userId,verified},badge.dataset.interactive==='true');
  if(typeof premium==='boolean') for(const badge of document.querySelectorAll('[data-premium-user]')) if(badge.dataset.premiumUser===userId) badge.outerHTML=premiumBadge({id:userId,premium});
  if(typeof supporter==='boolean')for(const el of document.querySelectorAll('[data-supporter-user]'))if(el.dataset.supporterUser===userId)el.outerHTML=supporterBadge({id:userId,supporter},el.dataset.interactive==='true');
  renderChats(); renderContacts();
}
function showRating(el) {
  const [points,level,floor,nextRaw] = el.dataset.rating.split(',');
  const next = Number(nextRaw), value = Number(points), start = Number(floor);
  const progress = nextRaw ? Math.max(0,Math.min(100,(value-start)/(next-start)*100)) : 100;
  const badge = ratingBadge({rating:{points:value,level:Number(level),floor:start,next:nextRaw?next:null}},false);
  openModal(`<div class="rating-detail"><div class="rating-medal">${badge}</div><h3>Уровень ${Number(level)}</h3><div class="muted">Рейтинг профиля</div><div class="rating-points">${uiIcon('star')} ${value.toLocaleString('ru-RU')}</div><div class="rating-progress" role="progressbar" aria-label="Прогресс уровня" aria-valuenow="${Math.round(progress)}" aria-valuemin="0" aria-valuemax="100"><span style="width:${progress}%"></span></div><p class="muted">${nextRaw ? (next-value).toLocaleString('ru-RU')+' ★ до уровня '+(Number(level)+1) : 'Достигнут технический предел'}</p><div class="rating-explainer"><strong>Как работает рейтинг?</strong><p>Покупка подарков и коллекционных предметов повышает рейтинг. Возврат звёзд или обмен подарка снижает его. Баланс и рейтинг — разные вещи.</p></div></div>`);
}
// Alpine appearance and media controls
const scenes={dusk:'Сумерки',aurora:'Сияние',dawn:'Рассвет',plain:'Без фото'};
const scenePath=id=>'/scenes/'+id+'.jpg';
function selectedScene(){
  const scene=currentUser?.settings?.wallpaper;
  return Object.hasOwn(scenes,scene)?scene:'dusk';
}
function scenePicker(forProfile=false){
  return '<div class="scene-picker">'+Object.entries(scenes).filter(([id])=>!forProfile||id!=='plain').map(([id,label])=>
    `<button type="button" class="scene-option" data-scene="${id}" aria-pressed="${!forProfile&&selectedScene()===id}" onclick="${forProfile?'setCoverPhoto(this)':'previewScene(this)'}"><span style="${id==='plain'?'':'background-image:url('+scenePath(id)+')'}">${uiIcon('check')}</span>${label}</button>`
  ).join('')+'</div>';
}
function applyChatBackground(c){
  const area=$('msgs-list'),id=selectedScene();
  area.style.cssText=bannerStyle(c.chatBackground);
  area.dataset.scene=c.chatBackground?'custom':id;
}
function previewScene(btn){
  btn.parentNode.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
  $('appearance-preview').dataset.scene=btn.dataset.scene;
}
function openChatAppearanceModal(){
  const s=currentUser.settings||{};
  openModal(`${modalHead('Оформление')}<div class="chat-preview" id="appearance-preview" data-scene="${selectedScene()}"><div class="msg in">Как тебе новый фон?</div><div class="msg out">Очень красиво!</div></div>
    <h4 class="sheet-section-title">Обои чатов</h4>${scenePicker()}
    <label class="field-label" for="ap-th">Тема</label><select class="tf note-field" id="ap-th"><option value="dark">Тёмная</option><option value="light">Светлая</option><option value="glass">iOS · Liquid Glass</option></select>
    <label class="field-label" for="ap-fs">Размер текста</label><select class="tf note-field" id="ap-fs">${[14,15,17].map(n=>`<option value="${n}">${n} пикс.</option>`).join('')}</select>
    <button class="btn1 shop-back" onclick="saveAppearance()">Применить</button>`,'screen');
  $('ap-th').value=['light','glass'].includes(s.theme)?s.theme:'dark';
  $('ap-fs').value=s.fontSize||15;
  $('ap-fs').onchange=()=>$('appearance-preview').style.setProperty('--msg-fs',$('ap-fs').value+'px');
}
async function saveAppearance(){
  try{
    const r=await api('PATCH','/api/profile/settings',{theme:$('ap-th').value,fontSize:Number($('ap-fs').value),wallpaper:$('appearance-preview').dataset.scene});
    currentUser.settings=r.settings; applySettings();
    const chat=chats.find(c=>c.id===activeChatId);if(chat)applyChatBackground(chat);
    closeModal();showToast('Оформление сохранено');
  }catch(e){showToast(e.message);}
}
async function setCoverPhoto(button){
  const sample=$('banner-sample');
  button.parentNode.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  try{
    const response=await fetch(scenePath(button.dataset.scene));
    if(!response.ok)throw Error();
    const reader=new FileReader();
    reader.onload=()=>{if(sample.isConnected&&button.getAttribute('aria-pressed')==='true')setBanner(reader.result);};
    reader.readAsDataURL(await response.blob());
  }catch{showToast('Не удалось загрузить обложку');}
}
function composerKey(e){
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&!matchMedia('(pointer:coarse)').matches){e.preventDefault();sendTextMessage();}
}
function jumpLast(){const w=$('msgs-list');w.scrollTo({top:w.scrollHeight,behavior:'smooth'});}
function updateJump(){const w=$('msgs-list');$('jump-last').classList.toggle('hidden',w.scrollHeight-w.clientHeight-w.scrollTop<220);}
$('msgs-list').addEventListener('scroll',updateJump,{passive:true});
let swipeStart=null;
$('msgs-list').addEventListener('touchstart',e=>{
  swipeStart=null;
  const row=e.target.closest('.msg[id]');
  if(!row||e.touches.length!==1||selectedMsgIds.size||$('chat-composer').classList.contains('hidden')||e.target.closest('audio,video,button,a'))return;
  swipeStart={x:e.touches[0].clientX,y:e.touches[0].clientY,row};
},{passive:true});
function finishSwipe(e){
  if(!swipeStart)return;
  const {x,y,row}=swipeStart;swipeStart=null;
  row.style.removeProperty('transform');
  if(e.type==='touchcancel'||!row.isConnected)return;
  const t=e.changedTouches[0];
  if(x-t.clientX>60&&Math.abs(t.clientY-y)<32){replyMsg(row.id.slice(4));$('m-inp').focus();}
}
$('msgs-list').addEventListener('touchmove',e=>{
  if(!swipeStart)return;
  const {x,y,row}=swipeStart,t=e.touches[0];
  if(e.touches.length!==1||Math.abs(y-t.clientY)>32){swipeStart=null;row.style.removeProperty('transform');return;}
  if(x>t.clientX+10)row.style.transform='translateX(-'+Math.min(56,(x-t.clientX)*.65)+'px)';
},{passive:true});
for(const name of ['touchend','touchcancel'])$('msgs-list').addEventListener(name,finishSwipe,{passive:true});

let gallery=[],photoIndex=0;
function viewPhoto(url,chatId){
  const dlg=$('photo-dialog');
  gallery=chatId?(chats.find(c=>c.id===chatId)?.messages||[]).filter(m=>m.type==='photo'&&m.mediaUrl).map(m=>m.mediaUrl):[];
  gallery=gallery.map(src=>{try{return new URL(src,location.href).href;}catch{return '';}}).filter(Boolean);
  if(!gallery.includes(url))gallery=[url];
  photoIndex=gallery.indexOf(url);dlg.showModal();stepPhoto(0);
}
function stepPhoto(delta){
  if(!gallery.length)return;
  photoIndex=(photoIndex+delta+gallery.length)%gallery.length;
  $('photo-current').src=gallery[photoIndex];
  $('photo-current').classList.remove('enlarged');
  $('photo-count').textContent=gallery.length>1?(photoIndex+1)+' из '+gallery.length:'';
  document.querySelector('.photo-steps').classList.toggle('hidden',gallery.length<2);
}
function zoomPhoto(){$('photo-current').classList.toggle('enlarged');}
$('photo-dialog').addEventListener('close',()=>{gallery=[];$('photo-current').removeAttribute('src');});
$('photo-dialog').addEventListener('keydown',e=>{if(e.key==='ArrowRight')stepPhoto(1);if(e.key==='ArrowLeft')stepPhoto(-1);e.stopPropagation();});
document.addEventListener('click',e=>{
  const img=e.target.closest('.orbit-ava img,.msg .m-img,.media-thumb img');
  if(!img||selectedMsgIds.size)return;
  e.stopPropagation();
  viewPhoto(img.src,img.closest('.media-thumb')?.dataset.chat||(!img.closest('.orbit-ava')?activeChatId:null));
},true);

function renderGiftShelf(){
  const f=$('gift-filter').value;
  const gifts=myGifts.filter(g=>f==='all'||f==='instances'||(f==='pinned'?g.pinned:f==='nft'?g.isNft:!g.isNft));
  $('profile-gifts-grid').innerHTML=groupedGifts(gifts,true,f!=='instances')||'<p class="shop-empty muted">'+(myGifts.length?'Нет подходящих подарков':'Подарков пока нет')+'</p>';
}
const artByKey={
 heart:'red_heart',teddy:'teddy_bear',giftbox:'wrapped_gift',rose:'rose',cake:'birthday_cake',bouquet:'bouquet',rocket:'rocket',champagne:'bottle_with_popping_cork',trophy:'trophy',ring:'ring',gem:'gem_stone',
 plushpepe:'frog',heartlocket:'heart_with_ribbon',resistancedog:'dog_face',durovscap:'top_hat',scaredcat:'cat_face',preciouspeach:'cherry_blossom',heroichelmet:'crown',lootbag:'wrapped_gift',astralshard:'gem_stone',swisswatch:'watch',kissedfrog:'frog',vintagecigar:'fire',signetring:'ring',electricskull:'alien',eternalrose:'rose',khabibspapakha:'top_hat',easteregg:'rainbow',lolpop:'lollipop',toybear:'teddy_bear',jellybunny:'rabbit_face',candycane:'candy',gingercookie:'cookie',snowglobe:'snowman',jinglebells:'christmas_tree',lovecandle:'red_heart',starnotepad:'star',magicpotion:'magic_wand',crystalball:'crystal_ball',jackinthebox:'jack-o-lantern',bdaycandle:'birthday_cake',flyingbroom:'crescent_moon',moussecake:'shortcake',berrybox:'bouquet',lightsword:'sparkles',minioscar:'trophy',spicedwine:'hot_beverage',snoopdogg:'dog_face'
};
function giftPreview(g){
 const key=g.slug||g.regularId||g.id, tpl=(g.slug?catalog.nft:catalog.regular).find(x=>(x.slug||x.id)===key);
 const art=g.art||tpl?.art||artByKey[key]||'wrapped_gift';
 const fallback=/^[a-z0-9_-]+$/.test(art)?'/art/'+art+'.png':'/art/wrapped_gift.png';
 const original=/^(cowin|dragoncore|emeraldcap|rubylantern|astrofox|sapphirewing|compass|jellylight|heartmist|chromeowl|ambercat|nebula|seaturtle|moonrelic|lotus|icephoenix)$/.test(key);
 const remote=(g.preview||tpl?.preview)&&/^[a-z0-9]+$/.test(key);
 return {src:original?'/collectibles/'+key+'.webp':remote?'https://nft.fragment.com/gift/'+key+'-'+(Number(tpl?.sampleId||g.sampleId)||1)+'.medium.jpg':fallback,fallback,remote};
}
function giftImgHtml(g,sz=56){
 const p=giftPreview(g);
 return `<img class="gift-picture ${p.remote?'reference-art':''}" loading="${sz<=44?'eager':'lazy'}" decoding="async" referrerpolicy="no-referrer" width="${sz}" height="${sz}" src="${p.src}" alt="${esc(g.name)}" ${p.remote?`data-fallback="${p.fallback}" onerror="this.onerror=null;this.classList.remove('reference-art');this.src=this.dataset.fallback"`:''}>`;
}
function groupedGifts(items,own,group=true){
 const sorted=[...items].sort((a,b)=>Number(b.pinned)-Number(a.pinned));
 if(!group)return sorted.map(g=>giftCard(g,own)).join('');
 const groups=new Map();for(const g of sorted){const k=g.slug||g.regularId||g.uid;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(g);}
 return [...groups.values()].map(list=>list.length===1?giftCard(list[0],own):giftCard(list[0],own,list.length)).join('');
}
function openGiftGroup(key,own){
 const items=(own?myGifts:peerSnapshot?.user.gifts||[]).filter(g=>(g.slug||g.regularId||g.uid)===key);
 openModal(`${modalHead(items[0]?.name||'Подарки')}<p class="muted">Экземпляров в коллекции: ${items.length}</p><div class="g-grid">${groupedGifts(items,own,false)}</div>`,'screen');
}
// ==================== ИСТОРИИ ====================
function renderStories() {
  const ava = currentUser.avatar ? `<img src="${esc(currentUser.avatar)}">` : esc(currentUser.firstName[0]);
  $('stories-strip').classList.toggle('hidden',!stories.length);
  $('stories-strip').innerHTML = `<button class="st-node st-add" onclick="openCreateStoryModal()" aria-label="Создать историю"><div class="st-ring"><div class="st-core">${ava}</div></div><span class="st-add-btn">${uiIcon('plus')}</span><div class="st-txt">Моя история</div></button>` +
    stories.map((s, i) => `<button class="st-node" onclick="openStoryViewer(${i})" aria-label="История: ${esc(s.authorName)}"><div class="st-ring ${(s.viewers||[]).includes(currentUser.id)?'seen':''}"><div class="st-core">${s.authorAvatar ? `<img src="${esc(s.authorAvatar)}" alt="">` : esc((s.authorName||'U')[0])}</div></div><div class="st-txt">${esc(s.authorName)}</div></button>`).join('');
}
function openCreateStoryModal() {
  openModal(`<h3 style="margin-bottom:12px;">Новая история</h3><div class="fg"><input id="st-txt" class="tf" placeholder="Текст истории"/><select id="st-priv" class="tf"><option value="everybody">Все</option><option value="contacts">Контакты</option><option value="nobody">Никто</option></select></div><input id="st-file" type="file" accept="image/*,video/*" class="hidden" onchange="publishMediaStory(this)"/><label style="display:flex;gap:8px;margin-bottom:12px;font-size:13.5px;"><input type="checkbox" id="st-save" checked/> Сохранить в профиле</label><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;"><button class="btn2" onclick="$('st-file').click()">${uiIcon('camera')} Фото и видео</button><button class="btn1" onclick="publishTextStory()">Опубликовать</button></div>`);
}
async function publishTextStory() {
  const text = $('st-txt').value.trim(); if (!text) return showToast('Введите текст');
  await api('POST', '/api/stories', { type: 'text', text, privacy: $('st-priv').value, savedToProfile: $('st-save').checked });
  closeModal(); await refreshAllData(); showToast('История опубликована');
}
function publishMediaStory(inp) {
  const f = inp.files[0]; if (!f) return; const r = new FileReader();
  r.onload = async e => {
    const up = await api('POST', '/api/upload', { dataUrl: e.target.result, fileName: f.name });
    await api('POST', '/api/stories', { type: f.type.startsWith('video') ? 'video' : 'photo', text: $('st-txt').value.trim(), mediaUrl: up.url, privacy: $('st-priv').value, savedToProfile: $('st-save').checked });
    closeModal(); await refreshAllData(); showToast('История опубликована');
  };
  r.readAsDataURL(f);
}
function openStoryViewer(i) {
  const s = stories[i]; if (!s) return;
  api('POST', `/api/stories/${s.id}/view`).catch(() => {});
  if (!s.viewers.includes(currentUser.id)) s.viewers.push(currentUser.id);
  renderStories();
  $('sv-ava').innerHTML = s.authorAvatar ? `<img src="${esc(s.authorAvatar)}">` : esc((s.authorName||'U')[0]);
  $('sv-author').textContent = s.authorName; $('sv-time').textContent = fmtTime(s.createdAt);
  $('sv-media').innerHTML = s.type === 'photo' && s.mediaUrl ? `<div><img src="${esc(s.mediaUrl)}"><p style="margin-top:10px;font-size:15px;">${esc(s.text)}</p></div>` : s.type === 'video' && s.mediaUrl ? `<video src="${esc(s.mediaUrl)}" controls autoplay></video>` : `<div style="padding:28px;border-radius:20px;background:linear-gradient(135deg,#173c42,#0d1b2a);">${esc(s.text)}</div>`;
  $('sv-footer').innerHTML = `<span class="muted" style="font-size:13px;">👁️ ${s.viewerCount ?? s.viewers.length}</span><span style="flex:1"></span><button class="btn2" style="width:auto;padding:8px 14px;" onclick="closeStoryViewer()">Закрыть</button>`;
  $('story-viewer').classList.remove('hidden');
  let p = 0; $('sv-progress').style.width = '0%'; clearInterval(storyTimer);
  storyTimer = setInterval(() => { p += 2; $('sv-progress').style.width = p + '%'; if (p >= 100) closeStoryViewer(); }, 100);
}
function closeStoryViewer() { clearInterval(storyTimer); $('story-viewer').classList.add('hidden'); }

// ==================== ЧАТЫ И ПЕРЕПИСКА ====================
function setFolder(f, el) { el.scrollIntoView({block:'nearest',inline:'nearest'});activeFolder = f; document.querySelectorAll('.folder').forEach(x => x.classList.remove('active')); el.classList.add('active'); renderChats(); }
function renderChats() {
  const list = chats.filter(c => activeFolder === 'archived' ? c.archived : (!c.archived && (activeFolder === 'all' || c.type === activeFolder || (activeFolder==='unread' && c.unread>0))))
    .sort((a,b) => Number(!!b.pinned)-Number(!!a.pinned) || (b.messages.at(-1)?.createdAt || 0) - (a.messages.at(-1)?.createdAt || 0));
  const unread = chats.filter(c => !c.archived).reduce((n,c)=>n+(c.unread||0),0);
  $('nav-unread-badge').textContent = unread; $('nav-unread-badge').classList.toggle('hidden', !unread);
  $('folder-count').textContent=unread||'';
  $('chats-list').innerHTML = list.length ? list.map(c => {
    const last = c.messages.at(-1),draft=activeChatId===c.id?'':chatDrafts.get(c.id)?.trim();
    const sub = last ? (last.type === 'gift' ? 'Подарок: '+(last.giftSnapshot?.name||'') : last.type === 'photo' ? 'Фото' : last.type === 'video' ? 'Видео' : last.type === 'voice' ? 'Голосовое сообщение' : last.type === 'file' ? (last.fileName||'Файл') : last.text) : 'Нет сообщений';
    const ava = c.type==='bot'?uiIcon('shield'):c.type === 'saved' ? uiIcon('bookmark') : (c.avatar ? `<img src="${esc(c.avatar)}" alt="">` : esc((c.title[0] || 'C').toUpperCase()));
    const color = /^#[0-9a-f]{6}$/i.test(c.color||'') ? c.color : '#455259';
    const time = last ? (new Date(last.createdAt).toDateString() === new Date().toDateString() ? fmtTime(last.createdAt) : new Date(last.createdAt).toLocaleDateString('ru-RU',{day:'numeric',month:'short'})) : '';
    return `<button class="c-row chat-${c.type} ${c.muted?'is-muted':''} ${activeChatId === c.id ? 'is-active':''}" data-chat-id="${esc(c.id)}" onclick="openChat(this.dataset.chatId)" aria-current="${activeChatId===c.id?'true':'false'}"><span class="ava" style="background-color:${color}">${ava}${c.peer?.online?'<span class="online-dot"></span>':''}</span><span class="c-mid"><span class="c-r1"><span class="c-title"><span class="c-name">${esc(c.title)}</span>${verifiedBadge(c.peer,false)} ${supporterBadge(c.peer,false)} ${premiumBadge(c.peer)} ${c.peer ? ratingBadge(c.peer,false) : ''} ${c.muted?uiIcon('mute'):''}</span><span class="c-time">${last&&last.senderId===currentUser.id?'<span style="color:var(--cyan)">'+uiIcon(last.readBy?.length>1?'checks':'check')+'</span>':''} ${esc(time)} ${c.pinned?uiIcon('pin'):''}</span></span><span class="c-r1" style="margin:0;"><span class="c-sub">${draft?'<b class="draft">Черновик</b> '+esc(draft):(last?.type==='photo'&&last.mediaUrl?'<img class="tiny-photo" src="'+esc(last.mediaUrl)+'" alt="">':'')+(last?.senderId===currentUser.id?'<b class="me-label">Вы</b> · ':'')+esc(sub)}</span>${c.unread?`<span class="badge-cnt">${c.unread}</span>`:''}</span></span></button>`;
  }).join('') : `<div class="empty-content"><div class="empty-mark">${uiIcon(activeFolder==='archived'?'archive':'chat')}</div><h2>${activeFolder==='archived'?'Архив пуст':activeFolder==='unread'?'Всё прочитано':'Чатов пока нет'}</h2><p>${activeFolder==='archived'?'Архивированные переписки появятся здесь.':activeFolder==='unread'?'Здесь появятся непрочитанные чаты.':'Найдите человека, чтобы начать переписку.'}</p>${activeFolder==='archived'?'':'<button class="btn2" onclick="openGlobalSearch()">Найти человека</button>'}</div>`;
}
function openChatsMenu() { openModal(`${modalHead('Чаты')}<div class="action-menu"><button onclick="openAccountSwitcher()">${uiIcon('people')} Аккаунты</button><button onclick="closeModal();openGlobalSearch()">${uiIcon('search')} Найти собеседника</button><button onclick="closeModal();openNewChatModal()">${uiIcon('new')} Создать группу или канал</button><button onclick="closeModal();joinByCodePrompt()">${uiIcon('link')} Войти по коду</button><button onclick="openBots()">${uiIcon('shield')} Боты</button><button onclick="openChatAppearanceModal()">${uiIcon('settings')} Оформление</button></div>`); }
function openNewChatModal() {
  const mem = contacts.map(u => `<label style="display:flex;gap:8px;padding:5px 0;"><input type="checkbox" class="nc-m" value="${u.id}"> ${esc(u.firstName)} ${esc(u.lastName)}</label>`).join('');
  openModal(`<h3 style="margin-bottom:12px;">Создать группу / канал</h3><div class="fg"><select id="nc-t" class="tf"><option value="group">Группа</option><option value="channel">Канал</option></select><input id="nc-n" class="tf" placeholder="Название *"/><input id="nc-d" class="tf" placeholder="Описание"/><select id="nc-p" class="tf"><option value="true">Публичный</option><option value="false">Приватный</option></select></div>${mem?`<div style="max-height:120px;overflow-y:auto;margin-bottom:10px;">${mem}</div>`:''}<button class="btn1" onclick="createChatGroup()">Создать</button>`);
}
async function createChatGroup() {
  try {
    const res = await api('POST', '/api/chats/create', { type: $('nc-t').value, title: $('nc-n').value, description: $('nc-d').value, isPublic: $('nc-p').value === 'true', memberIds: Array.from(document.querySelectorAll('.nc-m:checked')).map(x => x.value) });
    chats.unshift(res.chat); closeModal(); renderChats(); openChat(res.chat.id);
  } catch (e) { showToast(e.message); }
}
function joinByCodePrompt() { openModal(`<h3 style="margin-bottom:12px;">Код приглашения</h3><div class="fg"><input id="jc-i" class="tf" placeholder="ID или код"/></div><button class="btn1" onclick="doJoin()">Вступить</button>`); }
async function doJoin() { try { const r = await api('POST', `/api/chats/${encodeURIComponent($('jc-i').value.trim())}/join`, { inviteCode: $('jc-i').value.trim() }); await refreshAllData(); closeModal(); openChat(r.chat.id); } catch (e) { showToast(e.message); } }

function openChat(id) {
  $('sticker-tray').classList.add('hidden');
  const c = chats.find(x => x.id === id); if (!c) return;
  closePeerProfile(); closeGlobalSearch();
  if (activeChatId && activeChatId !== id) chatDrafts.set(activeChatId,$('m-inp').value);
  if (activeChatId !== id) $('m-inp').value = chatDrafts.get(id) || '';
  activeChatId = id; $('msgs-list').dataset.chatId = '';
  c.unread = 0; api('POST', `/api/chats/${id}/read`).catch(() => {}); renderAll();
  $('r-name').innerHTML = `<span class="room-name-text">${esc(c.title)}</span>${c.peer ? verifiedBadge(c.peer)+supporterBadge(c.peer)+premiumBadge(c.peer)+ratingBadge(c.peer) : ''}`; $('r-sub').textContent = c.type==='bot'?'бот':c.type === 'saved' ? 'облачное хранилище' : c.type === 'dm' ? fmtLast(c.peer) : `${c.membersCount ?? c.members.length} участн.`;
  $('chat-room').dataset.kind=c.type;
  $('r-ava').style.background = c.color || '#45c4cc'; $('r-ava').innerHTML = c.type==='bot'?uiIcon('shield'):c.type === 'saved' ? uiIcon('bookmark') : (c.avatar ? `<img src="${esc(c.avatar)}">` : esc((c.title[0] || 'C').toUpperCase()));
  $('chat-room').classList.toggle('bot-chat',c.type==='bot');
  applyChatBackground(c); $('bot-start-bar').classList.toggle('hidden',c.type!=='bot'||c.messages.length>0);
  const readOnly=c.type==='channel'&&!c.admins.includes(currentUser.id);$('channel-readonly').classList.toggle('hidden',!readOnly);$('chat-composer').classList.toggle('hidden',readOnly||(c.type==='bot'&&!c.messages.length));
  clearSelection(); cancelReply(); closeChatSearch(); renderPinnedBar(c); $('chat-room').classList.remove('hidden'); renderMessages(true); onMessageInput();
}
function closeChat() { closePeerProfile(); if (activeChatId) chatDrafts.set(activeChatId,$('m-inp').value); $('chat-room').classList.add('hidden'); $('sticker-tray').classList.add('hidden'); activeChatId = null; $('m-inp').value = ''; if(currentUser) renderChats(); }
function renderPinnedBar(c) { const pm = c.pinnedMessageId ? c.messages.find(m => m.id === c.pinnedMessageId) : null; $('r-pinned-bar').classList.toggle('hidden', !pm); const unpin=$('r-pinned-bar').querySelector('button');if(unpin)unpin.classList.toggle('hidden',c.type==='channel'&&!c.admins.includes(currentUser.id));if(pm)$('r-pinned-txt').textContent=pm.text||'Медиа'; }
async function unpinChatMsg() { await api('POST', `/api/chats/${activeChatId}/pin`, { msgId: null }); const c = chats.find(x => x.id === activeChatId); c.pinnedMessageId = null; renderPinnedBar(c); }
function scrollToPinned() { const c = chats.find(x => x.id === activeChatId); $('msg_' + c?.pinnedMessageId)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }

function renderMessages(forceBottom = false) {
  const c = chats.find(x => x.id === activeChatId); if (!c) return;
  const q = ($('r-search-inp').value || '').toLowerCase();
  const list = q ? c.messages.filter(m => (m.text || '').toLowerCase().includes(q)) : c.messages;
  const wrap = $('msgs-list');
  if(c.type==='bot'){ $('bot-start-bar').classList.toggle('hidden',!!c.messages.length);$('chat-composer').classList.toggle('hidden',!c.messages.length); }
  const nearBottom = wrap.scrollHeight - wrap.scrollTop - wrap.clientHeight < 100;
  const previousTop = wrap.scrollTop, changed = wrap.dataset.chatId !== c.id;
  wrap.dataset.chatId = c.id;
  let previousDay = '';
  wrap.innerHTML = list.map((m,i) => {
    const day = m.createdAt ? new Date(m.createdAt).toDateString() : '';
    const separator = day && day !== previousDay ? '<div class="msg-day">'+esc(fmtDay(m.createdAt))+'</div>' : '';
    previousDay = day;
    if (m.type === 'system') return separator + `<div class="msg sys">${esc(m.text)}</div>`;
    const grouped = !separator && list[i-1]?.senderId === m.senderId && list[i-1]?.type !== 'system';
    const isOut = m.senderId === currentUser.id, rep = m.replyToId ? c.messages.find(x => x.id === m.replyToId) : null;
    const reacts = Object.entries(m.reactions || {}).filter(([em, ids]) => REACTS.includes(em) && Array.isArray(ids)).map(([em, ids]) => `<span class="r-tag" onclick="event.stopPropagation();reactMsg('${m.id}','${em}')">${em} ${ids.length}</span>`).join('');
    let b = '';
    if (!grouped && !isOut && ['group','channel'].includes(c.type)) {
      const sender = c.members.find(member=>member.id === m.senderId);
      if (sender?.name) b += '<div class="msg-sender">'+esc(sender.name)+'</div>';
    }
    if (m.forwardedFrom) b += `<div class="muted" style="font-size:11px;margin-bottom:2px;">↪ от ${esc(m.forwardedFrom)}</div>`;
    if (rep) b += `<div class="r-box">${esc(rep.text || 'Медиа')}</div>`;
    if (m.type === 'photo' && m.mediaUrl) b += `<img class="m-img" alt="Фото" src="${esc(m.mediaUrl)}">`;
    if (['video','circle'].includes(m.type) && m.mediaUrl) b += `<video playsinline class="m-video ${m.type==='circle'?'video-circle':''}" src="${esc(m.mediaUrl)}" controls></video>`;
    if (m.type === 'voice' && m.mediaUrl) b += `<audio controls src="${esc(m.mediaUrl)}" style="max-width:210px;height:34px;"></audio>`;
    if (m.type === 'file' && m.mediaUrl) b += `<a href="${esc(m.mediaUrl)}" download="${esc(m.fileName||'file')}" style="color:var(--cyan);font-weight:600;display:block;margin-bottom:4px;">${uiIcon('file')} ${esc(m.fileName||'Файл')}</a>`;
    if (m.type === 'gift' && m.giftSnapshot) { const g=m.giftSnapshot;return separator+`<article id="msg_${m.id}" class="gift-message" style="${giftSurface(g)}" onclick="openGiftMessage('${m.id}')"><span class="gift-message-tag">${isOut?'Вы отправили подарок':'Вам отправили подарок'}</span><div class="gift-message-art">${giftImgHtml(g,136)}</div><strong>${esc(g.name)} ${g.isNft?'#'+g.num:''}</strong>${m.text?`<p>${esc(m.text)}</p>`:''}<span class="gift-message-time">${fmtTime(m.createdAt)}</span><button class="btn2" onclick="event.stopPropagation();openGiftMessage('${m.id}')">Подробнее о подарке</button></article>`; }
    if(m.type==='text'&&Object.hasOwn(stickerImages,m.text))b+=`<img class="cw-sticker" src="/art/${stickerImages[m.text]}.png" alt="${esc(m.text)}">`;
    else if (m.text) b += `<span>${esc(m.text).replace(/@(\w+)/g, '<span style="color:var(--cyan);font-weight:600;">@$1</span>')}</span>`;
    if(m.botAction==='support'&&c.botId==='cowin-verif'&&!currentUser.supporter)b+=`<button class="btn1 bot-action" onclick="event.stopPropagation();claimSupport(this)">${uiIcon('heart')} Я поддерживаю проект</button>`;
    if(c.type==='channel'&&(m.paidStars||c.paidReactions))b+=`<button class="paid-reaction" onclick="event.stopPropagation();openPaidReaction('${m.id}')">${uiIcon('star')} ${m.paidStars||'Поддержать'}</button>`;
    return separator + `<div id="msg_${m.id}" class="msg ${grouped?'grouped':''} ${isOut?'out':'in'} ${selectedMsgIds.has(m.id)?'selected':''}" onclick="onMsgClick('${m.id}')">${b}<span class="m-meta">${c.type==='channel'?`${uiIcon('eye')} ${m.views||1} `:''}${m.edited?'изм. ':''}${fmtTime(m.createdAt)} ${isOut?uiIcon(m.readBy?.length>1?'checks':'check'):''}</span>${reacts?`<div class="r-row">${reacts}</div>`:''}</div>`;
  }).join('');
  if (!list.length) wrap.innerHTML = `<div class="empty-content"><div class="empty-mark">${uiIcon('chat')}</div><h2>${q?'Ничего не найдено':'Начните диалог'}</h2><p>${q?'Измените поисковый запрос.':'Отправьте первое сообщение.'}</p></div>`;
  wrap.scrollTop = changed || forceBottom || nearBottom ? wrap.scrollHeight : previousTop;updateJump();
}

function onMessageInput() {
  const field=$('m-inp');field.style.height='auto';field.style.height=Math.min(field.scrollHeight,128)+'px';
  const has = $('m-inp').value.trim().length > 0;
  $('btn-voice').classList.toggle('hidden', has); $('btn-send').classList.toggle('hidden', !has);
  if (ws?.readyState === 1 && activeChatId) {
    ws.send(JSON.stringify({ event: 'typing', payload: { chatId: activeChatId, isTyping: has } }));
    clearTimeout(typingTimer); const chatId = activeChatId; typingTimer = setTimeout(() => { if (ws?.readyState === 1) ws.send(JSON.stringify({ event: 'typing', payload: { chatId, isTyping: false } })); }, 2000);
  }
}
async function sendTextMessage() {
  const text = $('m-inp').value.trim(); if (!text || !activeChatId || sending) return;
  const chatId = activeChatId, original = $('m-inp').value, reply = replyToId;
  sending = true; $('btn-send').disabled = true;
  try {
    const {message} = await api('POST', `/api/chats/${chatId}/messages`, { type: 'text', text, replyToId: reply });
    const chat = chats.find(c => c.id === chatId);
    if (chat && !chat.messages.some(m => m.id === message.id)) chat.messages.push(message);
    if (activeChatId === chatId) {
      if ($('m-inp').value === original) { $('m-inp').value = ''; chatDrafts.delete(chatId); }
      if (replyToId === reply) cancelReply();
      onMessageInput(); renderMessages(true);
    }
    renderChats();
  } catch (e) { showToast(e.message); }
  finally { sending = false; $('btn-send').disabled = false; }
}
function openAttachMenu() { openModal(`<h3 style="margin-bottom:12px;">Прикрепить</h3><button class="btn2" style="margin-bottom:8px;" onclick="closeModal();$('c-media-file').click()">${uiIcon('camera')} Фото / Видео</button><button class="btn2 shop-back" onclick="closeModal();recordCircle()">${uiIcon('camera')} Видеокружок</button><button class="btn2" onclick="closeModal();$('c-doc-file').click()">${uiIcon('file')} Файл</button>`); }
function uploadChatMedia(inp) {
  const f = inp.files[0]; if (!f || !activeChatId) return; const chatId = activeChatId, reply = replyToId; const r = new FileReader();
  if (f.size > 12 * 1024 * 1024) return showToast('Файл больше 12 МБ');
  r.onload = async e => { try { const up = await api('POST','/api/upload',{dataUrl:e.target.result,fileName:f.name}); await api('POST',`/api/chats/${chatId}/messages`,{type:f.type.startsWith('video')?'video':'photo',mediaUrl:up.url,fileName:f.name,replyToId:reply}); if (activeChatId === chatId) cancelReply(); await refreshAllData(); } catch(err){showToast(err.message);} };
  r.readAsDataURL(f); inp.value = '';
}
function uploadChatDoc(inp) {
  const f = inp.files[0]; if (!f || !activeChatId) return; const chatId = activeChatId, reply = replyToId; const r = new FileReader();
  if (f.size > 12 * 1024 * 1024) return showToast('Файл больше 12 МБ');
  r.onload = async e => { try { const up = await api('POST','/api/upload',{dataUrl:e.target.result,fileName:f.name}); await api('POST',`/api/chats/${chatId}/messages`,{type:'file',mediaUrl:up.url,fileName:f.name,replyToId:reply}); if (activeChatId === chatId) cancelReply(); await refreshAllData(); } catch(err){showToast(err.message);} };
  r.readAsDataURL(f); inp.value = '';
}
async function toggleVoiceRecord() {
  const btn = $('btn-voice');
  const chatId = activeChatId;
  if (!chatId) return;
  if (mediaRecorder?.state === 'recording') { mediaRecorder.stop(); btn.classList.remove('recording'); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); recordedChunks = [];
    mediaRecorder = new MediaRecorder(stream); mediaRecorder.ondataavailable = e => { if (e.data.size > 0) recordedChunks.push(e.data); };
    mediaRecorder.onstop = () => {
      stream.getTracks().forEach(t => t.stop()); const fr = new FileReader();
      fr.onload = async ev => { try { const up = await api('POST', '/api/upload', { dataUrl: ev.target.result, fileName: 'voice.webm' }); await api('POST', `/api/chats/${chatId}/messages`, { type: 'voice', mediaUrl: up.url }); await refreshAllData(); } catch (e) { showToast(e.message); } };
      fr.readAsDataURL(new Blob(recordedChunks, { type: 'audio/webm' }));
    };
    mediaRecorder.start(); btn.classList.add('recording'); showToast('Запись... Нажмите 🎤 чтобы отправить');
  } catch { showToast('Нет доступа к микрофону'); }
}
const stickerImages={'🦊':'fox','🐬':'dolphin','🍦':'ice_cream','🍀':'four_leaf_clover','🐱':'cat_face','❄️':'snowflake','🎈':'balloon','🔥':'fire','❤️':'red_heart','💎':'gem_stone','🚀':'rocket','🎁':'wrapped_gift','👑':'crown','🐸':'frog'};
function toggleStickers() {
  const tray = $('sticker-tray'); tray.classList.toggle('hidden');
  if (!tray.innerHTML) tray.innerHTML = STICKERS.map(s => `<button class="t-btn" style="font-size:26px;" onclick="api('POST','/api/chats/'+activeChatId+'/messages',{type:'text',text:'${s}'});$('sticker-tray').classList.add('hidden');">${stickerImages[s]?`<img alt="${s}" src="/art/${stickerImages[s]}.png" width="32" height="32">`:s}</button>`).join('');
}
function onMsgClick(mid) {
  if (selectedMsgIds.size > 0) return toggleSelectMsg(mid);
  const m = chats.find(x => x.id === activeChatId)?.messages.find(x => x.id === mid); if (!m) return;
  const isOut = m.senderId === currentUser.id;
  const canPin = c.type !== 'channel' || c.admins.includes(currentUser.id);
  openModal(`<div style="display:flex;justify-content:space-around;font-size:24px;margin-bottom:14px;">${REACTS.map(r=>`<span style="cursor:pointer" onclick="reactMsg('${mid}','${r}');closeModal();">${r}</span>`).join('')}</div><button class="btn2" style="margin-bottom:6px;" onclick="replyMsg('${mid}')">${uiIcon('back')} Ответить</button><button class="btn2" style="margin-bottom:6px;" onclick="copyMsg('${mid}')">${uiIcon('copy')} Копировать</button>${canPin ? `<button class="btn2" style="margin-bottom:6px;" onclick="pinMsg('${mid}')">${uiIcon('pin')} Закрепить</button>` : ''}<button class="btn2" style="margin-bottom:6px;" onclick="closeModal();toggleSelectMsg('${mid}')">${uiIcon('check')} Выбрать</button>${isOut&&m.text?`<button class="btn2" style="margin-bottom:6px;" onclick="editMsgPrompt('${mid}')">${uiIcon('edit')} Изменить</button>`:''}<button class="btn2" style="color:var(--red);margin-bottom:6px;" onclick="delMsg('${mid}',false)">${uiIcon('trash')} Удалить у себя</button>${isOut?`<button class="btn2" style="color:var(--red);" onclick="delMsg('${mid}',true)">${uiIcon('trash')} Удалить у всех</button>`:''}`);
}
async function reactMsg(mid, emoji) { await api('POST', `/api/chats/${activeChatId}/messages/${mid}/react`, { emoji }); }
function replyMsg(mid) { const m = chats.find(x => x.id === activeChatId).messages.find(x => x.id === mid); replyToId = mid; $('r-reply-txt').textContent = m.text || 'Медиа'; $('r-reply-bar').classList.remove('hidden'); closeModal(); }
function cancelReply() { replyToId = null; $('r-reply-bar').classList.add('hidden'); }
function copyMsg(mid) { navigator.clipboard?.writeText(chats.find(x => x.id === activeChatId).messages.find(x => x.id === mid)?.text || ''); closeModal(); showToast('Скопировано'); }
async function pinMsg(mid) { await api('POST', `/api/chats/${activeChatId}/pin`, { msgId: mid }); closeModal(); }
function editMsgPrompt(mid) { const m = chats.find(x => x.id === activeChatId).messages.find(x => x.id === mid); openModal(`<h3 style="margin-bottom:10px;">Редактировать</h3><div class="fg"><input id="em-i" class="tf" maxlength="12000" value="${esc(m.text)}"/></div><button class="btn1" onclick="saveEditMsg('${mid}')">Сохранить</button>`); }
async function saveEditMsg(mid) { await api('PATCH', `/api/chats/${activeChatId}/messages/${mid}`, { text: $('em-i').value }); closeModal(); }
async function delMsg(mid, forAll) { await api('DELETE', `/api/chats/${activeChatId}/messages/${mid}`, { forAll }); const c = chats.find(x => x.id === activeChatId); c.messages = c.messages.filter(m => m.id !== mid); closeModal(); renderMessages(); renderChats(); }
function toggleSelectMsg(mid) { if (selectedMsgIds.has(mid)) selectedMsgIds.delete(mid); else selectedMsgIds.add(mid); $('r-select-bar').classList.toggle('hidden', selectedMsgIds.size === 0); $('r-select-count').textContent = `Выбрано: ${selectedMsgIds.size}`; renderMessages(); }
function clearSelection() { selectedMsgIds.clear(); $('r-select-bar').classList.add('hidden'); renderMessages(); }
function forwardSelected() { openModal(`<h3 style="margin-bottom:10px;">Переслать в чат</h3>` + chats.map(c => `<div class="c-row" onclick="doForward('${c.id}')"><span>${esc(c.title)}</span></div>`).join('')); }
async function doForward(tid) { const src=chats.find(x=>x.id===activeChatId);if(!src)return;try{const result=await api('POST',`/api/chats/${tid}/forward`,{sourceChatId:src.id,messageIds:[...selectedMsgIds]});clearSelection();closeModal();await refreshAllData();showToast(`Переслано сообщений: ${result.count}`);}catch(e){showToast(e.message);} }
async function deleteSelected() { for (const id of selectedMsgIds) await api('DELETE', `/api/chats/${activeChatId}/messages/${id}`, { forAll: false }); const c = chats.find(x => x.id === activeChatId); c.messages = c.messages.filter(m => !selectedMsgIds.has(m.id)); clearSelection(); renderMessages(); renderChats(); }
function openChatSearch() { $('r-search-bar').classList.remove('hidden'); $('r-search-inp').focus(); }
function closeChatSearch() { $('r-search-bar').classList.add('hidden'); $('r-search-inp').value = ''; renderMessages(); }
function openChatOptions() { const c=chats.find(x=>x.id===activeChatId);if(!c)return;
  openModal(`${modalHead('Действия чата')}<div class="action-menu"><button onclick="closeModal();openActiveChatInfo()">${uiIcon('person')} ${c.type==='channel'?'О канале':'Информация'}</button><button onclick="closeModal();openChatSearch()">${uiIcon('search')} Поиск в переписке</button>${c.type==='channel'&&c.admins.includes(currentUser.id)?`<button onclick="openChannelSettings()">${uiIcon('settings')} Управление каналом</button><button onclick="openGiveaway()">${uiIcon('gift')} Розыгрыш</button>`:''}<button onclick="openChatAppearanceModal()">${uiIcon('camera')} Обои чатов</button><button onclick="toggleChatPref('mute',${!c.muted})">${uiIcon(c.muted?'bell':'mute')} ${c.muted?'Включить звук':'Выключить звук'}</button><button onclick="toggleChatPref('pinChat',${!c.pinned})">${uiIcon('pin')} ${c.pinned?'Открепить чат':'Закрепить чат'}</button><button onclick="toggleChatPref('archive',${!c.archived})">${uiIcon('archive')} ${c.archived?'Из архива':'В архив'}</button>${c.peer?`<button class="danger" onclick="blockFromChat()">${uiIcon('shield')} ${currentUser.blocked.includes(c.peer.id)?'Разблокировать':'Заблокировать'} пользователя</button>`:''}<button class="danger" onclick="confirmDeleteChat()">${uiIcon('archive')} ${c.type==='channel'&&c.ownerId===currentUser.id?'Удалить канал':c.type==='group'&&c.ownerId===currentUser.id?'Удалить группу':c.type==='channel'||c.type==='group'?'Выйти':'Удалить чат'}</button></div>`);
}
async function toggleChatPref(k,v){const id=activeChatId;if(!id)return;try{const r=await api('PATCH','/api/chats/'+id+'/prefs',{[k]:v});const i=chats.findIndex(c=>c.id===id);if(i>=0)chats[i]=r.chat;closeModal();renderChats();showToast('Обновлено');}catch(e){showToast(e.message);}}
function openActiveChatInfo(){const c=chats.find(x=>x.id===activeChatId);if(!c)return;if(c.type==='dm'&&c.peer)return openPeerProfile(c.peer.id);
  openModal(`${modalHead(c.type==='channel'?'Канал':c.type==='bot'?'Бот':'Информация')}<div class="channel-hero" style="${bannerStyle(c.banner)}"><div class="ava lg" style="background:${escapeColor(c.color)}">${c.avatar?`<img src="${esc(c.avatar)}">`:uiIcon(c.type==='channel'?'globe':c.type==='bot'?'shield':'people')}</div><h3>${esc(c.title)}</h3><p>${c.type==='bot'?'Автоматические ответы':(c.membersCount ?? c.members.length)+' участн.'}</p></div><p class="muted shop-confirm">${esc(c.description||'')}</p>${c.type==='channel'&&c.giveaway?`<div class="card-blk">Розыгрыш: ${esc(c.giveaway.prize)}<p class="muted">${c.giveaway.winnerName?'Победитель: '+esc(c.giveaway.winnerName):'Участники канала участвуют бесплатно'}</p></div>`:''}${c.type==='channel'&&c.admins.includes(currentUser.id)?`<button class="btn1" onclick="openChannelSettings()">${uiIcon('settings')} Управление каналом</button><button class="btn2 shop-back" onclick="openGiveaway()">${uiIcon('gift')} Розыгрыши</button>`:''}${c.inviteCode?`<div class="card-blk" style="margin-top:12px">Код приглашения: <b>${esc(c.inviteCode)}</b></div>`:''}<div class="history-list">${c.members.map(m=>`<div class="history-row">${esc(m.name)}</div>`).join('')}</div>`,'screen');
}

// ==================== КОНТАКТЫ, ПРОФИЛЬ ПОЛЬЗОВАТЕЛЯ, ПОИСК ====================
function renderContacts() {
  const q = ($('contacts-search')?.value || '').toLowerCase();
  const list = contacts.filter(u => (`${u.firstName} ${u.lastName} ${u.username} ${u.phone||''}`).toLowerCase().includes(q));
  $('contacts-list').innerHTML = list.length ? list.map(u => `<div class="c-row" onclick="openPeerProfile('${u.id}')"><div class="ava" style="background:${u.color||'#45c4cc'}">${u.avatar?`<img src="${esc(u.avatar)}">`:esc((u.firstName[0]||'U').toUpperCase())}${u.online?'<span class="online-dot"></span>':''}</div><div class="c-mid"><div class="c-title">${esc(u.firstName)} ${esc(u.lastName)} ${verifiedBadge(u)} ${supporterBadge(u)} ${premiumBadge(u)} ${ratingBadge(u)}</div><div class="c-sub">${esc(fmtLast(u))}</div></div></div>`).join('') : `<div style="text-align:center;color:var(--muted);padding:38px 20px;font-size:14px;">Контактов пока нет</div>`;
  $('blocked-section').classList.toggle('hidden', blockedUsers.length === 0);
  $('blocked-list').innerHTML = blockedUsers.map(u => `<div class="c-row" onclick="toggleBlockPeer('${u.id}')"><div class="ava" style="background:#555">${esc((u.firstName[0]||'U').toUpperCase())}</div><div class="c-mid"><div class="c-title">${esc(u.firstName)} ${esc(u.lastName)} ${verifiedBadge(u)} ${supporterBadge(u)} ${premiumBadge(u)} ${ratingBadge(u)}</div><div class="c-sub" style="color:var(--red);">Нажмите для разблокировки</div></div></div>`).join('');
}
function openAddContactModal() { openModal(`<h3 style="margin-bottom:12px;">Добавить контакт</h3><div class="fg"><input id="ac-q" class="tf" placeholder="Телефон или @username"/></div><button class="btn1" onclick="doAddContact()">Добавить</button>`); }
async function doAddContact() { try { await api('POST','/api/contacts',{query:$('ac-q').value}); closeModal(); await refreshAllData(); showToast('Контакт добавлен'); } catch(e){showToast(e.message);} }

let peerProfileRequest=0, peerSnapshot=null, selfChannel=null;
async function openPeerProfile(uid) {
  if(uid===currentUser.id){closeChat();switchTab('profile');return;}
  const request=++peerProfileRequest;
  $('peer-profile-screen').classList.remove('hidden');$('peer-profile-body').innerHTML='<div class="history-empty muted">Загрузка профиля…</div>';
  $('peer-profile-body').scrollTop=0;
  try {
    const res=await api('GET','/api/users/'+encodeURIComponent(uid));if(request!==peerProfileRequest)return;
    const u=res.user;peerSnapshot=res;
    const ava=profileAvatar(u,u.gifts||[]);
    const dm=chats.find(c=>c.type==='dm'&&c.peer?.id===uid);
    $('peer-profile-body').innerHTML=`<section class="profile-cover" style="${bannerStyle(u.banner)}"><div class="p-hero">${ava}<div class="profile-display-name">${esc(u.firstName)} ${esc(u.lastName)} ${verifiedBadge(u)} ${supporterBadge(u)} ${premiumBadge(u)}</div><div class="profile-presence">${ratingBadge(u)} ${esc(fmtLast(u))}</div></div><div class="p-actions"><button class="p-act" onclick="startDm('${u.id}')">${uiIcon('chat')} Чат</button><button class="p-act" onclick="callPeerProfile('${u.id}')">${uiIcon('phone')} Звонок</button><button class="p-act" onclick="mutePeerProfile('${u.id}')">${uiIcon(dm?.muted?'mute':'bell')} Звук</button><button class="p-act" onclick="openPeerGiftShop('${u.id}')">${uiIcon('gift')} Подарок</button></div>${u.kcoin!==null?`<div class="public-balance">${uiIcon('gem')} ${formatBalance(u.kcoin)} C-Coins</div>`:''}</section>
    ${channelCard(res.channel)}
    ${res.savedStories?.length ? `<div class="card-blk"><div class="blk-hdr">Истории в профиле</div>${res.savedStories.map(story => `<div class="history-row">${esc(story.text || (story.type === 'video' ? 'Видеоистория' : story.type === 'photo' ? 'Фотоистория' : 'История'))}</div>`).join('')}</div>` : ''}
    <div class="card-blk profile-info">${profileDetails(u)}</div>
    <div class="card-blk"><button class="profile-contact" onclick="toggleContactPeer('${u.id}',${res.isContact})">${uiIcon(res.isContact?'close':'people')} ${res.isContact?'Удалить из контактов':'Добавить в контакты'}</button></div>
    <div class="p-subtabs peer-tabs">${[['gifts','Подарки'],['media','Медиа'],['files','Файлы'],['links','Ссылки']].map(([key,title])=>`<button class="p-stab ${key==='gifts'?'active':''}" onclick="setPeerTab('${key}',this)">${title}</button>`).join('')}</div><div id="peer-tab-content"></div>
    ${res.sharedChats?.length?`<div class="card-blk"><div class="blk-hdr">Общие чаты</div>${res.sharedChats.map(c=>`<button class="profile-contact" onclick="closePeerProfile();openChat('${c.id}')">${esc(c.title)}</button>`).join('')}</div>`:''}`;
    $('peer-more-btn').onclick=()=>openPeerActions(res);setPeerTab('gifts');
  }catch(e){if(request===peerProfileRequest){closePeerProfile();showToast(e.message);}}
}
function closePeerProfile(){peerProfileRequest++;$('peer-profile-screen').classList.add('hidden');peerSnapshot=null;}
function openPeerActions(res){const u=res.user;openModal(`${modalHead('Действия профиля')}<div class="action-menu"><button onclick="closeModal();toggleContactPeer('${u.id}',${res.isContact})">${uiIcon('people')} ${res.isContact?'Удалить контакт':'Добавить контакт'}</button><button onclick="closeModal();toggleBlockPeer('${u.id}')">${uiIcon('shield')} ${res.isBlocked?'Разблокировать':'Заблокировать'}</button><button onclick="closeModal();reportPeer('${u.id}')">${uiIcon('info')} Пожаловаться</button></div>`);}
async function callPeerProfile(uid){await startDm(uid);if(chats.find(c=>c.id===activeChatId)?.peer?.id===uid)startVoiceCallFromRoom();}
async function mutePeerProfile(uid){try{let c=chats.find(c=>c.type==='dm'&&c.peer?.id===uid);if(!c)c=(await api('POST','/api/chats/dm',{peerId:uid})).chat;await api('PATCH','/api/chats/'+c.id+'/prefs',{mute:!c.muted});await refreshAllData();openPeerProfile(uid);}catch(e){showToast(e.message);}}
function setPeerTab(tab,el){if(!peerSnapshot)return;const u=peerSnapshot.user,c=chats.find(c=>c.peer?.id===u.id),messages=c?.messages||[];if(el){document.querySelectorAll('.peer-tabs .p-stab').forEach(x=>x.classList.toggle('active',x===el));}
 const target=$('peer-tab-content');if(tab==='gifts'){target.innerHTML=u.giftsHidden?'<p class="history-empty muted">Подарки скрыты</p>':`<div class="g-grid">${groupedGifts(u.gifts,false)||'<p class="shop-empty muted">Подарков пока нет</p>'}</div>`;return;}
 const items=tab==='media'?messages.filter(m=>['photo','video'].includes(m.type)):tab==='files'?messages.filter(m=>m.type==='file'):messages.filter(m=>/https?:\/\//.test(m.text||''));
 if(tab==='media'&&items.length){
  target.innerHTML='<div class="media-grid">'+items.map(m=>m.type==='photo'?`<button class="media-thumb" data-chat="${esc(c.id)}"><img src="${esc(m.mediaUrl)}" loading="lazy" alt="Фото из переписки"></button>`:`<video controls playsinline preload="metadata" src="${esc(m.mediaUrl)}"></video>`).join('')+'</div>';return;
 }
 target.innerHTML=items.length?items.map(m=>`<div class="history-row">${uiIcon(tab==='media'?'camera':tab==='files'?'file':'link')} <span>${esc(m.fileName||m.text||'Медиа')}</span><button class="btn2" onclick="closePeerProfile();openChat('${c.id}');$('msg_${m.id}')?.scrollIntoView()">Открыть</button></div>`).join(''):'<p class="history-empty muted">Пока ничего нет</p>';
}
async function startDm(pid) { try { const r = await api('POST','/api/chats/dm',{peerId:pid}); closePeerProfile(); await refreshAllData(); openChat(r.chat.id); } catch(e){showToast(e.message);} }
async function openPeerGiftShop(pid) {
  try { const r = await api('POST','/api/chats/dm',{peerId:pid}); await refreshAllData(); openGiftShop('regular',r.chat.id); }
  catch(e) { showToast(e.message); }
}
async function toggleContactPeer(uid, isC) { if (isC) await api('DELETE',`/api/contacts/${uid}`); else await api('POST','/api/contacts',{query:uid}); await refreshAllData(); openPeerProfile(uid); }
async function toggleBlockPeer(uid) { const r = await api('POST',`/api/users/${uid}/block`); await refreshAllData(); showToast(r.blocked?'Заблокирован':'Разблокирован'); if(!$('peer-profile-screen').classList.contains('hidden')) openPeerProfile(uid); }
async function reportPeer(uid) { await api('POST',`/api/users/${uid}/report`,{reason:'Жалоба из профиля'}); showToast('Жалоба отправлена'); }

function openGlobalSearch() { $('global-search-screen').classList.remove('hidden'); $('gs-input').focus(); }
function closeGlobalSearch() { clearTimeout(searchTimer); searchVersion++; $('global-search-screen').classList.add('hidden'); }
function runGlobalSearch() {
  clearTimeout(searchTimer);
  const version = ++searchVersion;
  const q = $('gs-input').value.trim();
  if (!q) { $('gs-results').replaceChildren(); return; }
  searchTimer = setTimeout(() => performSearch(q, version).catch(e => {
    if (version === searchVersion) $('gs-results').textContent = e.message;
  }), 300);
}
async function performSearch(q, version) {
  const res = await api('GET', '/api/search?q=' + encodeURIComponent(q));
  if (version !== searchVersion) return;
  let h = '';
  if (res.users.length) h += `<div class="sec-hdr">Люди</div>` + res.users.map(u => `<div class="c-row" onclick="closeGlobalSearch();openPeerProfile('${u.id}')"><div class="ava sm" style="background:${u.color}">${esc(u.firstName[0])}</div><div class="c-mid"><div class="c-title">${esc(u.firstName)} ${esc(u.lastName)} ${verifiedBadge(u)} ${supporterBadge(u)} ${premiumBadge(u)} ${ratingBadge(u)}</div><div class="c-sub">${esc(u.username)}</div></div></div>`).join('');
  if (res.chats.length) h += `<div class="sec-hdr">Чаты и каналы</div>` + res.chats.map(c => `<div class="c-row" onclick="closeGlobalSearch();joinOrOpen('${c.id}',${c.isMember})"><div class="ava sm" style="background:#45c4cc">${esc(c.title[0])}</div><div class="c-mid"><div class="c-title">${esc(c.title)}</div><div class="c-sub">${c.type} • ${c.membersCount} участн.</div></div></div>`).join('');
  if (res.messages.length) h += `<div class="sec-hdr">Сообщения</div>` + res.messages.map(m => `<div class="c-row" onclick="closeGlobalSearch();openChat('${m.chatId}')"><div class="c-mid"><div class="c-title">${esc(m.chatTitle)}</div><div class="c-sub">${esc(m.text)}</div></div></div>`).join('');
  $('gs-results').innerHTML = h || `<div class="muted" style="text-align:center;padding:30px;">Ничего не найдено</div>`;
}
async function joinOrOpen(cid, isM) { if (!isM) await api('POST', `/api/chats/${cid}/join`, {}); await refreshAllData(); openChat(cid); }

// ==================== НАСТРОЙКИ, СВОЙ ПРОФИЛЬ И ПРИВАТНОСТЬ ====================
function renderSettings() {
  const u = currentUser, ava = u.avatar ? `<img src="${esc(u.avatar)}">` : esc((u.firstName[0]||'C').toUpperCase());
  $('set-hero').innerHTML = `<div style="position:relative;margin-bottom:10px;cursor:pointer;" onclick="$('quick-ava-file').click()"><div class="ava lg" style="background:${u.color}">${ava}</div><div class="cam-badge">${uiIcon('camera')}</div></div><div style="font-size:20px;font-weight:700;">${esc(u.firstName)} ${esc(u.lastName)} ${verifiedBadge(u)} ${supporterBadge(u)} ${premiumBadge(u)} ${ratingBadge(u)}</div><div class="muted" style="font-size:13px;margin-top:2px;">${esc(u.phone)}${u.username?' • '+esc(u.username):''}</div>`;
  $('set-stars').textContent = (u.stars || 0).toLocaleString('ru-RU');
  $('set-grm').textContent=formatBalance(u.kcoin)+' C-Coins';$('snow-sub').textContent=u.settings?.snow?'Включён':'Выключен';$('set-hero').style.cssText=bannerStyle(u.banner);
  $('prem-sub').textContent = u.premium ? 'Активен' : 'Особый статус и оформление';
  $('accounts-sub').textContent='Переключить или добавить аккаунт';
  $('owner-blk').classList.toggle('hidden', !u.isAdmin);
}

function renderProfile() {
  const u=currentUser,pinned=myGifts.filter(g=>g.pinned&&g.isNft).slice(0,6);
  $('profile-hero').innerHTML=`${profileAvatar(u,myGifts)}<div class="profile-display-name">${esc(u.firstName)} ${esc(u.lastName)} ${verifiedBadge(u)} ${supporterBadge(u)} ${premiumBadge(u)} ${ratingBadge(u)}</div><div class="profile-presence">в сети</div>`;
  $('own-profile-cover').style.cssText=bannerStyle(u.banner);
  $('profile-wallet').innerHTML=`<button class="profile-balance" onclick="openGrmModal()">${uiIcon('gem')} ${formatBalance(u.kcoin)} C-Coins</button><button class="profile-balance" onclick="openStarsModal()">${uiIcon('star')} ${formatBalance(u.stars)} звёзд</button>`;
  $('self-channel').innerHTML=channelCard(selfChannel);
  $('profile-info-card').innerHTML=profileDetails(u);
  $('tab-gifts-mini').innerHTML=pinned.slice(0,3).map(g=>giftImgHtml(g,14)).join('');
  renderGiftShelf();
  $('saved-stories-grid').innerHTML=savedStories.map(s=>`<div class="g-card" style="padding:8px;font-size:12px;">${esc(s.text||'История')}</div>`).join('')||'<p class="shop-empty muted">Сохранённых историй нет</p>';
}
function setProfileTab(t) { $('p-tab-posts').classList.toggle('hidden', t !== 'posts'); $('p-tab-gifts').classList.toggle('hidden', t !== 'gifts'); $('ps-posts').classList.toggle('active', t === 'posts'); $('ps-gifts').classList.toggle('active', t === 'gifts'); }
function copyTxt(t) { navigator.clipboard?.writeText(t); showToast('Скопировано: ' + t); }
function quickAvatarChange(inp) { uploadAvatarFile(inp, null, null, async url => { const r = await api('PATCH','/api/profile',{avatar:url}); currentUser = r.user; renderAll(); showToast('Фото обновлено'); }); }

function openEditProfile() {
  const u = currentUser; editAva = u.avatar;
  openModal(`<h3 style="margin-bottom:14px;">Изменить профиль</h3><div class="ava-up" onclick="$('ep-f').click()"><img id="ep-p" src="${esc(u.avatar||'')}" class="${u.avatar?'':'hidden'}"/><span id="ep-ph" class="ava-ph ${u.avatar?'hidden':''}">${uiIcon('camera')}<br>Фото</span></div><input id="ep-f" type="file" accept="image/*" class="hidden" onchange="uploadAvatarFile(this,'ep-p','ep-ph',v=>editAva=v)"/><div class="fg"><input id="ep-fn" class="tf" placeholder="Имя" value="${esc(u.firstName)}"/><input id="ep-ln" class="tf" placeholder="Фамилия" value="${esc(u.lastName)}"/><input id="ep-un" class="tf" placeholder="@username (от 5 символов)" maxlength="33" value="${esc(u.username)}"/><input id="ep-bio" class="tf" placeholder="О себе" value="${esc(u.bio)}"/><input id="ep-bd" class="tf" placeholder="День рождения" value="${esc(u.birthday)}"/><input id="ep-ad" class="tf" placeholder="Адрес" value="${esc(u.address)}"/></div><p class="muted">Обычный юзернейм — от 5 символов. Коллекционные ID доступны в <a class="market-store-link" href="https://cw-gram-market.fancylinden2.chatgpt.site" target="_blank" rel="noopener">CW Market</a>.</p><button class="btn1" onclick="saveProfile()">Сохранить</button>`);
}
async function saveProfile() {
  try {
    const r = await api('PATCH', '/api/profile', { firstName: $('ep-fn').value, lastName: $('ep-ln').value, username: $('ep-un').value, bio: $('ep-bio').value, birthday: $('ep-bd').value, address: $('ep-ad').value, avatar: editAva });
    currentUser = r.user; closeModal(); renderAll(); showToast('Сохранено');
  } catch (e) { showToast(e.message); }
}

async function toggleUserSetting(k) {
  const v = currentUser.settings?.[k] === false;
  const r = await api('PATCH', '/api/profile/settings', { [k]: v });
  currentUser.settings = r.settings; applySettings(); showToast('Настройка обновлена');
}

function openPrivacyModal() {
  const p = currentUser.privacy || {};
  const opt = (id, lbl, val) => `<div style="padding:8px 14px;border-bottom:1px solid var(--div);display:flex;justify-content:space-between;align-items:center;"><span style="font-size:14px;">${lbl}</span><select id="${id}" style="background:var(--card2);color:var(--text);border:none;padding:6px;border-radius:8px;"><option value="everybody" ${val==='everybody'?'selected':''}>Все</option><option value="contacts" ${val==='contacts'?'selected':''}>Контакты</option><option value="nobody" ${val==='nobody'?'selected':''}>Никто</option></select></div>`;
  openModal(`<h3 style="margin-bottom:12px;">Конфиденциальность</h3><div class="fg">${opt('pr-ph','Номер телефона',p.phone)}${opt('pr-ls','Время захода',p.lastSeen)}${opt('pr-bd','День рождения',p.birthday)}${opt('pr-ms','Кто пишет мне',p.messages)}${opt('pr-gr','Приглашения в группы',p.groups)}${opt('pr-gf','Мои подарки',p.gifts)}</div><button class="btn1" style="margin-bottom:10px;" onclick="savePrivacy()">Сохранить приватность</button><button class="btn2" onclick="openSecurityModal()">Смена номера и паролей</button>`);
}
async function savePrivacy() {
  const r = await api('PATCH', '/api/profile/privacy', { phone: $('pr-ph').value, lastSeen: $('pr-ls').value, birthday: $('pr-bd').value, messages: $('pr-ms').value, groups: $('pr-gr').value, gifts: $('pr-gf').value });
  currentUser.privacy = r.privacy; closeModal(); showToast('Приватность сохранена');
}
function openSecurityModal() {
  openModal(`<h3 style="margin-bottom:12px;">Безопасность</h3><div class="fg"><input id="sec-cur" class="tf" type="password" placeholder="Текущий пароль *"/><label class="number-field"><span>+888</span><input id="sec-ph" class="tf" type="tel" inputmode="numeric" maxlength="6" placeholder="12-345 (необязательно)" oninput="formatNumberSuffix(this)"/></label><input id="sec-np" class="tf" type="password" placeholder="Новый пароль"/><input id="sec-nc" class="tf" type="password" placeholder="Новый облачный пароль"/></div><button class="btn1" onclick="saveSecurity()">Обновить</button>`);
}
async function saveSecurity() {
  try {
    const r = await api('PATCH', '/api/profile/security', { currentPassword: $('sec-cur').value, newPhone: cwNumberValue('sec-ph',true), newPassword: $('sec-np').value || undefined, newCloudPassword: $('sec-nc').value || undefined });
    currentUser = r.user; closeModal(); renderAll(); showToast('Данные обновлены');
  } catch (e) { showToast(e.message); }
}

let sessionList=[];
async function openSessionsModal(){try{const r=await api('GET','/api/auth/sessions');sessionList=r.sessions;openModal(`${modalHead('Устройства')}<h4 class="sheet-section-title">Текущий сеанс</h4>${r.sessions.filter(s=>s.current).map(sessionRow).join('')}<h4 class="sheet-section-title">Другие сеансы</h4>${r.sessions.filter(s=>!s.current).map(sessionRow).join('')||'<p class="history-empty muted">Других устройств нет</p>'}`,'screen');}catch(e){showToast(e.message);}}
function sessionRow(s){return `<button class="session-row" onclick="openSessionDetail('${s.id}')"><span class="history-icon">${uiIcon('device')}</span><span class="history-copy"><b>${s.current?'Это устройство':esc(s.device)}</b><small>${s.current?'Активен сейчас':esc(fmtDay(s.lastActive))+' · '+fmtTime(s.lastActive)}</small></span>${uiIcon('arrow')}</button>`;}
function openSessionDetail(id){const s=sessionList.find(x=>x.id===id);if(!s)return;openModal(`${modalHead('Сеанс','openSessionsModal()')}<div class="verification-dialog"><div class="device-art">${uiIcon('device')}</div><h3>${s.current?'Текущее устройство':'Устройство'}</h3></div><div class="card-blk"><div class="info-item"><div class="info-v">${esc(s.device)}</div><div class="info-l">Клиент</div></div><div class="info-item"><div class="info-v">${esc(fmtDay(s.createdAt))} · ${fmtTime(s.createdAt)}</div><div class="info-l">Начало сеанса</div></div><div class="info-item"><div class="info-v">${esc(fmtDay(s.lastActive))} · ${fmtTime(s.lastActive)}</div><div class="info-l">Последняя активность</div></div></div>${s.current?'':`<button class="btn2 danger" onclick="confirmRevokeSession('${id}')">Завершить сеанс</button>`}`,'screen');}
function confirmRevokeSession(id){openModal(`<h3>Завершить сеанс?</h3><p class="muted shop-confirm">На другом устройстве потребуется снова войти в аккаунт.</p><button class="btn1" onclick="revokeSession('${id}')">Завершить</button><button class="btn2 shop-back" onclick="openSessionDetail('${id}')">Отмена</button>`);}
async function revokeSession(id) {
  try { await api('DELETE', '/api/auth/sessions/' + encodeURIComponent(id)); await openSessionsModal(); showToast('Сессия завершена'); }
  catch(e) { showToast(e.message); }
}
function openSettingsMoreMenu() { openModal(`<button class="btn2" onclick="openAccountSwitcher()">${uiIcon('people')} Аккаунты</button><button class="btn2" style="color:var(--red);" onclick="closeModal();logout()">Выйти из аккаунта</button>`); }
function openQrModal() { openModal(`<div style="text-align:center;padding:16px 0;"><div class="cw-logo" style="margin:0 auto 12px;">C</div><h3>${esc(currentUser.firstName)} ${esc(currentUser.lastName)}</h3><p class="muted" style="margin:6px 0 14px;">${esc(currentUser.username || currentUser.phone)}</p><button class="btn2" onclick="copyTxt('${esc(currentUser.username||currentUser.id)}')">Копировать ссылку</button></div>`); }
function openAboutModal() { openModal(`<div style="text-align:center;padding:14px 0;"><div class="cw-logo">C</div><h3>CW-Gram v1.0</h3><p class="muted" style="margin-top:8px;font-size:13.5px;">Мессенджер в реальном времени с поддержкой чатов, каналов, историй, подарков и серверной авторизацией.</p></div>`); }

// ==================== ЗВЁЗДЫ, TON, PREMIUM, МАГАЗИН, МАРКЕТ ====================
const formatBalance = n => Number(n||0).toLocaleString('ru-RU',{maximumFractionDigits:6});
const purchaseLink = (label) => `<a class="btn1 purchase-link" href="${SUPPORT_URL}" target="_blank" rel="noopener noreferrer">${uiIcon('chat')} ${label}</a>`;
function openStarsModal(filter = 'all') {
  const history = (currentUser.starHistory || []).filter(h => filter==='all' || (filter==='in' ? (h.delta ?? (String(h.amount).startsWith('+')?1:-1))>0 : (h.delta ?? (String(h.amount).startsWith('+')?1:-1))<0));
  const hist = history.map(h => {
    const incoming = h.delta>0 || String(h.amount).startsWith('+');
    return `<div class="history-row"><div class="history-icon ${incoming?'incoming':''}">${uiIcon(incoming?'wallet':'gift')}</div><div class="history-copy"><b>${esc(h.title)}</b><small>${h.at?esc(fmtDay(h.at))+' · '+fmtTime(h.at):''}</small></div><strong class="${incoming?'positive':''}">${esc(h.amount)}</strong></div>`;
  }).join('');
  openModal(`${modalHead('Мои звёзды')}<div class="wallet-hero"><div class="wallet-art"><img src="/art/star.png" alt=""></div><p>Доступный баланс</p><div class="wallet-value">${formatBalance(currentUser.stars)} ${uiIcon('star')}</div><button class="btn1" onclick="openStarsBuy()">${uiIcon('plus')} Купить звёзды</button></div><div class="wallet-actions"><button class="btn2" onclick="openGiftShop()">${uiIcon('gift')} Подарки</button><button class="btn2" onclick="showRating(document.querySelector('#brand-rating .rating-badge'))">${uiIcon('chart')} Рейтинг</button></div><h4 class="sheet-section-title">История операций</h4><div class="seg">${[['all','Все'],['in','Пополнения'],['out','Расходы']].map(([key,title])=>`<button class="seg-b ${filter===key?'active':''}" onclick="openStarsModal('${key}')">${title}</button>`).join('')}</div><div class="history-list">${hist||'<p class="history-empty muted">Операций пока нет</p>'}</div>`,'screen');
}
function openStarsBuy(amount = 500) {
  openModal(`${modalHead('Купить звёзды','openStarsModal()')}<div class="purchase-intro"><div class="wallet-art"><img src="/art/star.png" alt=""></div><h3>Пополнить баланс CW-Gram</h3><p class="muted">Выберите количество звёзд.</p></div><div class="purchase-options">${[50,100,250,500,1000,2500,5000].map(n=>`<button class="purchase-option ${n===amount?'chosen':''}" onclick="openStarsBuy(${n})">${uiIcon('star')} <b>${formatBalance(n)}</b><span>${n===amount?uiIcon('check'):''}</span></button>`).join('')}</div><div class="support-note"><b>Заказ: ${formatBalance(amount)} звёзд</b><p>Для покупки напишите в оригинальном Telegram: @cowinbog. Пополнение производится вручную.</p></div>${purchaseLink('Написать @cowinbog')}`,'screen');
}
function openPremiumModal() {
  openModal(`${modalHead('Coin Aura')}<div class="aura-hero"><div class="aura-art"><img src="/art/butterfly.png" alt=""></div><h2>Coin Aura</h2><p>Особенный стиль вашего профиля</p><span class="aura-status">${currentUser.premium?uiIcon('check')+' Активен':'Не активен'}</span></div><div class="premium-feature"><span>${uiIcon('aura')}</span><div><b>Значок Aura</b><p>Выделяется рядом с именем в профилях, контактах и чатах.</p></div></div><div class="premium-feature"><span>${uiIcon('camera')}</span><div><b>Оформление Aura</b><p>Особая цветовая подсветка профиля.</p></div></div><div class="premium-feature"><span>${uiIcon('people')}</span><div><b>До 4 аккаунтов</b><p>Один дополнительный аккаунт на устройстве.</p></div></div><div class="support-note"><b>${currentUser.premium?'Управление подпиской':'Подключить Coin Aura'}</b><p>Для покупки или продления напишите в оригинальном Telegram: @cowinbog.</p></div>${purchaseLink('Написать @cowinbog')}`,'screen');
}

async function openIdMarket(kind='number'){
 try{
  const result=await api('GET','/api/market/inventory');
  const list=result.items.filter(p=>p.status==='available'&&p.type===kind);
  openModal(`${modalHead('CW Market')}<div class="seg"><button class="seg-b ${kind==='number'?'active':''}" onclick="openIdMarket('number')">Номера</button><button class="seg-b ${kind==='username'?'active':''}" onclick="openIdMarket('username')">Юзернеймы</button></div><div class="market-sale-list">${list.map(p=>`<div class="market-sale-row"><span class="market-id-symbol">${uiIcon('gem')}</span><span><b>${esc(marketIdLabel(p))}</b><small>${esc(p.desc)}</small></span><a class="btn2" href="https://t.me/cowinbog?text=${encodeURIComponent('Привет! Хочу купить '+marketIdLabel(p)+' за '+p.price+' ₽ в CW Market.')}" target="_blank" rel="noopener noreferrer">${p.price} ₽</a></div>`).join('')||'<p class="muted">Свободных товаров пока нет.</p>'}</div><p class="muted account-note">Оплата и выдача через @cowinbog. Проданные ID не отображаются.</p>`,'screen');
 }catch(e){showToast(e.message);}
}

function openGiftShop(tab = 'regular', chatId = null) {
  if(chatId&&chats.find(c=>c.id===chatId)?.type!=='dm')return showToast('Подарки отправляются в личные чаты');
  const cp = chatId ? JSON.stringify(chatId) : 'null';
  const items = tab === 'regular' ? catalog.regular : tab === 'nft' ? catalog.nft : catalog.market;
  openModal(`
    <div class="shop-head"><div><h3>${chatId?'Отправить подарок':'Коллекция подарков'}</h3><p class="muted">${items.length} ${tab==='nft'?'коллекционных серий':tab==='market'?'лотов':'подарков'} · CW-Gram</p></div><span class="shop-balance">★ ${(currentUser.stars||0).toLocaleString('ru-RU')}</span></div>
    <div class="seg"><button class="seg-b ${tab==='regular'?'active':''}" onclick='openGiftShop("regular",${cp})'>Обычные</button><button class="seg-b ${tab==='nft'?'active':''}" onclick='openGiftShop("nft",${cp})'>Коллекция</button><button class="seg-b ${tab==='market'?'active':''}" onclick='openGiftShop("market",${cp})'>Маркет</button></div>
    <input class="tf shop-search" placeholder="Поиск подарков" aria-label="Поиск подарков" oninput="filterGiftShop(this.value)">
    <div class="g-grid shop-grid">${items.map(g=>`<button class="g-card shop-card" data-gift-name="${esc(g.name)}" data-gift-id="${esc(tab==='market'?g.uid:tab==='nft'?g.slug:g.id)}" onclick='confirmShopGift("${tab}",this.dataset.giftId,${cp})' style="${giftSurface(g)}"><div class="gift-glimmer"></div>${tab==='market'?'<span class="g-ribbon sale">Маркет</span>':''}${giftImgHtml({...g,isNft:tab==='nft'||g.isNft},92)}<span class="shop-name">${esc(g.name)} ${g.num?'#'+g.num:''}</span><span class="g-price-pill">${tab==='market'?lotPrice(g):'★ '+g.stars}</span>${tab==='nft'?'<small class="edition-left">'+(g.remaining??g.limit??'')+' в наличии</small>':''}</button>`).join('') || '<p class="shop-empty muted">Подарков пока нет</p>'}</div><p id="shop-no-match" class="shop-empty muted hidden">Ничего не найдено</p>`);
}
function filterGiftShop(query) {
  let matches = 0;
  document.querySelectorAll('.shop-card').forEach(el => { const match=el.dataset.giftName.toLowerCase().includes(query.trim().toLowerCase()); el.classList.toggle('hidden',!match); if(match) matches++; });
  $('shop-no-match').classList.toggle('hidden', matches > 0 || !query.trim());
}
function confirmShopGift(tab,id,chatId) {
  const g = (tab==='regular'?catalog.regular:tab==='nft'?catalog.nft:catalog.market).find(g => (tab==='market'?g.uid:tab==='nft'?g.slug:g.id)===id);
  if (!g) { showToast('Подарок больше недоступен'); return openGiftShop(tab,chatId); }
  const price = tab==='market'?g.salePrice:g.stars, cp = chatId ? JSON.stringify(chatId) : 'null';
  const currency=tab==='market'&&g.saleCurrency==='kcoin'?'kcoin':'stars',balance=currentUser[currency]||0,unit=currency==='kcoin'?' C-Coins':' ★';
  const command = tab==='market' ? `buyMarketLot("${g.uid}",${price},"${currency}")` : `buyShopGift("${tab}","${g.slug||g.id}",${cp})`;
  openModal(`<div class="gift-preview" style="background:linear-gradient(155deg,${g.bg[0]},${g.bg[1]})">${giftImgHtml({...g,isNft:tab==='nft'||g.isNft},130)}<h3>${esc(g.name)}</h3></div>${giftPreview({...g,isNft:tab==='nft'||g.isNft}).remote?'<p class="muted preview-note">Превью серии Fragment. Покупается внутренний подарок CW-Gram.</p>':''}<p class="muted shop-confirm">Цена: ${price.toLocaleString('ru-RU')}${unit} · Баланс: ${formatBalance(balance)}${unit}</p>${chatId&&tab!=='market'?'<textarea id="gift-note" class="tf note-field" maxlength="500" placeholder="Добавьте сообщение к подарку"></textarea>':''}<button class="btn1" ${balance<price?'disabled':''} onclick='${command};this.disabled=true'>${balance<price?'Недостаточно средств':(chatId&&tab!=='market'?'Отправить':'Купить')} · ${price}${unit}</button><button class="btn2 shop-back" onclick='openGiftShop("${tab}",${cp})'>Назад к подаркам</button>`);
}
async function buyShopGift(kind, idOrSlug, targetChatId) {
  try { await api('POST', '/api/gifts/buy', { kind, idOrSlug, targetChatId,note:$('gift-note')?.value||'' }); closeModal(); await refreshAllData(); if(targetChatId){closePeerProfile();switchTab('chats');openChat(targetChatId);} showToast(targetChatId ? 'Подарок отправлен' : 'Подарок куплен'); } catch (e) { showToast(e.message); openGiftShop(kind,targetChatId); }
}
async function buyMarketLot(uid, expectedPrice,expectedCurrency) {
  try { await api('POST', `/api/gifts/${uid}/buy-market`, {expectedPrice,expectedCurrency}); closeModal(); await refreshAllData(); showToast('Лот куплен!'); } catch (e) { showToast(e.message); await refreshAllData().catch(()=>{}); openGiftShop('market'); }
}

function viewMyGift(uid) {
  const g = myGifts.find(x => x.uid === uid); if (!g) return;
  const tpl = !g.isNft && !g.forSale && catalog.regular.find(x=>x.id===g.regularId);
  openModal(`
    <div class="release-gift-art" style="${giftSurface(g)}">${giftImgHtml(g,240)}</div>
    <h3 class="release-gift-title">${esc(g.name)} ${g.isNft?'#'+g.num:''}</h3>
    ${g.isNft?`<p class="muted release-gift-meta">${esc(g.model)} · ${esc(g.pattern)} · ${esc(g.rarity)}</p>`:''}
    ${giftPreview(g).remote?'<p class="muted preview-note">Иллюстрация серии · предмет CW-Gram</p>':''}
    ${g.isNft?`<button class="btn1" style="margin-bottom:8px;" onclick="pinMyGift('${uid}')">${g.pinned?'Открепить от профиля':'Закрепить вокруг аватарки'}</button>`:''}
    <button class="btn2" style="margin-bottom:8px;" onclick="saleMyGiftPrompt('${uid}',${g.forSale})">${g.forSale?'Снять с продажи':'Выставить на маркет'}</button>
    <button class="btn2" onclick="sendMyGiftPrompt('${uid}')">${uiIcon('gift')} Подарить в чат</button>${tpl?`<button class="btn2 shop-back" onclick="confirmGiftConvert('${uid}',${Math.floor(tpl.stars*.8)})">${uiIcon('star')} Обменять на ${Math.floor(tpl.stars*.8)} звёзд</button>`: ''}`);
}
function confirmGiftConvert(uid,amount) { const gift=myGifts.find(g=>g.uid===uid);const ratingText=gift?.receivedAsGift?'рейтинг не изменится':'рейтинг уменьшится на '+amount+' баллов';openModal(`<h3>Обменять подарок?</h3><p class="muted shop-confirm">Вы получите ${amount} звёзд, ${ratingText}. Подарок исчезнет из коллекции.</p><button class="btn1" onclick="this.disabled=true;convertGift('${uid}')">Обменять</button><button class="btn2 shop-back" onclick="viewMyGift('${uid}')">Отмена</button>`); }
async function convertGift(uid) { try { const r=await api('POST','/api/gifts/'+uid+'/convert'); closeModal(); await refreshAllData(); showToast('Получено '+r.amount+' звёзд'); } catch(e) { showToast(e.message); viewMyGift(uid); } }
async function pinMyGift(uid) { await api('POST', `/api/gifts/${uid}/pin`); closeModal(); await refreshAllData(); showToast('Обновлено'); }
function saleMyGiftPrompt(uid, onSale) {
  if (onSale) return api('POST', `/api/gifts/${uid}/sale`, {}).then(() => { closeModal(); refreshAllData(); showToast('Снято с продажи'); });
  openModal(`<h3 style="margin-bottom:10px;">Цена продажи</h3><div class="fg"><select id="sl-currency" class="tf"><option value="kcoin">C-Coins</option><option value="stars">Звёзды</option></select><input id="sl-p" class="tf" type="number" min="0.000001" step="any" value="5"/></div><button class="btn1" onclick="doSale('${uid}')">Выставить</button>`);
}
async function doSale(uid) { await api('POST', `/api/gifts/${uid}/sale`, { price: $('sl-p').value,currency:$('sl-currency').value }); closeModal(); await refreshAllData(); showToast('Выставлено на маркет'); }
function sendMyGiftPrompt(uid) { openModal(`<h3 style="margin-bottom:10px;">Выберите чат</h3><textarea id="gift-note" class="tf note-field" maxlength="500" placeholder="Сообщение к подарку"></textarea>` + chats.filter(c=>c.type==='dm').map(c => `<div class="c-row" onclick="doSendGift('${uid}','${c.id}')"><span>${esc(c.title)}</span></div>`).join('')); }
async function doSendGift(uid, chatId) { await api('POST', `/api/gifts/${uid}/send`, { chatId,note:$('gift-note')?.value||'' }); closeModal(); await refreshAllData(); openChat(chatId); showToast('Отправлено'); }

// ==================== ЗВОНКИ ====================
let rtc=null,callStream=null,callId=null,callVideo=false,incomingOffer=null,iceQueue=[],callTimeout=null;
function sendSignal(signal,extra={}){if(ws?.readyState===1&&callPeerId&&callId)ws.send(JSON.stringify({event:'call:signal',payload:{toId:callPeerId,callId,signal,video:callVideo,...extra}}));}
function callScreen(name){$('call-name').textContent=name;$('call-ava').textContent=name[0]||'C';$('call-overlay').classList.remove('hidden');$('call-answer').classList.toggle('hidden',!incomingOffer);$('call-camera').classList.toggle('hidden',!callVideo);$('call-status').textContent=incomingOffer?'Входящий '+(callVideo?'видеозвонок':'звонок'):'Вызов…';clearTimeout(callTimeout);callTimeout=setTimeout(()=>{showToast('Нет ответа или соединения');endCall();},45000);}
function startVoiceCallFromRoom(){const c=chats.find(x=>x.id===activeChatId);if(!c?.peer)return showToast('Позвонить можно в личном чате');openModal(`${modalHead('Звонок')}<button class="btn1" onclick="closeModal();startRtcCall(false)">${uiIcon('phone')} Голосовой звонок</button><button class="btn2 shop-back" onclick="closeModal();startRtcCall(true)">${uiIcon('camera')} Видеозвонок</button>`);}
async function setupRtc(){
 const id=callId;
 if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection)throw Error('Устройство не поддерживает звонки');
 const {iceServers}=await api('GET','/api/calls/config');
 const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:callVideo?{facingMode:'user',width:{ideal:640},height:{ideal:480}}:false});
 if(id!==callId){stream.getTracks().forEach(t=>t.stop());throw Error('Вызов завершён');}
 callStream=stream;rtc=new RTCPeerConnection({iceServers});
 rtc.onicecandidate=e=>{if(e.candidate)sendSignal('ice',{candidate:e.candidate.toJSON()});};
 rtc.ontrack=e=>{const el=$('remote-video');el.srcObject=e.streams[0]||new MediaStream([e.track]);el.classList.toggle('hidden',!callVideo);el.play().catch(()=>{});};
 rtc.onconnectionstatechange=()=>{if(!rtc)return;if(rtc.connectionState==='connected'){clearTimeout(callTimeout);startCallCounter();}else if(rtc.connectionState==='failed'){showToast('Не удалось соединиться. Может требоваться TURN-сервер.');endCall();}};
 stream.getTracks().forEach(t=>rtc.addTrack(t,stream));$('local-video').srcObject=stream;$('local-video').classList.toggle('hidden',!callVideo);
}
async function startRtcCall(video){
 const c=chats.find(x=>x.id===activeChatId);if(!c?.peer||callId)return;if(ws?.readyState!==1)return showToast('Нет соединения с сервером');
 callId=crypto.randomUUID();callPeerId=c.peer.id;callVideo=video;callScreen(c.title);
 try{await setupRtc();const offer=await rtc.createOffer();await rtc.setLocalDescription(offer);sendSignal('offer',{description:rtc.localDescription.toJSON()});}catch(e){showToast(e.message);endCall();}
}
async function flushIce(){if(rtc?.remoteDescription){for(const c of iceQueue.splice(0))await rtc.addIceCandidate(c).catch(()=>{});}}
async function onWsCall(p){
 if(p.signal==='offer'){
 if(callId){if(ws?.readyState===1)ws.send(JSON.stringify({event:'call:signal',payload:{toId:p.fromId,callId:p.callId,signal:'busy'}}));return;}
 callId=p.callId;callPeerId=p.fromId;callVideo=p.video;incomingOffer=p.description;callScreen(p.fromName||'Входящий вызов');return;}
 if(p.callId!==callId||p.fromId!==callPeerId)return;
 if(p.signal==='end'||p.signal==='busy'){if(p.signal==='busy')showToast('Пользователь занят');endCall(true);return;}
 if(p.signal==='ice'&&p.candidate){iceQueue.push(p.candidate);await flushIce();}
 if(p.signal==='answer'&&rtc){await rtc.setRemoteDescription(p.description);await flushIce();}
}
async function acceptCall(){if(!incomingOffer)return;const offer=incomingOffer;incomingOffer=null;$('call-answer').classList.add('hidden');$('call-status').textContent='Соединение…';try{await setupRtc();await rtc.setRemoteDescription(offer);await flushIce();await rtc.setLocalDescription(await rtc.createAnswer());sendSignal('answer',{description:rtc.localDescription.toJSON()});}catch(e){showToast(e.message);endCall();}}
function startCallCounter(){let s=0;clearInterval(callTimer);$('call-status').textContent='Разговор • 00:00';callTimer=setInterval(()=>{$('call-status').textContent='Разговор • '+String(Math.floor(++s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');},1000);}
function toggleMuteCall(){if(!callStream)return;callMuted=!callMuted;callStream.getAudioTracks().forEach(t=>t.enabled=!callMuted);$('call-mic').classList.toggle('disabled-track',callMuted);}
function toggleCallCamera(){const t=callStream?.getVideoTracks()[0];if(t){t.enabled=!t.enabled;$('call-camera').classList.toggle('disabled-track',!t.enabled);}}
function endCall(remote=false){
 clearInterval(callTimer);clearTimeout(callTimeout);
 if(!remote&&callId){sendSignal('end');api('POST','/api/calls',{toId:callPeerId,peerName:$('call-name').textContent,type:callVideo?'video':'voice',duration:$('call-status').textContent}).catch(()=>{});}
 const old=rtc;rtc=null;old?.close();callStream?.getTracks().forEach(t=>t.stop());callStream=null;callId=null;callPeerId=null;callMuted=false;callVideo=false;incomingOffer=null;iceQueue=[];
 for(const id of ['local-video','remote-video']){const el=$(id);if(el){el.srcObject=null;el.classList.add('hidden');}}$('call-overlay')?.classList.add('hidden');$('call-mic')?.classList.remove('disabled-track');
}
async function openCallsHistoryModal() {
  const r = await api('GET', '/api/calls');
  openModal(`<h3 style="margin-bottom:12px;">История звонков</h3>` + (r.calls.length ? r.calls.map(c => `<div class="set-row"><div class="set-txt"><div class="set-t">${esc(c.peerName)}</div><div class="set-s">${esc(c.duration)} • ${fmtTime(c.createdAt)}</div></div></div>`).join('') : '<p class="muted">Звонков пока нет</p>'));
}

// ==================== АДМИН-ПАНЕЛЬ (СЕРВЕРНАЯ ПРОВЕРКА) ====================
let adminUsers = [];
async function openAdminPanel(selectedId) {
  try {
    const data = await api('GET', '/api/admin/overview');
    adminUsers=data.users;
    const nO = catalog.nft.map(g => `<option value="${g.slug}">${esc(g.name)}</option>`).join('');
    const rO = catalog.regular.map(g => `<option value="${g.id}">${esc(g.name)}</option>`).join('');
    openModal(`${modalHead('Управление CW-Gram')}
      <div class="admin-stats">${[['people','Пользователи',data.users.length],['chat','Чаты',data.totalChats],['gift','Подарки',data.totalGifts]].map(([icon,label,n])=>`<div>${uiIcon(icon)}<b>${formatBalance(n)}</b><small>${label}</small></div>`).join('')}</div>
      <section class="admin-card"><h4>Пользователь</h4><input class="tf" id="admin-search" placeholder="Поиск по имени, номеру или @username" oninput="filterAdminUsers(this.value)"><select id="au" class="tf" onchange="syncAdminRating()"></select><div id="adm-user-info"></div></section>
      <section class="admin-card"><h4>${uiIcon('gem')} CW Market</h4><p class="muted">Выберите покупателя выше. После оплаты выдайте ID — он исчезнет из каталога. Номер заменяет номер входа, юзернейм добавляется к обычному.</p><label for="adm-market">Свободные предложения</label><select class="tf" id="adm-market">${(data.market||[]).filter(p=>p.status==='available').map(p=>`<option value="${esc(p.id)}">${esc(marketIdLabel(p))} · ${p.price} ₽</option>`).join('')||'<option value="">Нет свободных ID</option>'}</select><label for="adm-market-custom">Или собственный ID (необязательно)</label><input id="adm-market-custom" class="tf" placeholder="@имя или +888 12-345"><label for="adm-market-price">Цена собственного ID (1–20 ₽)</label><input id="adm-market-price" class="tf" type="number" value="15" min="1" max="20"><label class="market-paid"><input id="adm-market-paid" type="checkbox"> Оплата получена</label><button class="btn1" onclick="admMarketGrant()">Подтвердить оплату и выдать</button><a class="market-store-link" href="https://cw-gram-market.fancylinden2.chatgpt.site" target="_blank" rel="noopener">Открыть витрину</a></section>
      <section class="admin-card"><h4>${uiIcon('wallet')} Балансы</h4><label for="as">Количество</label><input id="as" class="tf" type="number" value="500" min="1" placeholder="Количество звёзд / C-Coins"><div class="admin-buttons"><button class="btn1" onclick="admGrant('stars')">Выдать звёзды</button><button class="btn2" onclick="admGrant('starsRefund')">Вернуть звёзды</button><button class="btn2" onclick="admGrant('kcoin')">Выдать C-Coins</button></div></section>
      <section class="admin-card"><h4>${uiIcon('shield')} Статус аккаунта</h4><div class="admin-buttons"><button id="adm-verified" class="btn2" onclick="admGrant('verified')"></button><button id="adm-premium" class="btn2" onclick="admGrant('premium')"></button><button id="adm-ban" class="btn2 danger" onclick="moderate('ban')">Блокировка</button><button id="adm-freeze" class="btn2" onclick="moderate('freeze')">Заморозить</button><button id="adm-scam" class="btn2 danger" onclick="moderate('scam')">SCAM</button><button class="btn2" onclick="moderate('founder')">Coin Founder</button><button class="btn2 danger" onclick="moderate('deleteAccount')">Удалить аккаунт</button></div></section>
      <section class="admin-card admin-rating"><h4>${uiIcon('chart')} Рейтинг профиля</h4><p id="adm-rating-current" class="muted"></p><label for="adm-rating-level">Уровень (от −${data.maxLevel} до ${data.maxLevel})</label><input id="adm-rating-level" class="tf" type="number" min="-${data.maxLevel}" max="${data.maxLevel}" step="1" inputmode="numeric"><button class="btn1" onclick="admSetRating('ratingLevel')">Выдать уровень</button><label for="adm-rating-points">Точные баллы</label><input id="adm-rating-points" class="tf" type="number" min="-${data.maxPoints}" max="${data.maxPoints}" step="1" inputmode="numeric"><button class="btn2" onclick="admSetRating('rating')">Установить баллы</button></section>
      <section class="admin-card"><h4>${uiIcon('gift')} Выдача подарков</h4><label for="an">Коллекционный</label><select id="an" class="tf">${nO}</select><input id="anum" class="tf" type="number" min="1" placeholder="Номер (пусто — автоматически)"><button class="btn1" onclick="admGift('nft')">Выдать коллекционный</button><label for="ar">Обычный</label><select id="ar" class="tf">${rO}</select><button class="btn2" onclick="admGift('regular')">Выдать подарок</button></section>
      <section class="admin-card"><h4>${uiIcon('send')} Рассылка</h4><textarea id="acast" class="tf" placeholder="Сообщение во все чаты"></textarea><button class="btn2" onclick="admBroadcast()">Отправить рассылку</button></section>
      <section class="admin-card"><h4>Жалобы</h4>${(data.reports||[]).map(r=>`<div class="audit-row"><span>${esc(r.reason)} · ${esc(r.targetId)}</span><button class="btn2" data-target="${esc(r.targetId)}" onclick="openAdminPanel(this.dataset.target)">Открыть</button></div>`).join('')||'<p class="muted">Жалоб нет</p>'}</section><section class="admin-card"><h4>Последние действия</h4>${data.audit.slice(0,12).map(a=>`<div class="audit-row"><span>${esc(a.details)}</span><small>${esc(fmtDay(a.createdAt))} · ${fmtTime(a.createdAt)}</small></div>`).join('')||'<p class="muted">Нет действий</p>'}</section>`,'admin');
    filterAdminUsers('', selectedId);
  } catch (e) { showToast(e.message); }
}
function filterAdminUsers(q,selectedId) {
  const select=$('au'), previous=selectedId||select.value;
  select.innerHTML=adminUsers.filter(u=>[u.firstName,u.lastName,u.phone,u.username].join(' ').toLowerCase().includes(q.trim().toLowerCase())).map(u=>`<option value="${esc(u.id)}">${esc(u.firstName)} ${esc(u.lastName)} · ${esc(u.phone)}</option>`).join('');
  if(Array.from(select.options).some(o=>o.value===previous)) select.value=previous;
  syncAdminRating();
}
function syncAdminRating() {
  const u=adminUsers.find(x=>x.id===$('au').value);
  $('adm-rating-points').value = u?.rating?.points ?? 0;
  $('adm-rating-level').value = u?.rating?.level ?? 0;
  $('adm-rating-current').textContent = 'Текущий уровень: ' + (u?.rating?.level ?? 0);
  $('adm-user-info').innerHTML=u?`<div class="admin-user-summary">${verifiedBadge(u,false)} ${premiumBadge(u)} ${ratingBadge(u,false)} <strong>${formatBalance(u.stars)} звёзд · ${formatBalance(u.kcoin)} C-Coins</strong></div>`:'<p class="muted">Пользователь не найден</p>';
  $('adm-verified').innerHTML=uiIcon('verified')+' '+(u?.verified?'Снять галочку':'Подтвердить');
  $('adm-premium').innerHTML=uiIcon('aura')+' '+(u?.premium?'Снять Aura':'Выдать Aura');
  $('adm-ban').textContent=u?.banned?'Разблокировать':'Заблокировать';$('adm-freeze').textContent=u?.frozen?'Разморозить':'Заморозить';$('adm-scam').textContent=u?.scam?'Снять SCAM':'Метка SCAM';
}
function marketIdLabel(p){return p.type==='number'?'+888 '+p.value.slice(0,2)+'-'+p.value.slice(2):'@'+p.value;}
async function admMarketGrant(){
 const target=$('au').value,custom=$('adm-market-custom').value.trim().toLowerCase(),paid=$('adm-market-paid').checked;
 let productId=$('adm-market').value,customPrice;
 if(custom){
   const number=/^\+888(?: (\d{2})-(\d{3})|(\d{5}))$/.exec(custom);
   if(number)productId='number:'+(number[3]||number[1]+number[2]);
   else if(/^@?[a-z0-9_]{3,32}$/.test(custom))productId='username:'+custom.replace(/^@/,'');
   else return showToast('Введите корректный ID');
   customPrice=Number($('adm-market-price').value);if(!Number.isInteger(customPrice)||customPrice<1||customPrice>20)return showToast('Цена должна быть от 1 до 20 ₽');
 }
 if(!target||!productId||!paid)return showToast('Выберите покупателя, ID и подтвердите оплату');
 const user=adminUsers.find(u=>u.id===target);
 if(!confirm('Выдать '+(custom||$('adm-market').selectedOptions[0].textContent)+' пользователю '+user.firstName+' '+user.lastName+'?'))return;
 try{await api('POST','/api/admin/market/grant',{targetUserId:target,productId,paid:true,customPrice});await refreshAllData();await openAdminPanel(target);showToast('ID выдан, товар снят с продажи');}catch(e){showToast(e.message);}
}
async function admSetRating(action = 'rating') {
  const input = $(action==='ratingLevel'?'adm-rating-level':'adm-rating-points'), target = $('au').value;
  if (!target || !input.value.trim() || !input.checkValidity()) return showToast('Выберите пользователя и введите корректное целое число');
  try {
    await api('POST','/api/admin/grant',{targetUserId:target,action,amount:input.value});
    await refreshAllData(); await openAdminPanel(target); showToast('Рейтинг обновлён');
  } catch(e) { showToast(e.message); }
}
async function admGrant(action) { const target=$('au').value; if(!target)return showToast('Выберите пользователя'); try { await api('POST','/api/admin/grant',{targetUserId:target,action,amount:$('as').value}); await refreshAllData(); await openAdminPanel(target); showToast('Выполнено'); } catch(e){showToast(e.message);} }
async function admGift(kind) { const target=$('au').value; if(!target)return showToast('Выберите пользователя'); try { await api('POST','/api/admin/grant',{targetUserId:target,action:'gift',giftKind:kind,giftKey:kind==='nft'?$('an').value:$('ar').value,giftNum:$('anum').value}); await refreshAllData(); await openAdminPanel(target); showToast('Подарок выдан'); } catch(e){showToast(e.message);} }
async function admBroadcast() { try { await api('POST', '/api/admin/broadcast', { text: $('acast').value }); closeModal(); await refreshAllData(); showToast('Рассылка отправлена'); } catch (e) { showToast(e.message); } }

// CW-Gram profile presentation, channel features and connected local notifications.
function escapeColor(c){return /^#[0-9a-f]{6}$/i.test(c||'')?c:'#327482';}
function bannerStyle(b){if(/^#[0-9a-f]{6}$/i.test(b||''))return '--cover:'+b+';background-color:'+b;if(typeof b==='string'&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(b))return 'background-image:linear-gradient(0deg,#17242dbb,#17242d15),url('+b+');background-size:cover;background-position:center';return '';}
function giftSurface(g){return '--gift-c1:'+escapeColor(g.bg?.[0])+';--gift-c2:'+escapeColor(g.bg?.[1])+';background-color:'+escapeColor(g.bg?.[0]);}
function profileAvatar(u,gifts){const pinned=[...new Map(gifts.filter(g=>g.pinned&&g.isNft).map(g=>[g.slug||g.uid,g])).values()].slice(0,6),positions=[[-39,29],[-24,0],[24,0],[39,29],[30,65],[-30,65]];
  return `<div class="profile-orbit">${pinned.map((g,i)=>`<button class="orbit-collectible" style="left:calc(50% + ${positions[i][0]}%);top:${positions[i][1]}%;${giftSurface(g)}" onclick="openOrbitGift('${g.uid}')">${giftImgHtml(g,44)}</button>`).join('')}<div class="profile-avatar-wrap"><div class="orbit-ava" style="background:${escapeColor(u.color)}">${u.avatar?`<img src="${esc(u.avatar)}">`:esc(u.firstName?.[0]||'C')}</div>${u.winterHat?'<span class="winter-cap" aria-label="Зимняя шапка"><i></i><b></b></span>':''}</div></div>`;
}
function openOrbitGift(uid){if(myGifts.some(g=>g.uid===uid))return viewMyGift(uid);const g=peerSnapshot?.user.gifts.find(g=>g.uid===uid);if(g)openCollectibleDetails(g);}
function giftCard(g,own,count=1){return `<button class="g-card collectible-card ${g.isNft?'full-collectible':''}" style="${giftSurface(g)}" title="${esc(g.name)}" aria-label="${esc(g.name)} ${g.isNft?'#'+g.num:''}" onclick="${count>1?'openGiftGroup':own?'viewMyGift':'openOrbitGift'}('${count>1?(g.slug||g.regularId||g.uid):g.uid}'${count>1?','+own:''})"><div class="gift-glimmer"></div><span class="collection-pattern">${Array.from({length:9},()=>uiIcon(g.slug==='cowin'?'aura':'gem')).join('')}</span>${g.pinned?`<span class="collectible-pin">${uiIcon('pin')}</span>`:''}${count>1?`<span class="collectible-number">×${count}</span>`:g.isNft?`<span class="collectible-number">#${esc(g.num)}</span>`:''}<div class="collectible-art">${giftImgHtml(g,150)}</div><span class="collectible-name">${esc(g.name)}</span>${g.forSale?`<small>${lotPrice(g)}</small>`:''}</button>`;}
function openCollectibleDetails(g){openModal(`<div class="release-gift-art" style="${giftSurface(g)}">${giftImgHtml(g,240)}</div><h3 class="release-gift-title">${esc(g.name)} ${g.isNft?'#'+esc(g.num):''}</h3>${g.isNft?`<div class="card-blk"><div class="info-item">Модель: ${esc(g.model)}</div><div class="info-item">Узор: ${esc(g.pattern)}</div></div>`:''}${giftPreview(g).remote?'<p class="muted preview-note">Иллюстрация серии · предмет CW-Gram</p>':''}<button class="btn2" onclick="closeModal()">Закрыть</button>`);}
function openGiftMessage(mid){const m=chats.find(c=>c.id===activeChatId)?.messages.find(m=>m.id===mid);if(m?.giftSnapshot)openCollectibleDetails(m.giftSnapshot);}
function profileDetails(u){
 const purchases=u.marketPurchases||[];
 const row=(key,label)=>u[key]?`<div class="info-item"><div class="info-v">${esc(u[key])}</div><div class="info-l">${label}</div></div>`:'';
 const owned=type=>purchases.map((p,i)=>p.type===type?`<button class="profile-market-id" data-market-index="${i}" onclick="showMarketId(${i},${u.id===currentUser.id})"><span class="market-id-symbol">${uiIcon('gem')}</span><span><b>${esc(marketIdLabel(p))}</b><small>${type==='number'?'Коллекционный номер':'Коллекционный юзернейм'}</small></span><span class="market-id-arrow">${uiIcon('arrow')}</span></button>`:'').join('');
 return (row('phone','Телефон')+owned('number')+row('username','Имя пользователя')+owned('username')+row('bio','О себе')+row('birthday','День рождения')+row('address','Адрес'))||'<p class="muted">Информация не указана</p>';
}
function showMarketId(index,own){const p=(own?currentUser:peerSnapshot?.user)?.marketPurchases?.[index];if(!p)return;openModal(`${modalHead('Коллекционный ID')}<div class="market-detail"><span class="market-id-symbol">${uiIcon('gem')}</span><h2>${esc(marketIdLabel(p))}</h2><p>Коллекция CW Market</p></div><div class="card-blk"><div class="info-item"><div class="info-v">${esc(new Date(p.acquiredAt).toLocaleDateString('ru-RU'))}</div><div class="info-l">Дата получения</div></div><div class="info-item"><div class="info-v">${esc(p.price)} ₽</div><div class="info-l">Стоимость приобретения</div></div></div><button class="btn2" onclick="closeModal()">Закрыть</button>`);}

function channelCard(c){return c?`<button class="profile-channel-card" onclick="openProfileChannel('${c.id}')"><div class="channel-card-label">${uiIcon('globe')} Канал <span>${c.subscribers} подписчиков</span></div><div class="channel-card-main"><div class="ava" style="background:${escapeColor(c.color)}">${c.avatar?`<img src="${esc(c.avatar)}">`:esc(c.title[0])}</div><div><b>${esc(c.title)}</b><small>${esc(c.lastPost||'Публикаций пока нет')}</small></div>${uiIcon('arrow')}</div></button>`:'';}
async function openProfileChannel(id){try{if(!chats.some(c=>c.id===id)){await api('POST','/api/chats/'+id+'/join',{});await refreshAllData();}closePeerProfile();switchTab('chats');openChat(id);}catch(e){showToast(e.message);}}
function openGrmModal(){openModal(`${modalHead('C-Coins')}<div class="wallet-hero"><div class="wallet-art"><img src="/collectibles/cowin.webp" alt=""></div><div class="wallet-value">${formatBalance(currentUser.kcoin)} C-Coins</div><p>Внутренняя валюта CW-Gram, не криптовалюта.</p><button class="btn1" onclick="openGiftShop('market')">Биржа коллекций</button></div><h4 class="sheet-section-title">История операций</h4><div class="history-list">${(currentUser.coinHistory||[]).map(h=>`<div class="history-row"><div class="history-copy"><b>${esc(h.title)}</b><small>${fmtDay(h.at)} · ${fmtTime(h.at)}</small></div><strong class="${h.delta>0?'positive':''}">${h.delta>0?'+':''}${formatBalance(h.delta)} C-Coins</strong></div>`).join('')||'<p class="muted">Операций пока нет</p>'}</div><button class="btn2 shop-back" onclick="openProfileStyle()">Видимость в профиле</button>`,'screen');}
const STYLE_COLORS=['#364e5e','#6b748a','#5d496d','#1b706c','#685743','#243548'];
let pendingBanner=null;
function openProfileStyle(){const u=currentUser;pendingBanner=u.banner||null;openModal(`${modalHead('Оформление профиля')}<div id="banner-sample" class="banner-sample" style="${bannerStyle(pendingBanner)}">${profileAvatar(u,myGifts)}</div><h4 class="sheet-section-title">Фон профиля</h4>${scenePicker(true)}<div class="cover-swatches">${STYLE_COLORS.map(c=>`<button style="background:${c}" aria-label="Цвет ${c}" onclick="setBanner('${c}')"></button>`).join('')}</div><button class="btn2" onclick="$('banner-file').click()">${uiIcon('camera')} Загрузить изображение</button><input id="banner-file" type="file" accept="image/*" class="hidden" onchange="uploadAvatarFile(this,null,null,setBanner)"><button class="btn2 shop-back" onclick="setBanner(null)">Сбросить фон</button><label class="feature-toggle"><span>Зимняя шапка на аватаре</span><input id="style-hat" type="checkbox" ${u.winterHat?'checked':''}></label><label class="feature-toggle"><span>Показывать баланс C-Coins другим</span><input id="style-grm" type="checkbox" ${u.coinPublic?'checked':''}></label><label class="field-label">Анимированный статус Coin Aura</label><select class="tf" id="style-status" ${u.premium?'':'disabled'}><option value="">Без статуса</option>${['star','butterfly','crown','fire','gem_stone','crescent_moon','sparkles'].map(a=>`<option value="${a}" ${u.statusArt===a?'selected':''}>${({star:'Звезда',butterfly:'Бабочка',crown:'Корона',fire:'Огонь',gem_stone:'Кристалл',crescent_moon:'Луна',sparkles:'Искры'})[a]}</option>`).join('')}</select><label class="field-label">Канал в профиле</label><select class="tf note-field" id="style-channel"><option value="">Не показывать канал</option>${chats.filter(c=>c.type==='channel'&&c.ownerId===u.id&&c.isPublic).map(c=>`<option value="${c.id}" ${(u.profileChannelId||selfChannel?.id)===c.id?'selected':''}>${esc(c.title)}</option>`).join('')}</select><button class="btn1" onclick="saveProfileStyle()">Сохранить</button>`,'screen');}
function setBanner(b){if(!b||b.startsWith('#'))$('m-sheet').querySelectorAll('.scene-option').forEach(el=>el.setAttribute('aria-pressed','false'));pendingBanner=b;$('banner-sample').style.cssText=bannerStyle(b);}
async function saveProfileStyle(){try{await api('PATCH','/api/profile/style',{banner:pendingBanner,winterHat:$('style-hat').checked,showCoin:$('style-grm').checked,statusArt:$('style-status').value||null,profileChannelId:$('style-channel').value||null});closeModal();await refreshAllData();showToast('Оформление сохранено');}catch(e){showToast(e.message);}}
async function toggleSnow(){try{const r=await api('PATCH','/api/profile/settings',{snow:!currentUser.settings?.snow});currentUser.settings=r.settings;applySettings();renderSettings();}catch(e){showToast(e.message);}}
function openNotificationSettings(){openModal(`${modalHead('Уведомления')}<label class="feature-toggle"><span>Новые сообщения</span><input id="notify-switch" type="checkbox" ${currentUser.settings?.notifications!==false?'checked':''}></label><p class="muted shop-confirm">В браузере доступны фоновые Web Push. В APK системные уведомления пока требуют подключение; для фоновых нужен Firebase.</p><button class="btn1" onclick="saveNotificationSettings()">Сохранить и разрешить уведомления</button><button class="btn2 shop-back" onclick="enableWebPush()">Подключить фоновые Web Push</button><button class="btn2 shop-back" onclick="testNotification()">Проверить уведомление</button>`,'screen');}
const nativeNotifications=()=>window.Capacitor?.isNativePlatform?.()?window.Capacitor.Plugins?.LocalNotifications:null;
async function requestNotificationPermission(){const n=nativeNotifications();if(n){let p=await n.checkPermissions();if(p.display!=='granted')p=await n.requestPermissions();return p.display==='granted';}if('Notification' in window)return (await Notification.requestPermission())==='granted';return false;}
async function saveNotificationSettings(){try{const on=$('notify-switch').checked;const r=await api('PATCH','/api/profile/settings',{notifications:on});currentUser.settings=r.settings;applySettings();if(on)showToast(await requestNotificationPermission()?'Уведомления разрешены':'Разрешите уведомления в настройках устройства');else showToast('Уведомления выключены');closeModal();}catch(e){showToast(e.message);}}
let notificationId=0, notificationsBound=false;
function bindNativeNotifications(){const n=nativeNotifications();if(!n||notificationsBound)return;notificationsBound=true;n.addListener('localNotificationActionPerformed',async event=>{const id=event.notification?.extra?.chatId;if(!id||!currentUser)return;await refreshAllData();switchTab('chats');openChat(id);}).catch(()=>{});}

async function notifyIncoming(c,m,force=false){if(!force&&(currentUser?.settings?.notifications===false||c.muted))return;const title=c.title||'CW-Gram',body=(m.text|| (m.type==='gift'?'Новый подарок':'Новое сообщение')).slice(0,160);
  try{const n=nativeNotifications();if(n&&(await n.checkPermissions()).display==='granted'){await n.schedule({notifications:[{id:(Date.now()%2000000000+notificationId++)%2147483647,title,body,extra:{chatId:c.id}}]});return;}if((document.hidden||force)&&window.Notification?.permission==='granted')new Notification(title,{body});}catch(e){console.warn('notification',e.message);}}
async function testNotification(){try{if(!await requestNotificationPermission())return showToast('Нет разрешения на уведомления');await notifyIncoming({title:'CW-Gram'},{text:'Тестовое уведомление'},true);showToast('Проверка уведомлений');}catch(e){showToast(e.message);}}

let changeChannelBanner=null,changeChannelBg=null;
function openChannelSettings(){const c=chats.find(x=>x.id===activeChatId);if(!c||!c.admins.includes(currentUser.id))return;changeChannelBanner=c.banner;changeChannelBg=c.chatBackground;openModal(`${modalHead('Управление каналом')}<label class="field-label">Название</label><input id="channel-title" class="tf note-field" value="${esc(c.title)}"><label class="field-label">Описание</label><textarea id="channel-description" class="tf note-field">${esc(c.description)}</textarea><label class="field-label">Фон шапки канала</label><div id="ch-banner-preview" class="banner-sample mini-banner" style="${bannerStyle(c.banner)}"></div><div class="cover-swatches">${STYLE_COLORS.map(color=>`<button style="background:${color}" onclick="chooseChannelStyle('banner','${color}')"></button>`).join('')}</div><button class="btn2" onclick="$('channel-banner-file').click()">Загрузить фон</button><input id="channel-banner-file" class="hidden" type="file" accept="image/*" onchange="uploadAvatarFile(this,null,null,v=>chooseChannelStyle('banner',v))"><label class="field-label">Фон публикаций</label><div id="ch-bg-preview" class="banner-sample mini-banner" style="${bannerStyle(c.chatBackground)}"></div><div class="cover-swatches">${STYLE_COLORS.map(color=>`<button style="background:${color}" onclick="chooseChannelStyle('bg','${color}')"></button>`).join('')}</div><button class="btn2" onclick="$('channel-bg-file').click()">Загрузить фон публикаций</button><input id="channel-bg-file" class="hidden" type="file" accept="image/*" onchange="uploadAvatarFile(this,null,null,v=>chooseChannelStyle('bg',v))"><button class="btn2 shop-back" onclick="chooseChannelStyle('banner',null);chooseChannelStyle('bg',null)">Сбросить фоны</button><label class="feature-toggle"><span>Платные реакции звёздами</span><input id="channel-paid" type="checkbox" ${c.paidReactions?'checked':''}></label><button class="btn1" onclick="saveChannelSettings()">Сохранить</button><button class="btn2 shop-back" onclick="openGiveaway()">Розыгрыши</button>`,'screen');}
function chooseChannelStyle(t,v){if(t==='banner'){changeChannelBanner=v;$('ch-banner-preview').style.cssText=bannerStyle(v);}else{changeChannelBg=v;$('ch-bg-preview').style.cssText=bannerStyle(v);}}
async function saveChannelSettings(){const id=activeChatId;try{await api('PATCH','/api/chats/'+id+'/channel',{title:$('channel-title').value,description:$('channel-description').value,banner:changeChannelBanner,chatBackground:changeChannelBg,paidReactions:$('channel-paid').checked});closeModal();await refreshAllData();openChat(id);showToast('Канал обновлён');}catch(e){showToast(e.message);}}
function openGiveaway(){const c=chats.find(x=>x.id===activeChatId),g=c?.giveaway;if(!c)return;openModal(`${modalHead('Розыгрыши')}<div class="aura-hero"><div class="wallet-art"><img src="/art/wrapped_gift.png" alt=""></div><h3>Розыгрыш среди подписчиков</h3><p>Бесплатное участие. Случайный победитель из участников канала, кроме администраторов.</p></div>${g?`<div class="support-note"><b>${esc(g.prize)}</b><p>${g.winnerName?'Победитель: '+esc(g.winnerName):'Розыгрыш открыт'}</p></div>`:''}${g&&!g.winnerId?'<button class="btn1" onclick="drawGiveaway()">Определить победителя</button>':'<input id="giveaway-prize" class="tf note-field" maxlength="200" placeholder="Название приза"><button class="btn1" onclick="createGiveaway()">Создать бесплатный розыгрыш</button>'}<p class="muted shop-confirm">Приз передаёт организатор вручную.</p>`,'screen');}
async function createGiveaway(){try{await api('POST','/api/chats/'+activeChatId+'/giveaway',{prize:$('giveaway-prize').value});await refreshAllData();openGiveaway();}catch(e){showToast(e.message);}}
async function drawGiveaway(){try{await api('POST','/api/chats/'+activeChatId+'/giveaway/draw',{});await refreshAllData();openGiveaway();}catch(e){showToast(e.message);}}
function openPaidReaction(mid){const c=chats.find(x=>x.id===activeChatId);if(!c?.paidReactions)return showToast('Реакции недоступны');if(c.ownerId===currentUser.id)return showToast('Нельзя начислять звёзды самому себе');openModal(`${modalHead('Реакция звёздами')}<div class="purchase-intro"><div class="wallet-art"><img src="/art/star.png" alt=""></div><h3>Поддержать канал</h3><p class="muted">Баланс: ${formatBalance(currentUser.stars)} звёзд</p></div><label class="field-label">Количество от 1 до 1000</label><input id="paid-amount" class="tf note-field" type="number" min="1" max="1000" value="1"><button class="btn1" onclick="sendPaidReaction('${mid}',this)">Отправить звёзды</button>`);}
async function sendPaidReaction(mid,button){button.disabled=true;try{await api('POST','/api/chats/'+activeChatId+'/messages/'+mid+'/stars',{amount:$('paid-amount').value});closeModal();await refreshAllData();showToast('Реакция отправлена');}catch(e){showToast(e.message);button.disabled=false;}}
let botList=[];
async function openBots(){try{const r=await api('GET','/api/bots');botList=r.bots;openModal(`${modalHead('Боты CW-Gram')}<button class="btn1" onclick="editBot()">${uiIcon('plus')} Создать бота</button><div class="history-list">${botList.map(b=>`<div class="history-row"><div class="history-icon">${uiIcon('shield')}</div><div class="history-copy"><b>${esc(b.name)}</b><small>${esc(b.description)}</small></div><button class="btn2" onclick="openBotChat('${b.id}')">Открыть</button>${b.ownerId===currentUser.id?`<button class="sheet-icon" onclick="editBot('${b.id}')" aria-label="Настроить">${uiIcon('edit')}</button>`:''}</div>`).join('')}</div>`,'screen');}catch(e){showToast(e.message);}}
function editBot(id){const b=botList.find(x=>x.id===id)||{};openModal(`${modalHead(id?'Настройки бота':'Создать бота','openBots()')}${[['name','Имя'],['description','Описание'],['start','Ответ на /start'],['keyword','Команда или ключевое слово'],['reply','Ответ на команду'],['fallback','Ответ на другой текст']].map(([key,label])=>`<label class="field-label" for="bot-${key}">${label}</label><input class="tf note-field" id="bot-${key}" value="${esc(b[key]||'')}" maxlength="${key==='name'?60:1000}">`).join('')}<button class="btn1" onclick="saveBot('${id||''}')">Сохранить бота</button>`,'screen');}
async function saveBot(id){try{const body=Object.fromEntries(['name','description','start','keyword','reply','fallback'].map(key=>[key,$('bot-'+key).value]));if(id)body.id=id;await api('POST','/api/bots',body);await openBots();showToast('Бот сохранён');}catch(e){showToast(e.message);}}
async function openBotChat(id){try{const {chat}=await api('POST','/api/bots/'+id+'/open',{});closeModal();await refreshAllData();switchTab('chats');openChat(chat.id);}catch(e){showToast(e.message);}}
async function startBot(){try{const id=activeChatId;await api('POST','/api/chats/'+id+'/messages',{text:'/start'});await refreshAllData();renderMessages(true);}catch(e){showToast(e.message);}}
async function claimSupport(btn){btn.disabled=true;try{const r=await api('POST','/api/bots/cowin-verif/support',{});currentUser=r.user;await refreshAllData();showToast(r.already?'Вы уже поддержали проект':'Получено 5 000 звёзд');}catch(e){showToast(e.message);btn.disabled=false;}}
document.addEventListener('keydown', e => { if($('photo-dialog').open)return; if (e.key === '/' && currentUser && !['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName) && $('m-bg').classList.contains('hidden')) { e.preventDefault(); openGlobalSearch(); } if (e.key==='Escape') { if(!$('m-bg').classList.contains('hidden')) closeModal(); else if(!$('peer-profile-screen').classList.contains('hidden')) closePeerProfile(); else if(!$('global-search-screen').classList.contains('hidden')) closeGlobalSearch(); else if(activeChatId)closeChat(); } });
window.addEventListener('online', () => { if (token) { connectWS(); refreshAllData().catch(e => showToast(e.message)); } });
window.addEventListener('offline', () => { $('connection-state').classList.remove('hidden'); if (ws) ws.close(); });
document.querySelectorAll('.auth-field input[type=password],#form-reg input[type=password]').forEach(field=>{
  const wrap=document.createElement('div');wrap.className='secret-input';field.before(wrap);wrap.append(field);
  const btn=document.createElement('button');btn.type='button';btn.innerHTML=uiIcon('eye');btn.setAttribute('aria-label','Показать пароль');
  btn.onclick=()=>{field.type=field.type==='password'?'text':'password';btn.setAttribute('aria-label',field.type==='password'?'Показать пароль':'Скрыть пароль');btn.setAttribute('aria-pressed',String(field.type==='text'));};wrap.append(btn);
});
function identityExtras(u){if(!u)return '';return (u.founder?`<span class="founder-badge" title="Coin Founder #${Number(u.founder)}">CF</span>`:'')+(u.scam?'<span class="scam-badge" title="Предупреждение администрации">SCAM</span>':'')+(u.frozen?'<span class="scam-badge">FROZEN</span>':'')+(u.premium&&['star','butterfly','crown','fire','gem_stone','crescent_moon','sparkles'].includes(u.statusArt)?`<img class="animated-status" src="/art/${u.statusArt}.png" alt="Статус Coin Aura">`:'');}
function lotPrice(g){return formatBalance(g.salePrice)+(g.saleCurrency==='kcoin'?' C-Coins':' ★');}
async function moderate(action){const target=$('au').value;if(!target)return;const label={ban:'Изменить блокировку?',freeze:'Изменить заморозку?',scam:'Изменить публичную метку SCAM?',founder:'Выдать редкий Coin Founder?',deleteAccount:'Удалить аккаунт без возможности входа?'}[action];if(!confirm(label))return;try{await api('POST','/api/admin/grant',{targetUserId:target,action,confirm:true});await openAdminPanel(target);await refreshAllData();}catch(e){showToast(e.message);}}
async function blockFromChat(){const peer=chats.find(c=>c.id===activeChatId)?.peer;if(!peer)return;try{await toggleBlockPeer(peer.id);closeModal();}catch(e){showToast(e.message);}}
async function confirmDeleteChat(){const c=chats.find(c=>c.id===activeChatId);if(!c)return;const owner=['channel','group'].includes(c.type)&&c.ownerId===currentUser.id;const label=owner?(c.type==='group'?'Удалить группу для ВСЕХ участников?':'Удалить канал для ВСЕХ подписчиков?'):'Удалить чат у себя / покинуть его?';if(!confirm(label))return;try{await api('DELETE','/api/chats/'+c.id,{confirm:true});closeModal();closeChat();await refreshAllData();}catch(e){showToast(e.message);}}
let circleRecorder=null,circleStream=null,circleTimeout=null;
async function recordCircle(){
 const chatId=activeChatId;if(!chatId||circleRecorder)return;
 try{const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:{facingMode:'user',width:{ideal:480},height:{ideal:480}}});circleStream=stream;const chunks=[];const recorder=new MediaRecorder(stream,{videoBitsPerSecond:650000,audioBitsPerSecond:64000});circleRecorder=recorder;let cancel=false;const start=Date.now();
 openModal(`${modalHead('Видеокружок','cancelCircle()')}<video id="circle-preview" muted autoplay playsinline class="video-circle"></video><p class="muted">Запись до 30 секунд</p><button class="btn1" onclick="finishCircle()">Отправить</button><button class="btn2 shop-back" onclick="cancelCircle()">Отмена</button>`);
 $('circle-preview').srcObject=stream;recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
 recorder.onstop=()=>{clearTimeout(circleTimeout);stream.getTracks().forEach(t=>t.stop());circleStream=null;circleRecorder=null;if(recorder.cancelled)return;const blob=new Blob(chunks,{type:recorder.mimeType.split(';')[0]});const fr=new FileReader();fr.onload=async()=>{try{const up=await api('POST','/api/upload',{dataUrl:fr.result,fileName:'circle.'+(blob.type==='video/mp4'?'mp4':'webm')});await api('POST','/api/chats/'+chatId+'/messages',{type:'circle',mediaUrl:up.url,duration:Math.round((Date.now()-start)/1000)});await refreshAllData();showToast('Кружок отправлен');}catch(e){showToast(e.message);}};fr.readAsDataURL(blob);};
 recorder.start();circleTimeout=setTimeout(finishCircle,30000);
 }catch(e){circleStream?.getTracks().forEach(t=>t.stop());circleRecorder=null;showToast('Камера или микрофон недоступны');}
}
function finishCircle(){if(circleRecorder?.state==='recording')circleRecorder.stop();closeModal();}
function cancelCircle(){if(circleRecorder?.state==='recording'){circleRecorder.cancelled=true;circleRecorder.stop();}closeModal();}
async function enableWebPush(){
 try{if(window.Capacitor?.isNativePlatform?.())throw Error('Для фоновых уведомлений APK нужен Firebase. Веб-версия поддерживает Web Push.');
 if(!('serviceWorker' in navigator)||!('PushManager' in window))throw Error('Браузер не поддерживает Web Push');
 if(await Notification.requestPermission()!=='granted')throw Error('Разрешите уведомления в браузере');
 const reg=await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;
 const {publicKey}=await api('GET','/api/push/key');const raw=Uint8Array.from(atob(publicKey.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(publicKey.length/4)*4,'=')),c=>c.charCodeAt(0));
 let sub=await reg.pushManager.getSubscription();if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:raw});
 await api('POST','/api/push/subscribe',{subscription:sub.toJSON()});showToast('Фоновые уведомления подключены');
 }catch(e){showToast(e.message);}
}
function openNotificationChat(){const id=new URL(location.href).searchParams.get('chat');if(id&&chats.some(c=>c.id===id)){history.replaceState(null,'','/');openChat(id);}}
navigator.serviceWorker?.addEventListener('message',e=>{if(e.data?.chatId&&token)refreshAllData().then(()=>{if(chats.some(c=>c.id===e.data.chatId))openChat(e.data.chatId);});});
if (token) bootApp().catch(e => showToast(e.message));
