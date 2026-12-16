let token = localStorage.getItem('cw_token') || null;
let reconnectTimer = null, reconnectAttempt = 0, searchTimer = null, searchVersion = 0, refreshPromise = null, sending = false;
let currentUser = null, chats = [], contacts = [], blockedUsers = [], stories = [];
let catalog = { regular: [], nft: [], market: [] }, myGifts = [], ws = null;
let regAva = null, editAva = null, activeTab = 'chats', activeFolder = 'all', activeChatId = null;
const chatDrafts = new Map();
let replyToId = null, selectedMsgIds = new Set(), typingTimer = null;
let mediaRecorder = null, recordedChunks = [], callTimer = null, callPeerId = null, callMuted = false, storyTimer = null;

const STICKERS = ['🔥','❤️','😂','😍','😎','🥳','🤯','🥶','😭','🙏','👍','👎','⚡','💎','🚀','🎁','👑','💀','🐸','😈','🫡','👀','🤝','💯'];
const REACTS = ['👍','❤️','🔥','😂','⚡','🎉'];
const $ = id => document.getElementById(id);
const esc = s => String(s || '').replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const uiIcon = name => '<svg class="cw-ico" aria-hidden="true"><use href="#cw-i-'+name+'"></use></svg>';
const fmtTime = ts => { if (!ts) return ''; const d = new Date(ts); return String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0'); };
const fmtDay = ts => { if (!ts) return ''; const d = new Date(ts); const today = new Date(); if (d.toDateString() === today.toDateString()) return 'Сегодня'; today.setDate(today.getDate()-1); if (d.toDateString() === today.toDateString()) return 'Вчера'; return d.toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:d.getFullYear() === new Date().getFullYear()?undefined:'numeric'}); };
const fmtLast = u => !u ? '' : u.online ? 'в сети' : u.lastSeen ? 'был(а) в ' + fmtTime(u.lastSeen) : 'был(а) недавно';

function showToast(m) {
  const t = $('toast'); t.textContent = m; t.classList.remove('hidden');
  clearTimeout(t._tm); t._tm = setTimeout(() => t.classList.add('hidden'), 2400);
}
function openModal(h, mode = '') { $('m-sheet').classList.toggle('screen-sheet',mode==='screen'); $('m-sheet').classList.toggle('wide-sheet',mode==='admin'); $('m-sheet').innerHTML = h; $('m-sheet').scrollTop=0; $('m-bg').classList.remove('hidden'); }
function closeModal() { $('m-bg').classList.add('hidden'); }

const SUPPORT_URL = 'https://t.me/cowinbog';
function modalHead(title, back = 'closeModal()') {
  return `<header class="sheet-heading"><button class="sheet-icon" aria-label="Назад" onclick="${back}">${uiIcon('back')}</button><h3>${esc(title)}</h3><button class="sheet-icon" aria-label="Закрыть" onclick="closeModal()">${uiIcon('close')}</button></header>`;
}
function verifiedBadge(user, interactive = true) {
  const badge = user?.verified ? (interactive ? `<button class="verified-badge" title="Аккаунт подтверждён" aria-label="Аккаунт подтверждён" onclick="event.stopPropagation();openVerificationModal()">${uiIcon('verified')}</button>` : `<span class="verified-badge" title="Аккаунт подтверждён">${uiIcon('verified')}</span>`) : '';
  return `<span class="identity-badge" data-verified-user="${esc(user?.id)}" data-interactive="${interactive}">${badge}</span>`;
}
function premiumBadge(user) {
  return `<span class="identity-badge" data-premium-user="${esc(user?.id)}">${user?.premium?`<span class="premium-badge" title="COWIN Aura">${uiIcon('aura')}</span>`:''}</span>`;
}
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
  $('tab-login').classList.toggle('active', m === 'login');
  $('tab-reg').classList.toggle('active', m === 'reg');
  $('form-login').classList.toggle('hidden', m !== 'login');
  $('form-reg').classList.toggle('hidden', m !== 'reg');
  $('auth-heading').textContent = m === 'login' ? 'Вход в аккаунт' : 'Создать аккаунт';
  $('auth-description').textContent = m === 'login' ? 'Войдите по номеру телефона и паролям' : 'Заполните данные для регистрации';
  $('tab-login').setAttribute('aria-pressed',String(m === 'login')); $('tab-reg').setAttribute('aria-pressed',String(m === 'reg'));
}

async function handleLogin() {
  try {
    const res = await api('POST', '/api/auth/login', { phone: $('l-phone').value, password: $('l-pass').value, cloudPassword: $('l-cloud').value });
    token = res.token; localStorage.setItem('cw_token', token); currentUser = res.user; await bootApp();
  } catch (e) { showToast(e.message); }
}

async function handleRegister() {
  try {
    const res = await api('POST', '/api/auth/register', {
      phone: cwNumberValue('r-phone'), firstName: $('r-first').value, lastName: $('r-last').value,
      username: $('r-user').value, bio: $('r-bio').value, avatar: regAva,
      password: $('r-pass').value, cloudPassword: $('r-cloud').value
    });
    token = res.token; localStorage.setItem('cw_token', token); currentUser = res.user; regAva = null; await bootApp();
  } catch (e) { showToast(e.message); }
}

function logout(silent = false) {
  if (!silent && token) api('POST', '/api/auth/logout').catch(() => {});
  token = null; currentUser = null; localStorage.removeItem('cw_token');
  clearTimeout(reconnectTimer); clearTimeout(typingTimer); clearInterval(storyTimer); clearInterval(callTimer);
  if (ws) { const previous = ws; ws = null; previous.close(); }
  chatDrafts.clear(); reconnectAttempt = 0; chats = []; contacts = []; blockedUsers = []; stories = []; myGifts = []; activeChatId = null; replyToId = null; selectedMsgIds.clear();
  document.querySelectorAll('.overlay-screen, .call-ov, .m-bg').forEach(el => el.classList.add('hidden'));
  for (const id of ['msgs-list', 'gs-results', 'peer-profile-body', 'm-sheet']) $(id).replaceChildren();
  $('m-inp').value = ''; setConnectionStatus(false);
  $('app-shell').classList.add('hidden'); $('auth-screen').classList.remove('hidden');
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
        if (!c) return refreshAllData();
        if (c.messages.some(m => m.id === payload.message.id)) return;
        c.messages.push(payload.message);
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
      } else if (event === 'message:read') {
        const c = chats.find(x => x.id === payload.chatId);
        if (c) { c.messages.forEach(m => { if (!m.readBy.includes(payload.userId)) m.readBy.push(payload.userId); }); if (activeChatId === payload.chatId) renderMessages(); }
      } else if (event === 'chat:pin') {
        const c = chats.find(x => x.id === payload.chatId);
        if (c) { c.pinnedMessageId = payload.pinnedMessageId; if (activeChatId === payload.chatId) renderPinnedBar(c); }
      } else if (event === 'chat:new') { if (!chats.some(c => c.id === payload.id)) chats.unshift(payload); renderChats(); }
      else if (event === 'typing' && activeChatId === payload.chatId) {
        const c = chats.find(x => x.id === payload.chatId);
        $('r-sub').textContent = payload.isTyping ? 'печатает...' : (c.type === 'dm' ? fmtLast(c.peer) : `${c.members.length} участн.`);
      } else if (event === 'presence') {
        chats.forEach(c => { if (c.peer?.id === payload.userId) { c.peer.online = payload.online; c.peer.lastSeen = payload.lastSeen; } });
        contacts.forEach(u => { if (u.id === payload.userId) { u.online = payload.online; u.lastSeen = payload.lastSeen; } });
        renderContacts(); renderChats();
      } else if (event === 'rating:update') { updateRatingDisplay(payload); }
      else if (event === 'user:update') { currentUser = payload; applySettings(); refreshAllData(); }
      else if (event === 'call:signal') onWsCall(payload);
    } catch {}
  };
}

async function bootApp() {
  $('auth-screen').classList.add('hidden'); $('app-shell').classList.remove('hidden'); $('chats-skeleton').classList.remove('hidden');
  try { await refreshAllData(); connectWS(); } catch (e) { showToast(e.message); if (token) { $('connection-state').classList.remove('hidden'); connectWS(); } } finally { $('chats-skeleton').classList.add('hidden'); }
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
  currentUser = meR.user; chats = chR.chats; contacts = coR.contacts; blockedUsers = coR.blocked; stories = stR.stories; catalog = catR;
  const uR = await api('GET', `/api/users/${currentUser.id}`);
  if (requestToken !== token) return;
  myGifts = uR.user.gifts || [];
  applySettings(); renderAll();
  if (activeChatId && chats.some(c=>c.id === activeChatId)) renderMessages();
}

function applySettings() {
  if (!currentUser) return;
  const s = currentUser.settings || {};
  document.body.classList.toggle('light', s.theme === 'light');
  document.documentElement.style.setProperty('--msg-fs', (s.fontSize || 15) + 'px');
  $('theme-sub').textContent = `${s.theme === 'light' ? 'Светлая' : 'Тёмная'} • ${s.fontSize || 15}px`;
  $('notif-sub').textContent = s.notifications !== false ? 'Включены' : 'Выключены';
  $('dl-sub').textContent = `Автозагрузка: ${s.autoDownload !== false ? 'Вкл' : 'Выкл'}`;
}

function renderAll() {
  if (!currentUser) return;
  $('nav-ava').innerHTML = currentUser.avatar ? `<img src="${esc(currentUser.avatar)}">` : esc((currentUser.firstName[0] || 'C').toUpperCase());
  const tot = chats.filter(c => !c.archived).reduce((s, c) => s + (c.unread || 0), 0);
  $('nav-unread-badge').textContent = tot; $('nav-unread-badge').classList.toggle('hidden', tot === 0);
  $('brand-rating').innerHTML = ratingBadge(currentUser); renderStories(); renderChats(); renderContacts(); renderSettings(); renderProfile();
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
function updateRatingDisplay({userId,rating,verified,premium}) {
  if (!rating || !currentUser) return;
  const update = u => { u.rating=rating; if(typeof verified==='boolean') u.verified=verified; if(typeof premium==='boolean') u.premium=premium; };
  if (currentUser.id === userId) update(currentUser);
  for (const chat of chats) if (chat.peer?.id === userId) update(chat.peer);
  for (const contact of contacts) if (contact.id === userId) update(contact);
  for (const badge of document.querySelectorAll('[data-rating-user]')) {
    if (badge.dataset.ratingUser === userId) badge.outerHTML = ratingBadge({id:userId,rating});
  }
  if(typeof verified==='boolean') for(const badge of document.querySelectorAll('[data-verified-user]')) if(badge.dataset.verifiedUser===userId) badge.outerHTML=verifiedBadge({id:userId,verified},badge.dataset.interactive==='true');
  if(typeof premium==='boolean') for(const badge of document.querySelectorAll('[data-premium-user]')) if(badge.dataset.premiumUser===userId) badge.outerHTML=premiumBadge({id:userId,premium});
  renderChats(); renderContacts();
}
function showRating(el) {
  const [points,level,floor,nextRaw] = el.dataset.rating.split(',');
  const next = Number(nextRaw), value = Number(points), start = Number(floor);
  const progress = nextRaw ? Math.max(0,Math.min(100,(value-start)/(next-start)*100)) : 100;
  const badge = ratingBadge({rating:{points:value,level:Number(level),floor:start,next:nextRaw?next:null}},false);
  openModal(`<div class="rating-detail"><div class="rating-medal">${badge}</div><h3>Уровень ${Number(level)}</h3><div class="muted">Рейтинг профиля</div><div class="rating-points">${uiIcon('star')} ${value.toLocaleString('ru-RU')}</div><div class="rating-progress" role="progressbar" aria-label="Прогресс уровня" aria-valuenow="${Math.round(progress)}" aria-valuemin="0" aria-valuemax="100"><span style="width:${progress}%"></span></div><p class="muted">${nextRaw ? (next-value).toLocaleString('ru-RU')+' ★ до уровня '+(Number(level)+1) : 'Достигнут технический предел'}</p><div class="rating-explainer"><strong>Как работает рейтинг?</strong><p>Покупка подарков и коллекционных предметов повышает рейтинг. Возврат звёзд или обмен подарка снижает его. Баланс и рейтинг — разные вещи.</p></div></div>`);
}
function giftImgHtml(g, sz = 56) {
  if (g.isNft && g.slug) return `<img src="https://nft.fragment.com/gift/${esc(g.slug)}-${g.sampleId || 1}.medium.jpg" style="width:${sz}px;height:${sz}px;object-fit:contain;border-radius:10px;position:relative;z-index:2;" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';"><div style="display:none;width:${sz}px;height:${sz}px;align-items:center;justify-content:center;font-size:${Math.round(sz*0.65)}px;position:relative;z-index:2;">${esc(g.emoji||'🎁')}</div>`;
  return `<div style="width:${sz}px;height:${sz}px;display:flex;align-items:center;justify-content:center;font-size:${Math.round(sz*0.7)}px;position:relative;z-index:2;">${esc(g.emoji||'🎁')}</div>`;
}

// ==================== ИСТОРИИ ====================
function renderStories() {
  const ava = currentUser.avatar ? `<img src="${esc(currentUser.avatar)}">` : esc(currentUser.firstName[0]);
  $('stories-strip').innerHTML = `<button class="st-node st-add" onclick="openCreateStoryModal()" aria-label="Создать историю"><div class="st-ring"><div class="st-core">${ava}</div></div><span class="st-add-btn">${uiIcon('plus')}</span><div class="st-txt">Моя история</div></button>` +
    stories.map((s, i) => `<button class="st-node" onclick="openStoryViewer(${i})" aria-label="История: ${esc(s.authorName)}"><div class="st-ring ${(s.viewers||[]).includes(currentUser.id)?'seen':''}"><div class="st-core">${s.authorAvatar ? `<img src="${esc(s.authorAvatar)}" alt="">` : esc((s.authorName||'U')[0])}</div></div><div class="st-txt">${esc(s.authorName)}</div></button>`).join('');
}
function openCreateStoryModal() {
  openModal(`<h3 style="margin-bottom:12px;">Новая история</h3><div class="fg"><input id="st-txt" class="tf" placeholder="Текст истории"/><select id="st-priv" class="tf"><option value="everybody">Видят все</option><option value="contacts">Контакты</option></select></div><input id="st-file" type="file" accept="image/*,video/*" class="hidden" onchange="publishMediaStory(this)"/><label style="display:flex;gap:8px;margin-bottom:12px;font-size:13.5px;"><input type="checkbox" id="st-save" checked/> Сохранить в профиле</label><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;"><button class="btn2" onclick="$('st-file').click()">📷 Фото/Видео</button><button class="btn1" onclick="publishTextStory()">Опубликовать</button></div>`);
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
function setFolder(f, el) { activeFolder = f; document.querySelectorAll('.folder').forEach(x => x.classList.remove('active')); el.classList.add('active'); renderChats(); }
function renderChats() {
  const list = chats.filter(c => activeFolder === 'archived' ? c.archived : (!c.archived && (activeFolder === 'all' || c.type === activeFolder)))
    .sort((a,b) => Number(!!b.pinned)-Number(!!a.pinned) || (b.messages.at(-1)?.createdAt || 0) - (a.messages.at(-1)?.createdAt || 0));
  const unread = chats.filter(c => !c.archived).reduce((n,c)=>n+(c.unread||0),0);
  $('nav-unread-badge').textContent = unread; $('nav-unread-badge').classList.toggle('hidden', !unread);
  $('chats-list').innerHTML = list.length ? list.map(c => {
    const last = c.messages.at(-1);
    const sub = last ? (last.type === 'gift' ? 'Подарок: '+(last.giftSnapshot?.name||'') : last.type === 'photo' ? 'Фото' : last.type === 'video' ? 'Видео' : last.type === 'voice' ? 'Голосовое сообщение' : last.type === 'file' ? (last.fileName||'Файл') : last.text) : 'Нет сообщений';
    const ava = c.type === 'saved' ? uiIcon('bookmark') : (c.avatar ? `<img src="${esc(c.avatar)}" alt="">` : esc((c.title[0] || 'C').toUpperCase()));
    const color = /^#[0-9a-f]{6}$/i.test(c.color||'') ? c.color : '#455259';
    const time = last ? (new Date(last.createdAt).toDateString() === new Date().toDateString() ? fmtTime(last.createdAt) : new Date(last.createdAt).toLocaleDateString('ru-RU',{day:'numeric',month:'short'})) : '';
    return `<button class="c-row ${activeChatId === c.id ? 'is-active':''}" data-chat-id="${esc(c.id)}" onclick="openChat(this.dataset.chatId)" aria-current="${activeChatId===c.id?'true':'false'}"><span class="ava" style="background-color:${color}">${ava}${c.peer?.online?'<span class="online-dot"></span>':''}</span><span class="c-mid"><span class="c-r1"><span class="c-title"><span class="c-name">${esc(c.title)}</span>${verifiedBadge(c.peer,false)} ${premiumBadge(c.peer)} ${c.peer ? ratingBadge(c.peer,false) : ''} ${c.muted?uiIcon('mute'):''}</span><span class="c-time">${last&&last.senderId===currentUser.id?'<span style="color:var(--cyan)">'+uiIcon(last.readBy?.length>1?'checks':'check')+'</span>':''} ${esc(time)} ${c.pinned?uiIcon('pin'):''}</span></span><span class="c-r1" style="margin:0;"><span class="c-sub">${esc(sub)}</span>${c.unread?`<span class="badge-cnt">${c.unread}</span>`:''}</span></span></button>`;
  }).join('') : `<div class="empty-content"><div class="empty-mark">${uiIcon(activeFolder==='archived'?'archive':'chat')}</div><h2>${activeFolder==='archived'?'Архив пуст':'Чатов пока нет'}</h2><p>${activeFolder==='archived'?'Архивированные переписки появятся здесь.':'Найдите человека, чтобы начать переписку.'}</p>${activeFolder==='archived'?'':'<button class="btn2" onclick="openGlobalSearch()">Найти человека</button>'}</div>`;
}
function openChatsMenu() { openModal(`<h3 style="margin-bottom:12px;">Меню</h3><button class="btn2" style="margin-bottom:8px;" onclick="closeModal();openNewChatModal()">Создать группу / канал</button><button class="btn2" onclick="closeModal();joinByCodePrompt()">Войти по коду</button>`); }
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
  const c = chats.find(x => x.id === id); if (!c) return;
  if (activeChatId && activeChatId !== id) chatDrafts.set(activeChatId,$('m-inp').value);
  if (activeChatId !== id) $('m-inp').value = chatDrafts.get(id) || '';
  activeChatId = id; $('msgs-list').dataset.chatId = '';
  c.unread = 0; api('POST', `/api/chats/${id}/read`).catch(() => {}); renderAll();
  $('r-name').innerHTML = `<span class="room-name-text">${esc(c.title)}</span>${c.peer ? verifiedBadge(c.peer)+premiumBadge(c.peer)+ratingBadge(c.peer) : ''}`; $('r-sub').textContent = c.type === 'saved' ? 'облачное хранилище' : c.type === 'dm' ? fmtLast(c.peer) : `${c.members.length} участн.`;
  $('r-ava').style.background = c.color || '#45c4cc'; $('r-ava').innerHTML = c.type === 'saved' ? uiIcon('bookmark') : (c.avatar ? `<img src="${esc(c.avatar)}">` : esc((c.title[0] || 'C').toUpperCase()));
  clearSelection(); cancelReply(); closeChatSearch(); renderPinnedBar(c); $('chat-room').classList.remove('hidden'); renderMessages(true); onMessageInput();
}
function closeChat() { if (activeChatId) chatDrafts.set(activeChatId,$('m-inp').value); $('chat-room').classList.add('hidden'); $('sticker-tray').classList.add('hidden'); activeChatId = null; $('m-inp').value = ''; if(currentUser) renderChats(); }
function renderPinnedBar(c) { const pm = c.pinnedMessageId ? c.messages.find(m => m.id === c.pinnedMessageId) : null; $('r-pinned-bar').classList.toggle('hidden', !pm); if (pm) $('r-pinned-txt').textContent = pm.text || 'Медиа'; }
async function unpinChatMsg() { await api('POST', `/api/chats/${activeChatId}/pin`, { msgId: null }); const c = chats.find(x => x.id === activeChatId); c.pinnedMessageId = null; renderPinnedBar(c); }
function scrollToPinned() { const c = chats.find(x => x.id === activeChatId); $('msg_' + c?.pinnedMessageId)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }

function renderMessages(forceBottom = false) {
  const c = chats.find(x => x.id === activeChatId); if (!c) return;
  const q = ($('r-search-inp').value || '').toLowerCase();
  const list = q ? c.messages.filter(m => (m.text || '').toLowerCase().includes(q)) : c.messages;
  const wrap = $('msgs-list');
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
    if (m.type === 'photo' && m.mediaUrl) b += `<img class="m-img" src="${esc(m.mediaUrl)}">`;
    if (m.type === 'video' && m.mediaUrl) b += `<video class="m-video" src="${esc(m.mediaUrl)}" controls></video>`;
    if (m.type === 'voice' && m.mediaUrl) b += `<audio controls src="${esc(m.mediaUrl)}" style="max-width:210px;height:34px;"></audio>`;
    if (m.type === 'file' && m.mediaUrl) b += `<a href="${esc(m.mediaUrl)}" download="${esc(m.fileName||'file')}" style="color:var(--cyan);font-weight:600;display:block;margin-bottom:4px;">${uiIcon('file')} ${esc(m.fileName||'Файл')}</a>`;
    if (m.type === 'gift' && m.giftSnapshot) { const g = m.giftSnapshot; b += `<div style="padding:10px;border-radius:12px;background:linear-gradient(135deg,${g.bg[0]},${g.bg[1]});text-align:center;margin-bottom:4px;"><div style="display:flex;justify-content:center;margin-bottom:4px;">${giftImgHtml(g,60)}</div><div style="font-weight:700;color:#fff;font-size:13px;">${esc(g.name)} ${g.isNft?'#'+g.num:''}</div></div>`; }
    if (m.text) b += `<span>${esc(m.text).replace(/@(\w+)/g, '<span style="color:var(--cyan);font-weight:600;">@$1</span>')}</span>`;
    return separator + `<div id="msg_${m.id}" class="msg ${grouped?'grouped':''} ${isOut?'out':'in'} ${selectedMsgIds.has(m.id)?'selected':''}" onclick="onMsgClick('${m.id}')">${b}<span class="m-meta">${c.type==='channel'?`${uiIcon('eye')} ${m.views||1} `:''}${m.edited?'изм. ':''}${fmtTime(m.createdAt)} ${isOut?uiIcon(m.readBy?.length>1?'checks':'check'):''}</span>${reacts?`<div class="r-row">${reacts}</div>`:''}</div>`;
  }).join('');
  if (!list.length) wrap.innerHTML = `<div class="empty-content"><div class="empty-mark">${uiIcon('chat')}</div><h2>${q?'Ничего не найдено':'Начните диалог'}</h2><p>${q?'Измените поисковый запрос.':'Отправьте первое сообщение.'}</p></div>`;
  wrap.scrollTop = changed || forceBottom || nearBottom ? wrap.scrollHeight : previousTop;
}

function onMessageInput() {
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
function openAttachMenu() { openModal(`<h3 style="margin-bottom:12px;">Прикрепить</h3><button class="btn2" style="margin-bottom:8px;" onclick="closeModal();$('c-media-file').click()">${uiIcon('camera')} Фото / Видео</button><button class="btn2" onclick="closeModal();$('c-doc-file').click()">${uiIcon('file')} Файл</button>`); }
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
  if (mediaRecorder?.state === 'recording') { mediaRecorder.stop(); btn.classList.remove('recording'); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); recordedChunks = [];
    mediaRecorder = new MediaRecorder(stream); mediaRecorder.ondataavailable = e => { if (e.data.size > 0) recordedChunks.push(e.data); };
    mediaRecorder.onstop = () => {
      stream.getTracks().forEach(t => t.stop()); const fr = new FileReader();
      fr.onload = async ev => { const up = await api('POST', '/api/upload', { dataUrl: ev.target.result, fileName: 'voice.webm' }); await api('POST', `/api/chats/${activeChatId}/messages`, { type: 'voice', mediaUrl: up.url }); };
      fr.readAsDataURL(new Blob(recordedChunks, { type: 'audio/webm' }));
    };
    mediaRecorder.start(); btn.classList.add('recording'); showToast('Запись... Нажмите 🎤 чтобы отправить');
  } catch { showToast('Нет доступа к микрофону'); }
}
function toggleStickers() {
  const tray = $('sticker-tray'); tray.classList.toggle('hidden');
  if (!tray.innerHTML) tray.innerHTML = STICKERS.map(s => `<button class="t-btn" style="font-size:26px;" onclick="api('POST','/api/chats/'+activeChatId+'/messages',{type:'text',text:'${s}'});$('sticker-tray').classList.add('hidden');">${s}</button>`).join('');
}
function onMsgClick(mid) {
  if (selectedMsgIds.size > 0) return toggleSelectMsg(mid);
  const m = chats.find(x => x.id === activeChatId)?.messages.find(x => x.id === mid); if (!m) return;
  const grouped = !separator && list[i-1]?.senderId === m.senderId && list[i-1]?.type !== 'system';
    const isOut = m.senderId === currentUser.id;
  openModal(`<div style="display:flex;justify-content:space-around;font-size:24px;margin-bottom:14px;">${REACTS.map(r=>`<span style="cursor:pointer" onclick="reactMsg('${mid}','${r}');closeModal();">${r}</span>`).join('')}</div><button class="btn2" style="margin-bottom:6px;" onclick="replyMsg('${mid}')">↩️ Ответить</button><button class="btn2" style="margin-bottom:6px;" onclick="copyMsg('${mid}')">📋 Копировать</button><button class="btn2" style="margin-bottom:6px;" onclick="pinMsg('${mid}')">📌 Закрепить</button><button class="btn2" style="margin-bottom:6px;" onclick="closeModal();toggleSelectMsg('${mid}')">☑️ Выбрать</button>${isOut&&m.text?`<button class="btn2" style="margin-bottom:6px;" onclick="editMsgPrompt('${mid}')">✏️ Изменить</button>`:''}<button class="btn2" style="color:var(--red);margin-bottom:6px;" onclick="delMsg('${mid}',false)">🗑️ Удалить у себя</button>${isOut?`<button class="btn2" style="color:var(--red);" onclick="delMsg('${mid}',true)">🗑️ Удалить у всех</button>`:''}`);
}
async function reactMsg(mid, emoji) { await api('POST', `/api/chats/${activeChatId}/messages/${mid}/react`, { emoji }); }
function replyMsg(mid) { const m = chats.find(x => x.id === activeChatId).messages.find(x => x.id === mid); replyToId = mid; $('r-reply-txt').textContent = m.text || 'Медиа'; $('r-reply-bar').classList.remove('hidden'); closeModal(); }
function cancelReply() { replyToId = null; $('r-reply-bar').classList.add('hidden'); }
function copyMsg(mid) { navigator.clipboard?.writeText(chats.find(x => x.id === activeChatId).messages.find(x => x.id === mid)?.text || ''); closeModal(); showToast('Скопировано'); }
async function pinMsg(mid) { await api('POST', `/api/chats/${activeChatId}/pin`, { msgId: mid }); closeModal(); }
function editMsgPrompt(mid) { const m = chats.find(x => x.id === activeChatId).messages.find(x => x.id === mid); openModal(`<h3 style="margin-bottom:10px;">Редактировать</h3><div class="fg"><input id="em-i" class="tf" value="${esc(m.text)}"/></div><button class="btn1" onclick="saveEditMsg('${mid}')">Сохранить</button>`); }
async function saveEditMsg(mid) { await api('PATCH', `/api/chats/${activeChatId}/messages/${mid}`, { text: $('em-i').value }); closeModal(); }
async function delMsg(mid, forAll) { await api('DELETE', `/api/chats/${activeChatId}/messages/${mid}`, { forAll }); const c = chats.find(x => x.id === activeChatId); c.messages = c.messages.filter(m => m.id !== mid); closeModal(); renderMessages(); renderChats(); }
function toggleSelectMsg(mid) { if (selectedMsgIds.has(mid)) selectedMsgIds.delete(mid); else selectedMsgIds.add(mid); $('r-select-bar').classList.toggle('hidden', selectedMsgIds.size === 0); $('r-select-count').textContent = `Выбрано: ${selectedMsgIds.size}`; renderMessages(); }
function clearSelection() { selectedMsgIds.clear(); $('r-select-bar').classList.add('hidden'); renderMessages(); }
function forwardSelected() { openModal(`<h3 style="margin-bottom:10px;">Переслать в чат</h3>` + chats.map(c => `<div class="c-row" onclick="doForward('${c.id}')"><span>${esc(c.title)}</span></div>`).join('')); }
async function doForward(tid) { const src = chats.find(x => x.id === activeChatId); for (const id of selectedMsgIds) { const m = src.messages.find(x => x.id === id); if (m) await api('POST', `/api/chats/${tid}/messages`, { type: m.type, text: m.text, mediaUrl: m.mediaUrl, fileName: m.fileName, forwardedFrom: src.title }); } clearSelection(); closeModal(); showToast('Переслано'); }
async function deleteSelected() { for (const id of selectedMsgIds) await api('DELETE', `/api/chats/${activeChatId}/messages/${id}`, { forAll: false }); const c = chats.find(x => x.id === activeChatId); c.messages = c.messages.filter(m => !selectedMsgIds.has(m.id)); clearSelection(); renderMessages(); renderChats(); }
function openChatSearch() { $('r-search-bar').classList.remove('hidden'); $('r-search-inp').focus(); }
function closeChatSearch() { $('r-search-bar').classList.add('hidden'); $('r-search-inp').value = ''; renderMessages(); }
function openChatOptions() { const c = chats.find(x => x.id === activeChatId); openModal(`<h3 style="margin-bottom:12px;">Настройки чата</h3><button class="btn2" style="margin-bottom:8px;" onclick="toggleChatPref('pinChat',${!c.pinned})">${c.pinned?'Открепить чат':'📌 Закрепить чат'}</button><button class="btn2" style="margin-bottom:8px;" onclick="toggleChatPref('mute',${!c.muted})">${c.muted?'🔔 Включить звук':'🔇 Без звука'}</button><button class="btn2" onclick="toggleChatPref('archive',${!c.archived})">${c.archived?'📤 Из архива':'📥 В архив'}</button>`); }
async function toggleChatPref(k, v) { const r = await api('PATCH', `/api/chats/${activeChatId}/prefs`, { [k]: v }); const i = chats.findIndex(x => x.id === activeChatId); if (i >= 0) chats[i] = r.chat; closeModal(); renderChats(); showToast('Обновлено'); }
function openActiveChatInfo() { const c = chats.find(x => x.id === activeChatId); if (c.type === 'dm' && c.peer) openPeerProfile(c.peer.id); else openModal(`<h3>${esc(c.title)}</h3><p class="muted" style="margin:6px 0 12px;">${esc(c.description||(c.type==='channel'?'Канал':'Группа'))}</p>${c.inviteCode?`<div class="card-blk" style="margin:0 0 10px;">Код: <b>${esc(c.inviteCode)}</b></div>`:''}${c.members.map(m=>`<div style="padding:6px 0;border-bottom:1px solid var(--div);">${esc(m.name)}</div>`).join('')}`); }

// ==================== КОНТАКТЫ, ПРОФИЛЬ ПОЛЬЗОВАТЕЛЯ, ПОИСК ====================
function renderContacts() {
  const q = ($('contacts-search')?.value || '').toLowerCase();
  const list = contacts.filter(u => (`${u.firstName} ${u.lastName} ${u.username} ${u.phone||''}`).toLowerCase().includes(q));
  $('contacts-list').innerHTML = list.length ? list.map(u => `<div class="c-row" onclick="openPeerProfile('${u.id}')"><div class="ava" style="background:${u.color||'#45c4cc'}">${u.avatar?`<img src="${esc(u.avatar)}">`:esc((u.firstName[0]||'U').toUpperCase())}${u.online?'<span class="online-dot"></span>':''}</div><div class="c-mid"><div class="c-title">${esc(u.firstName)} ${esc(u.lastName)} ${verifiedBadge(u)} ${premiumBadge(u)} ${ratingBadge(u)}</div><div class="c-sub">${esc(fmtLast(u))}</div></div></div>`).join('') : `<div style="text-align:center;color:var(--muted);padding:38px 20px;font-size:14px;">Контактов пока нет</div>`;
  $('blocked-section').classList.toggle('hidden', blockedUsers.length === 0);
  $('blocked-list').innerHTML = blockedUsers.map(u => `<div class="c-row" onclick="toggleBlockPeer('${u.id}')"><div class="ava" style="background:#555">${esc((u.firstName[0]||'U').toUpperCase())}</div><div class="c-mid"><div class="c-title">${esc(u.firstName)} ${esc(u.lastName)} ${verifiedBadge(u)} ${premiumBadge(u)} ${ratingBadge(u)}</div><div class="c-sub" style="color:var(--red);">Нажмите для разблокировки</div></div></div>`).join('');
}
function openAddContactModal() { openModal(`<h3 style="margin-bottom:12px;">Добавить контакт</h3><div class="fg"><input id="ac-q" class="tf" placeholder="Телефон или @username"/></div><button class="btn1" onclick="doAddContact()">Добавить</button>`); }
async function doAddContact() { try { await api('POST','/api/contacts',{query:$('ac-q').value}); closeModal(); await refreshAllData(); showToast('Контакт добавлен'); } catch(e){showToast(e.message);} }

async function openPeerProfile(uid) {
  if (uid === currentUser.id) { closeChat(); switchTab('profile'); return; }
  try {
    const res = await api('GET', `/api/users/${uid}`), u = res.user;
    const pos = ['top:16px;left:12px;','top:2px;left:48px;','bottom:10px;left:22px;','top:2px;right:48px;','top:16px;right:12px;','bottom:10px;right:22px;'];
    const orb = (u.gifts || []).filter(g => g.pinned && g.isNft).slice(0, 6).map((g, i) => `<div class="orb-gift" style="${pos[i]}">${giftImgHtml(g, 24)}</div>`).join('');
    const ava = u.avatar ? `<img src="${esc(u.avatar)}">` : esc((u.firstName[0] || 'U').toUpperCase());
    $('peer-profile-body').innerHTML = `
      <div class="p-hero"><div class="orbit-box">${orb}<div class="orbit-ava" style="background:${u.color||'#45c4cc'}">${ava}</div></div>
        <div class="profile-display-name">${esc(u.firstName)} ${esc(u.lastName)} ${verifiedBadge(u)} ${premiumBadge(u)} ${ratingBadge(u)}</div>
        <div class="muted" style="font-size:13px;margin-top:3px;">${esc(fmtLast(u))}</div>
      </div>
      <div class="p-actions">
        <button class="p-act" onclick="startDm('${u.id}')">${uiIcon('chat')}Написать</button>
        <button class="p-act" onclick="toggleContactPeer('${u.id}',${res.isContact})">${uiIcon(res.isContact?'close':'plus')}${res.isContact?'Удалить':'В контакты'}</button>
        <button class="p-act" onclick="openPeerGiftShop('${u.id}')">${uiIcon('gift')}Подарок</button>
      </div>
      ${res.channel?`<div class="card-blk"><div style="font-size:13px;font-weight:700;color:var(--cyan);margin-bottom:4px;">Канал • ${res.channel.subscribers} подп.</div><div style="font-weight:600;">${esc(res.channel.title)}</div></div>`:''}
      <div class="card-blk">
        ${u.phone?`<div class="info-item" onclick="copyTxt('${esc(u.phone)}')"><div class="info-v">${esc(u.phone)}</div><div class="info-l">Телефон</div></div>`:''}
        ${u.bio?`<div class="info-item"><div class="info-v">${esc(u.bio)}</div><div class="info-l">О себе</div></div>`:''}
        ${u.username?`<div class="info-item" onclick="copyTxt('${esc(u.username)}')"><div class="info-v">${esc(u.username)}</div><div class="info-l">Имя пользователя</div></div>`:''}
        ${u.birthday?`<div class="info-item"><div class="info-v">${esc(u.birthday)}</div><div class="info-l">День рождения</div></div>`:''}
      </div>
      ${res.sharedChats?.length?`<div class="card-blk"><div class="blk-hdr">Общие группы (${res.sharedChats.length})</div>${res.sharedChats.map(c=>`<div style="padding:6px 0;" onclick="closePeerProfile();openChat('${c.id}')">${esc(c.title)}</div>`).join('')}</div>`:''}
      <div class="sec-hdr">Подарки (${u.giftsHidden?'скрыты':u.gifts.length})</div>
      ${!u.giftsHidden && u.gifts.length ? `<div class="g-grid">${u.gifts.map(g=>`<div class="g-card" style="background:linear-gradient(155deg,${g.bg[0]},${g.bg[1]});">${g.isNft?`<div class="g-ribbon">#${g.num}</div>`:''}${giftImgHtml(g,60)}</div>`).join('')}</div>` : ''}
      <div class="card-blk" style="margin-top:8px;">
        <div class="set-row" onclick="toggleBlockPeer('${u.id}')"><span style="color:var(--red);font-weight:600;">${res.isBlocked?'Разблокировать':'Заблокировать пользователя'}</span></div>
        <div class="set-row" onclick="reportPeer('${u.id}')"><span style="color:var(--red);">Пожаловаться</span></div>
      </div>`;
    $('peer-profile-screen').classList.remove('hidden');
  } catch (e) { showToast(e.message); }
}
function closePeerProfile() { $('peer-profile-screen').classList.add('hidden'); }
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
  if (res.users.length) h += `<div class="sec-hdr">Люди</div>` + res.users.map(u => `<div class="c-row" onclick="closeGlobalSearch();openPeerProfile('${u.id}')"><div class="ava sm" style="background:${u.color}">${esc(u.firstName[0])}</div><div class="c-mid"><div class="c-title">${esc(u.firstName)} ${esc(u.lastName)} ${verifiedBadge(u)} ${premiumBadge(u)} ${ratingBadge(u)}</div><div class="c-sub">${esc(u.username)}</div></div></div>`).join('');
  if (res.chats.length) h += `<div class="sec-hdr">Чаты и каналы</div>` + res.chats.map(c => `<div class="c-row" onclick="closeGlobalSearch();joinOrOpen('${c.id}',${c.isMember})"><div class="ava sm" style="background:#45c4cc">${esc(c.title[0])}</div><div class="c-mid"><div class="c-title">${esc(c.title)}</div><div class="c-sub">${c.type} • ${c.membersCount} участн.</div></div></div>`).join('');
  if (res.messages.length) h += `<div class="sec-hdr">Сообщения</div>` + res.messages.map(m => `<div class="c-row" onclick="closeGlobalSearch();openChat('${m.chatId}')"><div class="c-mid"><div class="c-title">${esc(m.chatTitle)}</div><div class="c-sub">${esc(m.text)}</div></div></div>`).join('');
  $('gs-results').innerHTML = h || `<div class="muted" style="text-align:center;padding:30px;">Ничего не найдено</div>`;
}
async function joinOrOpen(cid, isM) { if (!isM) await api('POST', `/api/chats/${cid}/join`, {}); await refreshAllData(); openChat(cid); }

// ==================== НАСТРОЙКИ, СВОЙ ПРОФИЛЬ И ПРИВАТНОСТЬ ====================
function renderSettings() {
  const u = currentUser, ava = u.avatar ? `<img src="${esc(u.avatar)}">` : esc((u.firstName[0]||'C').toUpperCase());
  $('set-hero').innerHTML = `<div style="position:relative;margin-bottom:10px;cursor:pointer;" onclick="$('quick-ava-file').click()"><div class="ava lg" style="background:${u.color}">${ava}</div><div class="cam-badge">${uiIcon('camera')}</div></div><div style="font-size:20px;font-weight:700;">${esc(u.firstName)} ${esc(u.lastName)} ${verifiedBadge(u)} ${premiumBadge(u)} ${ratingBadge(u)}</div><div class="muted" style="font-size:13px;margin-top:2px;">${esc(u.phone)}${u.username?' • '+esc(u.username):''}</div>`;
  $('set-stars').textContent = (u.stars || 0).toLocaleString('ru-RU'); $('set-ton').textContent = (u.ton || 0) + ' TON';
  $('prem-sub').textContent = u.premium ? 'Активен' : 'Особый статус и оформление';
  $('owner-blk').classList.toggle('hidden', !u.isAdmin);
}

function renderProfile() {
  const u = currentUser, ava = u.avatar ? `<img src="${esc(u.avatar)}">` : esc((u.firstName[0]||'C').toUpperCase());
  const pos = ['top:16px;left:12px;','top:2px;left:48px;','bottom:10px;left:22px;','top:2px;right:48px;','top:16px;right:12px;','bottom:10px;right:22px;'];
  const pinnedOrbit = myGifts.filter(g => g.pinned && g.isNft).slice(0, 6);
  $('profile-hero').innerHTML = `<div class="orbit-box">${pinnedOrbit.map((g,i)=>`<div class="orb-gift" style="${pos[i]}">${giftImgHtml(g,24)}</div>`).join('')}<div class="orbit-ava" style="background:${u.color}">${ava}</div></div><div class="profile-display-name">${esc(u.firstName)} ${esc(u.lastName)} ${verifiedBadge(u)} ${premiumBadge(u)} ${ratingBadge(u)}</div><div class="profile-presence">в сети</div><button class="profile-balance" onclick="openStarsModal()">★ ${(u.stars||0).toLocaleString('ru-RU')} <span>Звёзды</span> ›</button>`;
  $('profile-info-card').innerHTML = `<div class="info-item" onclick="copyTxt('${esc(u.phone)}')"><div class="info-v">${esc(u.phone)}</div><div class="info-l">Телефон</div></div>${u.bio?`<div class="info-item"><div class="info-v">${esc(u.bio)}</div><div class="info-l">О себе</div></div>`:''}${u.username?`<div class="info-item" onclick="copyTxt('${esc(u.username)}')"><div class="info-v">${esc(u.username)}</div><div class="info-l">Имя пользователя</div></div>`:''}${u.birthday?`<div class="info-item"><div class="info-v">${esc(u.birthday)}</div><div class="info-l">День рождения</div></div>`:''}${u.address?`<div class="info-item"><div class="info-v">${esc(u.address)}</div><div class="info-l">Адрес</div></div>`:''}`;
  $('tab-gifts-mini').innerHTML = pinnedOrbit.slice(0, 3).map(g => giftImgHtml(g, 14)).join('');
  const sorted = [...myGifts].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
  $('profile-gifts-grid').innerHTML = sorted.length ? sorted.map(g => `<div class="g-card" style="background:linear-gradient(155deg,${g.bg[0]},${g.bg[1]});" onclick="viewMyGift('${g.uid}')"><div class="g-card-pat"></div>${g.pinned?'<div class="g-pin">'+uiIcon('pin')+'</div>':''}${g.forSale?'<div class="g-ribbon sale">продаётся</div>':(g.isNft?`<div class="g-ribbon">#${g.num}</div>`:'')}${giftImgHtml(g,62)}${g.forSale?`<div class="g-price-pill">★ ${g.salePrice}</div>`:''}</div>`).join('') : `<div style="grid-column:span 3;text-align:center;color:var(--muted);padding:26px;">Подарков пока нет</div>`;
  const saved = stories.filter(s => s.userId === u.id && s.savedToProfile);
  $('saved-stories-grid').innerHTML = saved.length ? saved.map(s => `<div class="g-card" style="padding:8px;font-size:12px;">${esc(s.text||'История')}</div>`).join('') : `<div style="grid-column:span 3;text-align:center;color:var(--muted);padding:26px;">Сохранённых историй нет</div>`;
}

function setProfileTab(t) { $('p-tab-posts').classList.toggle('hidden', t !== 'posts'); $('p-tab-gifts').classList.toggle('hidden', t !== 'gifts'); $('ps-posts').classList.toggle('active', t === 'posts'); $('ps-gifts').classList.toggle('active', t === 'gifts'); }
function copyTxt(t) { navigator.clipboard?.writeText(t); showToast('Скопировано: ' + t); }
function quickAvatarChange(inp) { uploadAvatarFile(inp, null, null, async url => { const r = await api('PATCH','/api/profile',{avatar:url}); currentUser = r.user; renderAll(); showToast('Фото обновлено'); }); }

function openEditProfile() {
  const u = currentUser; editAva = u.avatar;
  openModal(`<h3 style="margin-bottom:14px;">Изменить профиль</h3><div class="ava-up" onclick="$('ep-f').click()"><img id="ep-p" src="${esc(u.avatar||'')}" class="${u.avatar?'':'hidden'}"/><span id="ep-ph" class="ava-ph ${u.avatar?'hidden':''}">${uiIcon('camera')}<br>Фото</span></div><input id="ep-f" type="file" accept="image/*" class="hidden" onchange="uploadAvatarFile(this,'ep-p','ep-ph',v=>editAva=v)"/><div class="fg"><input id="ep-fn" class="tf" placeholder="Имя" value="${esc(u.firstName)}"/><input id="ep-ln" class="tf" placeholder="Фамилия" value="${esc(u.lastName)}"/><input id="ep-un" class="tf" placeholder="@username" value="${esc(u.username)}"/><input id="ep-bio" class="tf" placeholder="О себе" value="${esc(u.bio)}"/><input id="ep-bd" class="tf" placeholder="День рождения" value="${esc(u.birthday)}"/><input id="ep-ad" class="tf" placeholder="Адрес" value="${esc(u.address)}"/></div><button class="btn1" onclick="saveProfile()">Сохранить</button>`);
}
async function saveProfile() {
  try {
    const r = await api('PATCH', '/api/profile', { firstName: $('ep-fn').value, lastName: $('ep-ln').value, username: $('ep-un').value, bio: $('ep-bio').value, birthday: $('ep-bd').value, address: $('ep-ad').value, avatar: editAva });
    currentUser = r.user; closeModal(); renderAll(); showToast('Сохранено');
  } catch (e) { showToast(e.message); }
}

function openChatAppearanceModal() {
  const s = currentUser.settings || {};
  openModal(`<h3 style="margin-bottom:12px;">Оформление</h3><div class="fg"><select id="ap-th" class="tf"><option value="dark" ${s.theme!=='light'?'selected':''}>Тёмная тема</option><option value="light" ${s.theme==='light'?'selected':''}>Светлая тема</option></select><select id="ap-fs" class="tf"><option value="14" ${s.fontSize===14?'selected':''}>Текст 14px</option><option value="15" ${!s.fontSize||s.fontSize===15?'selected':''}>Текст 15px</option><option value="17" ${s.fontSize===17?'selected':''}>Текст 17px</option></select></div><button class="btn1" onclick="saveAppearance()">Применить</button>`);
}
async function saveAppearance() {
  const r = await api('PATCH', '/api/profile/settings', { theme: $('ap-th').value, fontSize: parseInt($('ap-fs').value, 10) });
  currentUser.settings = r.settings; applySettings(); closeModal(); showToast('Оформление обновлено');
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

async function openSessionsModal() {
  try {
    const r = await api('GET', '/api/auth/sessions');
    openModal(`<h3 style="margin-bottom:12px;">Устройства</h3>` + r.sessions.map(s => `<div class="card-blk" style="margin:0 0 8px;"><b>${s.current?'Текущее устройство':'Сессия'}</b><div class="muted" style="font-size:12px;">${esc(s.device)} • ${fmtTime(s.lastActive)}</div>${s.current || !/^[a-f0-9]{24}$/.test(s.id) ? '' : `<button class="btn2" onclick="revokeSession('${s.id}')">Завершить сессию</button>`}</div>`).join(''));
  } catch(e) { showToast(e.message); }
}
async function revokeSession(id) {
  try { await api('DELETE', '/api/auth/sessions/' + encodeURIComponent(id)); await openSessionsModal(); showToast('Сессия завершена'); }
  catch(e) { showToast(e.message); }
}
function openSettingsMoreMenu() { openModal(`<button class="btn2" style="color:var(--red);" onclick="closeModal();logout()">Выйти из аккаунта</button>`); }
function openQrModal() { openModal(`<div style="text-align:center;padding:16px 0;"><div class="cw-logo" style="margin:0 auto 12px;">C</div><h3>${esc(currentUser.firstName)} ${esc(currentUser.lastName)}</h3><p class="muted" style="margin:6px 0 14px;">${esc(currentUser.username || currentUser.phone)}</p><button class="btn2" onclick="copyTxt('${esc(currentUser.username||currentUser.id)}')">Копировать ссылку</button></div>`); }
function openAboutModal() { openModal(`<div style="text-align:center;padding:14px 0;"><div class="cw-logo">C</div><h3>CW-Gram v1.0</h3><p class="muted" style="margin-top:8px;font-size:13.5px;">Мессенджер в реальном времени с поддержкой чатов, каналов, историй, подарков и серверной авторизацией.</p></div>`); }

// ==================== ЗВЁЗДЫ, TON, PREMIUM, МАГАЗИН, МАРКЕТ ====================
const formatBalance = n => Number(n||0).toLocaleString('ru-RU');
const purchaseLink = (label) => `<a class="btn1 purchase-link" href="${SUPPORT_URL}" target="_blank" rel="noopener noreferrer">${uiIcon('chat')} ${label}</a>`;
function openStarsModal(filter = 'all') {
  const history = (currentUser.starHistory || []).filter(h => filter==='all' || (filter==='in' ? (h.delta ?? (String(h.amount).startsWith('+')?1:-1))>0 : (h.delta ?? (String(h.amount).startsWith('+')?1:-1))<0));
  const hist = history.map(h => {
    const incoming = h.delta>0 || String(h.amount).startsWith('+');
    return `<div class="history-row"><div class="history-icon ${incoming?'incoming':''}">${uiIcon(incoming?'wallet':'gift')}</div><div class="history-copy"><b>${esc(h.title)}</b><small>${h.at?esc(fmtDay(h.at))+' · '+fmtTime(h.at):''}</small></div><strong class="${incoming?'positive':''}">${esc(h.amount)}</strong></div>`;
  }).join('');
  openModal(`${modalHead('Мои звёзды')}<div class="wallet-hero"><div class="wallet-art">${uiIcon('star')}</div><p>Доступный баланс</p><div class="wallet-value">${formatBalance(currentUser.stars)} ${uiIcon('star')}</div><button class="btn1" onclick="openStarsBuy()">${uiIcon('plus')} Купить звёзды</button></div><div class="wallet-actions"><button class="btn2" onclick="openGiftShop()">${uiIcon('gift')} Подарки</button><button class="btn2" onclick="showRating(document.querySelector('#brand-rating .rating-badge'))">${uiIcon('chart')} Рейтинг</button></div><h4 class="sheet-section-title">История операций</h4><div class="seg">${[['all','Все'],['in','Пополнения'],['out','Расходы']].map(([key,title])=>`<button class="seg-b ${filter===key?'active':''}" onclick="openStarsModal('${key}')">${title}</button>`).join('')}</div><div class="history-list">${hist||'<p class="history-empty muted">Операций пока нет</p>'}</div>`,'screen');
}
function openStarsBuy(amount = 500) {
  openModal(`${modalHead('Купить звёзды','openStarsModal()')}<div class="purchase-intro"><div class="wallet-art">${uiIcon('star')}</div><h3>Пополнить баланс CW-Gram</h3><p class="muted">Выберите количество звёзд.</p></div><div class="purchase-options">${[50,100,250,500,1000,2500,5000].map(n=>`<button class="purchase-option ${n===amount?'chosen':''}" onclick="openStarsBuy(${n})">${uiIcon('star')} <b>${formatBalance(n)}</b><span>${n===amount?uiIcon('check'):''}</span></button>`).join('')}</div><div class="support-note"><b>Заказ: ${formatBalance(amount)} звёзд</b><p>Для покупки напишите в оригинальном Telegram: @cowinbog. Пополнение производится вручную.</p></div>${purchaseLink('Написать @cowinbog')}`,'screen');
}
function openTonModal() {
  openModal(`${modalHead('Баланс TON')}<div class="wallet-hero"><div class="wallet-art ton-art">${uiIcon('gem')}</div><div class="wallet-value">${formatBalance(currentUser.ton)} TON</div><p>Внутренний баланс CW-Gram, не блокчейн-кошелёк.</p></div>`,'screen');
}
function openPremiumModal() {
  openModal(`${modalHead('COWIN Aura')}<div class="aura-hero"><div class="aura-art">${uiIcon('aura')}</div><h2>COWIN Aura</h2><p>Особенный стиль вашего профиля</p><span class="aura-status">${currentUser.premium?uiIcon('check')+' Активен':'Не активен'}</span></div><div class="premium-feature"><span>${uiIcon('aura')}</span><div><b>Значок Aura</b><p>Выделяется рядом с именем в профилях, контактах и чатах.</p></div></div><div class="premium-feature"><span>${uiIcon('camera')}</span><div><b>Оформление Aura</b><p>Особая цветовая подсветка профиля.</p></div></div><div class="support-note"><b>${currentUser.premium?'Управление подпиской':'Подключить COWIN Aura'}</b><p>Для покупки или продления напишите в оригинальном Telegram: @cowinbog.</p></div>${purchaseLink('Написать @cowinbog')}`,'screen');
}

function openGiftShop(tab = 'regular', chatId = null) {
  const cp = chatId ? JSON.stringify(chatId) : 'null';
  const items = tab === 'regular' ? catalog.regular : tab === 'nft' ? catalog.nft : catalog.market;
  openModal(`
    <div class="shop-head"><div><h3>${chatId?'Отправить подарок':'Коллекция подарков'}</h3><p class="muted">Выберите подарок CW-Gram</p></div><span class="shop-balance">★ ${(currentUser.stars||0).toLocaleString('ru-RU')}</span></div>
    <div class="seg"><button class="seg-b ${tab==='regular'?'active':''}" onclick='openGiftShop("regular",${cp})'>Обычные</button><button class="seg-b ${tab==='nft'?'active':''}" onclick='openGiftShop("nft",${cp})'>Коллекция</button><button class="seg-b ${tab==='market'?'active':''}" onclick='openGiftShop("market",${cp})'>Маркет</button></div>
    <input class="tf shop-search" placeholder="Поиск подарков" aria-label="Поиск подарков" oninput="filterGiftShop(this.value)">
    <div class="g-grid shop-grid">${items.map(g=>`<button class="g-card shop-card" data-gift-name="${esc(g.name)}" data-gift-id="${esc(tab==='market'?g.uid:tab==='nft'?g.slug:g.id)}" onclick='confirmShopGift("${tab}",this.dataset.giftId,${cp})' style="background:linear-gradient(155deg,${g.bg[0]},${g.bg[1]});">${tab==='market'?'<span class="g-ribbon sale">Маркет</span>':''}${giftImgHtml({...g,isNft:tab==='nft'||g.isNft},68)}<span class="shop-name">${esc(g.name)} ${g.num?'#'+g.num:''}</span><span class="g-price-pill">★ ${tab==='market'?g.salePrice:g.stars}</span></button>`).join('') || '<p class="shop-empty muted">Подарков пока нет</p>'}</div><p id="shop-no-match" class="shop-empty muted hidden">Ничего не найдено</p>`);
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
  const command = tab==='market' ? `buyMarketLot("${g.uid}",${price})` : `buyShopGift("${tab}","${g.slug||g.id}",${cp})`;
  openModal(`<div class="gift-preview" style="background:linear-gradient(155deg,${g.bg[0]},${g.bg[1]})">${giftImgHtml({...g,isNft:tab==='nft'||g.isNft},130)}<h3>${esc(g.name)}</h3></div><p class="muted shop-confirm">Цена: ★ ${price.toLocaleString('ru-RU')} · Баланс: ★ ${(currentUser.stars||0).toLocaleString('ru-RU')}</p><button class="btn1" ${currentUser.stars<price?'disabled':''} onclick='${command};this.disabled=true'>${currentUser.stars<price?'Недостаточно звёзд':(chatId&&tab!=='market'?'Отправить':'Купить')} · ★ ${price}</button><button class="btn2 shop-back" onclick='openGiftShop("${tab}",${cp})'>Назад к подаркам</button>`);
}
async function buyShopGift(kind, idOrSlug, targetChatId) {
  try { await api('POST', '/api/gifts/buy', { kind, idOrSlug, targetChatId }); closeModal(); await refreshAllData(); showToast(targetChatId ? 'Подарок отправлен' : 'Подарок куплен'); } catch (e) { showToast(e.message); openGiftShop(kind,targetChatId); }
}
async function buyMarketLot(uid, expectedPrice) {
  try { await api('POST', `/api/gifts/${uid}/buy-market`, {expectedPrice}); closeModal(); await refreshAllData(); showToast('Лот куплен!'); } catch (e) { showToast(e.message); await refreshAllData().catch(()=>{}); openGiftShop('market'); }
}

function viewMyGift(uid) {
  const g = myGifts.find(x => x.uid === uid); if (!g) return;
  const tpl = !g.isNft && !g.forSale && catalog.regular.find(x=>x.id===g.regularId);
  openModal(`
    <div style="border-radius:16px;padding:18px;background:linear-gradient(155deg,${g.bg[0]},${g.bg[1]});text-align:center;margin-bottom:14px;">
      <div style="display:flex;justify-content:center;margin-bottom:8px;">${giftImgHtml(g,86)}</div>
      <div style="font-size:19px;font-weight:700;color:#fff;">${esc(g.name)} ${g.isNft?'#'+g.num:''}</div>
      ${g.isNft?`<div style="font-size:12px;color:rgba(255,255,255,0.8);margin-top:4px;">Модель: ${esc(g.model)} • Узор: ${esc(g.pattern)} • ${esc(g.rarity)}</div>`:''}
    </div>
    ${g.isNft?`<button class="btn1" style="margin-bottom:8px;" onclick="pinMyGift('${uid}')">${g.pinned?'Открепить от профиля':'Закрепить вокруг аватарки'}</button>`:''}
    <button class="btn2" style="margin-bottom:8px;" onclick="saleMyGiftPrompt('${uid}',${g.forSale})">${g.forSale?'Снять с продажи':'Выставить на маркет'}</button>
    <button class="btn2" onclick="sendMyGiftPrompt('${uid}')">${uiIcon('gift')} Подарить в чат</button>${tpl?`<button class="btn2 shop-back" onclick="confirmGiftConvert('${uid}',${Math.floor(tpl.stars*.8)})">${uiIcon('star')} Обменять на ${Math.floor(tpl.stars*.8)} звёзд</button>`: ''}`);
}
function confirmGiftConvert(uid,amount) { openModal(`<h3>Обменять подарок?</h3><p class="muted shop-confirm">Вы получите ${amount} звёзд, рейтинг уменьшится на ${amount} баллов. Подарок исчезнет из коллекции.</p><button class="btn1" onclick="this.disabled=true;convertGift('${uid}')">Обменять</button><button class="btn2 shop-back" onclick="viewMyGift('${uid}')">Отмена</button>`); }
async function convertGift(uid) { try { const r=await api('POST','/api/gifts/'+uid+'/convert'); closeModal(); await refreshAllData(); showToast('Получено '+r.amount+' звёзд'); } catch(e) { showToast(e.message); viewMyGift(uid); } }
async function pinMyGift(uid) { await api('POST', `/api/gifts/${uid}/pin`); closeModal(); await refreshAllData(); showToast('Обновлено'); }
function saleMyGiftPrompt(uid, onSale) {
  if (onSale) return api('POST', `/api/gifts/${uid}/sale`, {}).then(() => { closeModal(); refreshAllData(); showToast('Снято с продажи'); });
  openModal(`<h3 style="margin-bottom:10px;">Цена продажи (★)</h3><div class="fg"><input id="sl-p" class="tf" type="number" value="500"/></div><button class="btn1" onclick="doSale('${uid}')">Выставить</button>`);
}
async function doSale(uid) { await api('POST', `/api/gifts/${uid}/sale`, { price: $('sl-p').value }); closeModal(); await refreshAllData(); showToast('Выставлено на маркет'); }
function sendMyGiftPrompt(uid) { openModal(`<h3 style="margin-bottom:10px;">Выберите чат</h3>` + chats.map(c => `<div class="c-row" onclick="doSendGift('${uid}','${c.id}')"><span>${esc(c.title)}</span></div>`).join('')); }
async function doSendGift(uid, chatId) { await api('POST', `/api/gifts/${uid}/send`, { chatId }); closeModal(); await refreshAllData(); openChat(chatId); showToast('Отправлено'); }

// ==================== ЗВОНКИ ====================
function startVoiceCallFromRoom() {
  const c = chats.find(x => x.id === activeChatId); if (!c || !c.peer) return showToast('Позвонить можно в личном чате');
  callPeerId = c.peer.id; $('call-name').textContent = c.title; $('call-ava').style.background = c.color; $('call-ava').textContent = c.title[0];
  $('call-status').textContent = 'Вызов...'; $('call-overlay').classList.remove('hidden');
  ws?.send(JSON.stringify({ event: 'call:signal', payload: { toId: callPeerId, signal: 'offer', fromName: `${currentUser.firstName} ${currentUser.lastName}`.trim() } }));
}
function acceptCall(peerId, name) {
  callPeerId = peerId; $('call-name').textContent = name; $('call-ava').textContent = name[0];
  $('call-status').textContent = 'Разговор • 00:00'; $('call-overlay').classList.remove('hidden');
  ws?.send(JSON.stringify({ event: 'call:signal', payload: { toId: peerId, signal: 'accept' } }));
  startCallCounter();
}
function startCallCounter() { let s = 0; clearInterval(callTimer); callTimer = setInterval(() => { s++; $('call-status').textContent = `Разговор • ${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`; }, 1000); }
function toggleMuteCall() { callMuted = !callMuted; showToast(callMuted ? 'Микрофон выкл' : 'Микрофон вкл'); }
function endCall(remote = false) {
  clearInterval(callTimer); $('call-overlay').classList.add('hidden');
  if (!remote && callPeerId) {
    ws?.send(JSON.stringify({ event: 'call:signal', payload: { toId: callPeerId, signal: 'end' } }));
    api('POST', '/api/calls', { toId: callPeerId, peerName: $('call-name').textContent, duration: $('call-status').textContent }).catch(() => {});
  }
  callPeerId = null;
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
      <section class="admin-card"><h4>${uiIcon('wallet')} Балансы</h4><label for="as">Количество</label><input id="as" class="tf" type="number" value="500" min="1" placeholder="Количество звёзд / TON"><div class="admin-buttons"><button class="btn1" onclick="admGrant('stars')">Выдать звёзды</button><button class="btn2" onclick="admGrant('starsRefund')">Вернуть звёзды</button><button class="btn2" onclick="admGrant('ton')">Выдать TON</button></div></section>
      <section class="admin-card"><h4>${uiIcon('shield')} Статус аккаунта</h4><div class="admin-buttons"><button id="adm-verified" class="btn2" onclick="admGrant('verified')"></button><button id="adm-premium" class="btn2" onclick="admGrant('premium')"></button><button id="adm-ban" class="btn2 danger" onclick="admGrant('ban')">Блокировка</button></div></section>
      <section class="admin-card admin-rating"><h4>${uiIcon('chart')} Рейтинг профиля</h4><p id="adm-rating-current" class="muted"></p><label for="adm-rating-level">Уровень (от −${data.maxLevel} до ${data.maxLevel})</label><input id="adm-rating-level" class="tf" type="number" min="-${data.maxLevel}" max="${data.maxLevel}" step="1" inputmode="numeric"><button class="btn1" onclick="admSetRating('ratingLevel')">Выдать уровень</button><label for="adm-rating-points">Точные баллы</label><input id="adm-rating-points" class="tf" type="number" min="-${data.maxPoints}" max="${data.maxPoints}" step="1" inputmode="numeric"><button class="btn2" onclick="admSetRating('rating')">Установить баллы</button></section>
      <section class="admin-card"><h4>${uiIcon('gift')} Выдача подарков</h4><label for="an">Коллекционный</label><select id="an" class="tf">${nO}</select><input id="anum" class="tf" type="number" min="1" value="1" placeholder="Номер #"><button class="btn1" onclick="admGift('nft')">Выдать коллекционный</button><label for="ar">Обычный</label><select id="ar" class="tf">${rO}</select><button class="btn2" onclick="admGift('regular')">Выдать подарок</button></section>
      <section class="admin-card"><h4>${uiIcon('send')} Рассылка</h4><textarea id="acast" class="tf" placeholder="Сообщение во все чаты"></textarea><button class="btn2" onclick="admBroadcast()">Отправить рассылку</button></section>
      <section class="admin-card"><h4>Последние действия</h4>${data.audit.slice(0,12).map(a=>`<div class="audit-row"><span>${esc(a.details)}</span><small>${esc(fmtDay(a.createdAt))} · ${fmtTime(a.createdAt)}</small></div>`).join('')||'<p class="muted">Нет действий</p>'}</section>`,'admin');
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
  $('adm-user-info').innerHTML=u?`<div class="admin-user-summary">${verifiedBadge(u,false)} ${premiumBadge(u)} ${ratingBadge(u,false)} <strong>${formatBalance(u.stars)} звёзд · ${formatBalance(u.ton)} TON</strong></div>`:'<p class="muted">Пользователь не найден</p>';
  $('adm-verified').innerHTML=uiIcon('verified')+' '+(u?.verified?'Снять галочку':'Подтвердить');
  $('adm-premium').innerHTML=uiIcon('aura')+' '+(u?.premium?'Снять Aura':'Выдать Aura');
  $('adm-ban').textContent=u?.banned?'Разблокировать':'Заблокировать';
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

document.addEventListener('keydown', e => { if (e.key === '/' && currentUser && !['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName) && $('m-bg').classList.contains('hidden')) { e.preventDefault(); openGlobalSearch(); } if (e.key==='Escape') { if(!$('m-bg').classList.contains('hidden')) closeModal(); else if(!$('global-search-screen').classList.contains('hidden')) closeGlobalSearch(); } });
window.addEventListener('online', () => { if (token) { connectWS(); refreshAllData().catch(e => showToast(e.message)); } });
window.addEventListener('offline', () => { $('connection-state').classList.remove('hidden'); if (ws) ws.close(); });
if (token) bootApp().catch(e => showToast(e.message));
