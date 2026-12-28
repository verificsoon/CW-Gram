const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { ratingOf, parseRating, addRating, pointsForLevel, MAX_POINTS, maxLevel } = require('./rating');
const { parseCwNumber } = require('./phone');
const market = require('./market');
const registration = require('./telegram-registration');
const {resolveAccounts}=require('./account-switcher');
const botConfig=registration.config();
const webpush=require('./webpush');
const stage1=require('./stage1-rules');

const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'db.json');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// ==================== КАТАЛОГИ ПОДАРКОВ ====================
const REGULAR_GIFTS = [
  { id: 'heart', name: 'Сердце', stars: 15, emoji: '❤️', bg: ['#4a161b', '#1c1f22'] },
  { id: 'teddy', name: 'Мишка', stars: 15, emoji: '🧸', bg: ['#452710', '#1c1f22'] },
  { id: 'giftbox', name: 'Подарок', stars: 25, emoji: '🎁', bg: ['#571620', '#1c1f22'] },
  { id: 'rose', name: 'Роза', stars: 25, emoji: '🌹', bg: ['#4c1125', '#1c1f22'] },
  { id: 'cake', name: 'Торт', stars: 50, emoji: '🎂', bg: ['#52230f', '#1c1f22'] },
  { id: 'bouquet', name: 'Букет', stars: 50, emoji: '💐', bg: ['#441547', '#1c1f22'] },
  { id: 'rocket', name: 'Ракета', stars: 50, emoji: '🚀', bg: ['#162c59', '#1c1f22'] },
  { id: 'champagne', name: 'Шампанское', stars: 50, emoji: '🍾', bg: ['#283d0d', '#1c1f22'] },
  { id: 'trophy', name: 'Кубок', stars: 100, emoji: '🏆', bg: ['#4f330a', '#1c1f22'] },
  { id: 'ring', name: 'Кольцо', stars: 100, emoji: '💍', bg: ['#0e4152', '#1c1f22'] },
  { id: 'gem', name: 'Бриллиант', stars: 100, emoji: '💎', bg: ['#16326e', '#1c1f22'] }
];

const NFT_GIFTS = [
  { slug: 'plushpepe', name: 'Plush Pepe', sampleId: 1821, emoji: '🐸', supply: '2 861', floor: '6 796 TON', stars: 2500, bg: ['#1f4f38', '#10281d'] },
  { slug: 'heartlocket', name: 'Heart Locket', sampleId: 1387, emoji: '💝', supply: '1 973', floor: '1 528 TON', stars: 1800, bg: ['#244c6b', '#14293b'] },
  { slug: 'resistancedog', name: 'Resistance Dog', sampleId: 1, emoji: '🐶', supply: '14 929', floor: '525 TON', stars: 1200, bg: ['#1e3a8a', '#0b1536'] },
  { slug: 'durovscap', name: "Durov's Cap", sampleId: 986, emoji: '🧢', supply: '4 774', floor: '430 TON', stars: 1000, bg: ['#2b2d30', '#18191b'] },
  { slug: 'scaredcat', name: 'Scared Cat', sampleId: 15, emoji: '🙀', supply: '19 289', floor: '285 TON', stars: 850, bg: ['#5e3b17', '#2e1c0a'] },
  { slug: 'preciouspeach', name: 'Precious Peach', sampleId: 2744, emoji: '🍑', supply: '3 160', floor: '273 TON', stars: 800, bg: ['#6b2d18', '#30140a'] },
  { slug: 'heroichelmet', name: 'Heroic Helmet', sampleId: 1336, emoji: '🪖', supply: '3 794', floor: '187 TON', stars: 650, bg: ['#374151', '#111827'] },
  { slug: 'lootbag', name: 'Loot Bag', sampleId: 1, emoji: '💰', supply: '14 489', floor: '141 TON', stars: 550, bg: ['#3b4d1d', '#1b240d'] },
  { slug: 'astralshard', name: 'Astral Shard', sampleId: 1, emoji: '🔮', supply: '6 196', floor: '133 TON', stars: 500, bg: ['#3d2369', '#1e1036'] },
  { slug: 'swisswatch', name: 'Swiss Watch', sampleId: 5695, emoji: '⌚', supply: '29 323', floor: '64 TON', stars: 350, bg: ['#2c3747', '#141921'] },
  { slug: 'kissedfrog', name: 'Kissed Frog', sampleId: 1, emoji: '💋', supply: '14 278', floor: '53 TON', stars: 290, bg: ['#1a5933', '#0b2917'] },
  { slug: 'vintagecigar', name: 'Vintage Cigar', sampleId: 100, emoji: '🚬', supply: '24 000', floor: '28 TON', stars: 220, bg: ['#5c2918', '#29120a'] },
  { slug: 'signetring', name: 'Signet Ring', sampleId: 136, emoji: '💍', supply: '31 000', floor: '24 TON', stars: 200, bg: ['#691b1b', '#2e0c0c'] },
  { slug: 'electricskull', name: 'Electric Skull', sampleId: 177, emoji: '💀', supply: '22 000', floor: '22 TON', stars: 190, bg: ['#29285e', '#13122b'] },
  { slug: 'eternalrose', name: 'Eternal Rose', sampleId: 1, emoji: '🌹', supply: '35 000', floor: '19 TON', stars: 160, bg: ['#631830', '#290913'] },
  { slug: 'khabibspapakha', name: "Khabib's Papakha", sampleId: 1, emoji: '🐑', supply: '15 000', floor: '35 TON', stars: 260, bg: ['#57534e', '#1c1917'] },
  { slug: 'easteregg', name: 'Easter Egg', sampleId: 1, emoji: '🥚', supply: '173 176', floor: '5 TON', stars: 75, bg: ['#6b2143', '#2b0d1b'] },
  {"slug": "lolpop", "name": "Lol Pop", "sampleId": 1, "emoji": "🍭", "stars": 120, "bg": ["#a94e90", "#492b67"]},
  {"slug": "toybear", "name": "Toy Bear", "sampleId": 1, "emoji": "🧸", "stars": 160, "bg": ["#ae7548", "#45312a"]},
  {"slug": "jellybunny", "name": "Jelly Bunny", "sampleId": 1, "emoji": "🐰", "stars": 130, "bg": ["#5b87ae", "#27406d"]},
  {"slug": "candycane", "name": "Candy Cane", "sampleId": 1, "emoji": "🍬", "stars": 95, "bg": ["#a84354", "#512545"]},
  {"slug": "gingercookie", "name": "Ginger Cookie", "sampleId": 1, "emoji": "🍪", "stars": 100, "bg": ["#b67e4e", "#643722"]},
  {"slug": "snowglobe", "name": "Snow Globe", "sampleId": 1, "emoji": "❄️", "stars": 180, "bg": ["#629cb8", "#29416b"]},
  {"slug": "jinglebells", "name": "Jingle Bells", "sampleId": 1, "emoji": "🔔", "stars": 145, "bg": ["#bba460", "#5c4c31"]},
  {"slug": "lovecandle", "name": "Love Candle", "sampleId": 1, "emoji": "🕯️", "stars": 125, "bg": ["#c06482", "#663047"]},
  {"slug": "starnotepad", "name": "Star Notepad", "sampleId": 1, "emoji": "📒", "stars": 110, "bg": ["#7879c4", "#323a76"]},
  {"slug": "magicpotion", "name": "Magic Potion", "sampleId": 1, "emoji": "🧪", "stars": 210, "bg": ["#865eb5", "#41255a"]},
  {"slug": "crystalball", "name": "Crystal Ball", "sampleId": 1, "emoji": "🔮", "stars": 190, "bg": ["#637ac1", "#2c3968"]},
  {"slug": "jackinthebox", "name": "Jack-in-the-Box", "sampleId": 1, "emoji": "🎁", "stars": 165, "bg": ["#bc6f72", "#683b75"]},
  {"slug": "bdaycandle", "name": "Birthday Candle", "sampleId": 1, "emoji": "🎂", "stars": 90, "bg": ["#c78684", "#673b53"]},
  {"slug": "flyingbroom", "name": "Flying Broom", "sampleId": 1, "emoji": "🧹", "stars": 200, "bg": ["#ad8860", "#50373d"]},
  {"slug": "moussecake", "name": "Mousse Cake", "sampleId": 1, "emoji": "🍰", "stars": 115, "bg": ["#b9928a", "#613747"]},
  {"slug": "berrybox", "name": "Berry Box", "sampleId": 1, "emoji": "🍓", "stars": 115, "bg": ["#9b486b", "#3e3459"]},
  {"slug": "lightsword", "name": "Light Sword", "sampleId": 1, "emoji": "⚔️", "stars": 245, "bg": ["#547ac2", "#1b2b63"]},
  {"slug": "minioscar", "name": "Mini Oscar", "sampleId": 1, "emoji": "🏆", "stars": 225, "bg": ["#d7ad56", "#644c25"]},
  {"slug": "spicedwine", "name": "Spiced Wine", "sampleId": 1, "emoji": "🍷", "stars": 155, "bg": ["#ab546f", "#542538"]},
  {"slug": "snoopdogg", "name": "Snoop Dogg", "sampleId": 1, "emoji": "🐶", "stars": 260, "bg": ["#689d78", "#2b4c42"]}
];

const {expandCatalog}=require('./gift-catalog');
const expanded=expandCatalog(NFT_GIFTS,REGULAR_GIFTS);
NFT_GIFTS.splice(0,NFT_GIFTS.length,{slug:'cowin',name:'Cowin • Genesis',stars:5000,bg:['#123b35','#071716'],limit:100,supply:'100',sampleId:1,emoji:'✨'},...expanded.nft);
REGULAR_GIFTS.splice(0,REGULAR_GIFTS.length,...expanded.regular);
for(const gift of NFT_GIFTS){delete gift.floor;gift.limit ||= Number(String(gift.supply||'15000').replace(/\D/g,''))||15000;}
const NFT_MODELS = ['Spectrum', 'Obsidian', 'Crimson', 'Golden', 'Cyber', 'Emerald', 'Royal'];
const NFT_PATTERNS = ['Orbit', 'Lattice', 'Diamond', 'Crown', 'Lightning'];
const OWNER_NORM_PHONE = '+8888888888888';

// ==================== КРИПТОГРАФИЯ И БД ====================
function hashSecret(secret, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(secret), salt, 64).toString('hex');
  return { salt, hash };
}

function verifySecret(secret, salt, expectedHash) {
  const actual = crypto.scryptSync(String(secret), salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function normPhone(p) {
  const d = String(p || '').replace(/[^\d]/g, '');
  return d ? '+' + d : '';
}

function uid() {
  return crypto.randomUUID();
}


function createInitialDB() {
  const { OWNER_PASS, OWNER_CLOUD_PASS } = process.env;
  if (!OWNER_PASS || !OWNER_CLOUD_PASS || OWNER_PASS.length < 12 ||
      OWNER_CLOUD_PASS.length < 12 || OWNER_PASS === OWNER_CLOUD_PASS) {
    throw new Error('Initial owner setup requires two distinct strong secrets in the environment.');
  }
  const ownerPass = hashSecret(OWNER_PASS);
  const ownerCloud = hashSecret(OWNER_CLOUD_PASS);
  const ownerId = 'u_owner';

  const db = {
    users: {
      [ownerId]: {
        id: ownerId,
        phone: '+888 888 888-88-88',
        normPhone: OWNER_NORM_PHONE,
        firstName: 'CW',
        lastName: 'Owner',
        username: '',
        bio: '',
        birthday: '',
        address: '',
        avatar: null,
        color: '#45c4cc',
        passHash: ownerPass.hash,
        passSalt: ownerPass.salt,
        cloudHash: ownerCloud.hash,
        cloudSalt: ownerCloud.salt,
        role: 'admin',
        verified: true,
        premium: true,
        banned: false,
        stars: 0,
        ton: 0,
        starHistory: [],
        contacts: [],
        blocked: [],
        online: false,
        lastSeen: Date.now(),
        privacy: {
          phone: 'everybody', lastSeen: 'everybody', birthday: 'everybody',
          groups: 'everybody', messages: 'everybody', gifts: 'everybody'
        },
        settings: { theme: 'dark', fontSize: 15, language: 'ru', autoDownload: true, notifications: true }
      }
    },
    sessions: {},
    gifts: {},
    chats: {
      ['saved_' + ownerId]: {
        id: 'saved_' + ownerId, type: 'saved', title: 'Избранное', description: 'Облачное хранилище',
        avatar: null, color: '#0a84ff', isPublic: false, inviteCode: null,
        ownerId, admins: [ownerId], members: [ownerId],
        pinnedMessageId: null, mutedBy: [], archivedBy: [], pinnedBy: [ownerId],
        unreadCounts: {}, messages: []
      }
    },
    stories: [],
    calls: [],
    reports: [],
    adminAudit: []
  };

  return db;
}

const { Pool } = require('pg');

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL не задана в Environment');
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 15000
});

let db;
let saveQueue = Promise.resolve();

async function initDB() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS cwgram_state (
      id SMALLINT PRIMARY KEY,
      payload JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const result = await pool.query(
    'SELECT payload FROM cwgram_state WHERE id = 1'
  );

  if (result.rows.length) {
    db = result.rows[0].payload;
    if (typeof db === 'string') db = JSON.parse(db);
    console.log('Данные CW-Gram загружены из Neon');
  } else {
    let localData = null;

    if (fs.existsSync(DB_FILE)) {
      try {
        localData = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      } catch (err) {
        console.error('Не удалось прочитать локальную БД:', err.message);
      }
    }

    db = localData && localData.users
      ? localData
      : createInitialDB();

    await pool.query(
      `INSERT INTO cwgram_state (id, payload)
       VALUES (1, $1::jsonb)`,
      [JSON.stringify(db)]
    );

    console.log('Начальные данные сохранены в Neon');
  }

  if (!db || !db.users || !db.sessions || !db.chats) {
    throw new Error('Структура базы данных некорректна');
  }
  await pool.query('CREATE TABLE IF NOT EXISTS cwgram_media (name TEXT PRIMARY KEY, mime TEXT NOT NULL, content BYTEA NOT NULL)');
  db.webPushKeys ||= webpush.keypair();db.pushSubscriptions ||= {};
  db.minted ||= {};
  for(const g of Object.values(db.gifts||{})) if(g.isNft && g.slug) {
    const seen=db.minted[g.slug] ||= {}; if(Number.isSafeInteger(g.num)&&g.num>0)seen[g.num]=true;
  }
  for(const u of Object.values(db.users)) {
    if(u.kcoin===undefined){u.kcoin=Math.round(((Number(u.grm)||0)+(Number(u.ton)||0))*1e6)/1e6;u.coinHistory=u.kcoin?[{title:'Перенос прежних балансов',delta:u.kcoin,at:Date.now()}]:[];}
    u.coinPublic ??= u.privacy?.grm==='everybody';
  }
  await saveDB(true);
}

function saveDB(strict = false) {
  if (!db) return saveQueue;

  const snapshot = JSON.stringify(db);

  const pending = saveQueue
    .then(() => pool.query(
      `INSERT INTO cwgram_state (id, payload, updated_at)
       VALUES (1, $1::jsonb, NOW())
       ON CONFLICT (id) DO UPDATE
       SET payload = EXCLUDED.payload,
           updated_at = NOW()`,
      [snapshot]
    ));
  saveQueue = pending.catch(err => console.error('Ошибка сохранения Neon:', err.message));
  return strict ? pending : saveQueue;
}

// ==================== СЕРВЕР И WEBSOCKET ====================
const app = express();
app.disable('x-powered-by');
app.get('/healthz', (_req, res) => {
  res.set('Cache-Control', 'no-store').json({ ok: true, version: '1.0.0-market.1' });
});
app.get('/api/market/inventory', (_req,res) => {
  res.set({'Access-Control-Allow-Origin':'*','Cache-Control':'no-store'});
  if(!db)return res.status(503).json({error:'Сервер запускается'});
  res.json({version:1,items:market.inventory(db.users)});
});
app.use(express.json({ limit: '16mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(UPLOAD_DIR));
app.get('/uploads/:name',async(req,res)=>{
  if(!/^[a-zA-Z0-9_.-]{1,100}$/.test(req.params.name))return res.sendStatus(404);
  try{const r=await pool.query('SELECT mime,content FROM cwgram_media WHERE name=$1',[req.params.name]);if(!r.rows.length)return res.sendStatus(404);
    res.set({'Content-Type':r.rows[0].mime,'X-Content-Type-Options':'nosniff','Cache-Control':'private, max-age=86400'}).send(r.rows[0].content);
  }catch{res.sendStatus(503);}
});
app.use('/api',(_req,res,next)=>{res.set('Cache-Control','no-store');next();});
const attempts=new Map();
function limit(key,max,ms){const now=Date.now();let v=attempts.get(key);if(!v||v.until<now){v={count:0,until:now+ms};attempts.set(key,v);}return ++v.count<=max;}
const sweep=setInterval(()=>{const now=Date.now();for(const [k,v] of attempts)if(v.until<now)attempts.delete(k);},60000);sweep.unref();
app.set('trust proxy',1);
app.get('/api/auth/registration',(_req,res)=>res.json({enabled:botConfig.enabled,botUsername:botConfig.enabled?botConfig.username:null}));
app.post('/api/telegram/webhook',async(req,res)=>{
 if(!registration.authorized(req.get('x-telegram-bot-api-secret-token'),botConfig))return res.status(403).json({error:'Forbidden'});
 if(!db)return res.sendStatus(503);
 const message=req.body?.message;
 const reply=registration.issue(db,message,botConfig);
 if(!reply)return res.json({ok:true});
 try{await saveDB(true);}catch{return res.sendStatus(503);}
 res.json({method:'sendMessage',chat_id:message.chat.id,text:reply});
});
function sessionValid(s){return s&&Date.now()-(s.lastActive||s.createdAt||0)<30*86400000;}
function dmAllowed(a,b){return a&&b&&!a.banned&&!b.banned&&!a.deleted&&!b.deleted&&!a.blocked?.includes(b.id)&&!b.blocked?.includes(a.id)&&canSeePrivacy(b,a.id,'messages');}
function mintNumber(tpl,requested){
 const used=db.minted[tpl.slug] ||= {}; if(requested!==undefined&&requested!==null&&requested!==''){
 const n=Number(requested);if(!Number.isSafeInteger(n)||n<1||n>tpl.limit||used[n])return null;used[n]=true;return n;
 }
 if(Object.keys(used).length>=tpl.limit)return null;
 for(let n=1;n<=tpl.limit;n++)if(!used[n]){used[n]=true;return n;}return null;
}
function revokeAll(u){for(const [k,s] of Object.entries(db.pushSubscriptions||{}))if(s.userId===u.id)delete db.pushSubscriptions[k];for(const [t,s] of Object.entries(db.sessions))if(s.userId===u.id)delete db.sessions[t];for(const ws of socketsByUser.get(u.id)||[])ws.close(4001,'Session ended');}
function coinLog(u,delta,title){u.kcoin=Math.round(((u.kcoin||0)+delta)*1e6)/1e6;(u.coinHistory||=[]).unshift({title,delta,at:Date.now()});}


const server = http.createServer(app);
const wss = new WebSocket.Server({ server, maxPayload: 65536 });
const socketsByUser = new Map();

function pushToUser(userId, event, payload) {
  const set = socketsByUser.get(userId);
  if (!set) return;
  const msg = JSON.stringify({ event, payload });
  for (const ws of set) if (ws.readyState === WebSocket.OPEN) ws.send(msg);
}
function broadcastPresence(target) {
  if (!target) return;
  const viewers = new Set();
  for (const chat of Object.values(db.chats)) if (chat.members.includes(target.id)) for (const id of chat.members) if (id !== target.id) viewers.add(id);
  for (const id of target.contacts || []) viewers.add(id);
  for (const viewer of Object.values(db.users)) if ((viewer.contacts || []).includes(target.id)) viewers.add(viewer.id);
  for (const viewerId of viewers) { const viewer=db.users[viewerId]; if(!viewer)continue; const visible=stage1.canSeePrivacy(target,viewer,'lastSeen'); pushToUser(viewerId,'presence',{userId:target.id,online:visible?!!target.online:false,lastSeen:visible?target.lastSeen||null:null}); }
}

function pushToChat(chat, event, payload, excludeUserId = null) {
  if(event==='message:new')for(const id of chat.members){
    if(id===payload.message?.senderId||id===excludeUserId||chat.mutedBy?.includes(id)||db.users[id]?.settings?.notifications===false||db.users[id]?.banned||db.users[id]?.deleted)continue;
    if(socketsByUser.get(id)?.size)continue;
    for(const [key,sub] of Object.entries(db.pushSubscriptions||{}))if(sub.userId===id&&sessionValid(db.sessions[sub.sessionToken])){
      webpush.send(db.webPushKeys,sub.subscription,{chatId:chat.id}).then(status=>{if([404,410].includes(status)){delete db.pushSubscriptions[key];saveDB();}}).catch(()=>{});
    }
  }
  for (const memberId of chat.members) {
    if (memberId !== excludeUserId) pushToUser(memberId, event, payload);
  }
}

function notifyRating(user) {
  const payload = { userId: user.id, rating: ratingOf(user), verified: !!user.verified, premium: !!user.premium, supporter:!!user.supporter };
  const viewers = new Set([user.id]);
  for (const id of user.contacts || []) viewers.add(id);
  for (const viewer of Object.values(db.users)) if ((viewer.contacts || []).includes(user.id)) viewers.add(viewer.id);
  for (const chat of Object.values(db.chats)) if (chat.type === 'dm' && chat.members.includes(user.id)) for (const id of chat.members) viewers.add(id);
  for (const id of viewers) pushToUser(id, 'rating:update', payload);
}

wss.on('connection', (ws, req) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const token = url.searchParams.get('token');
  const sess = token && db.sessions[token];
  if (!sessionValid(sess) || !db.users[sess.userId] || db.users[sess.userId].banned || db.users[sess.userId].deleted) {
    ws.close(4001, 'Unauthorized');
    return;
  }

  const userId = sess.userId;
  ws.sessionToken = token;
  if (!socketsByUser.has(userId)) socketsByUser.set(userId, new Set());
  socketsByUser.get(userId).add(ws);
  db.users[userId].online = true;
  db.users[userId].lastSeen = Date.now();
  saveDB();

  broadcastPresence(db.users[userId]);

  ws.on('message', raw => {
    try {
      if (!sessionValid(db.sessions[token]) || db.users[userId]?.banned || db.users[userId]?.deleted) return ws.close(4001, 'Session ended');
      const { event, payload } = JSON.parse(raw);
      if (event === 'typing' && payload?.chatId) {
        const chat = db.chats[payload.chatId];
        if (chat && chat.members.includes(userId)) {
          pushToChat(chat, 'typing', { chatId: chat.id, userId, isTyping: !!payload.isTyping }, userId);
        }
      }
      if (event === 'call:signal' && payload?.toId) {
        const from=db.users[userId],to=db.users[payload.toId];
        if(!dmAllowed(from,to)||from.frozen||to.frozen||!['offer','answer','ice','end','busy'].includes(payload.signal)||typeof payload.callId!=='string'||!limit('signal:'+userId,240,60000))return;
        if(!Object.values(db.chats).some(c=>c.type==='dm'&&c.members.includes(userId)&&c.members.includes(to.id)))return;
        pushToUser(to.id,'call:signal',{callId:payload.callId,signal:payload.signal,description:payload.description,candidate:payload.candidate,video:!!payload.video,fromId:userId,fromName:(from.firstName+' '+from.lastName).trim()});
      }
    } catch {}
  });

  ws.on('close', () => {
    const set = socketsByUser.get(userId);
    if (set) {
      set.delete(ws);
      if (set.size === 0) {
        socketsByUser.delete(userId);
        if (db.users[userId]) {
          db.users[userId].online = false;
          db.users[userId].lastSeen = Date.now();
          saveDB();
          broadcastPresence(db.users[userId]);
        }
      }
    }
  });
});

// ==================== MIDDLEWARE & ФИЛЬТРЫ ПРИВАТНОСТИ ====================
function requireAuth(req, res, next) {
  const hdr = req.headers.authorization || '';
  const token = hdr.startsWith('Bearer ') ? hdr.slice(7) : null;
  const sess = token && db.sessions[token];
  if (!sessionValid(sess) || !db.users[sess.userId]) return res.status(401).json({ error: 'Требуется авторизация' });
  const user = db.users[sess.userId];
  if (user.banned || user.deleted) return res.status(403).json({ error: 'Аккаунт заблокирован' });
  const supportMessageRequest = req.method === 'POST' && /^\/api\/chats\/[^/]+\/messages$/.test(req.path);
  if(user.frozen && !['GET','HEAD'].includes(req.method) && !['/api/auth/logout','/api/auth/accounts'].includes(req.path) && !supportMessageRequest)return res.status(403).json({error:'Аккаунт заморожен. Поддержка: cowingram@gmail.com'});
  sess.lastActive = Date.now();
  req.user = user;
  req.token = token;
  next();
}

function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Доступ запрещён' });
  next();
}

function canSeePrivacy(target, viewerId, field) { return stage1.canSeePrivacy(target, db.users[viewerId], field); }

function sanitizeSelf(u) {
  return {
    id: u.id, phone: u.phone, firstName: u.firstName, lastName: u.lastName,
    username: u.username, marketPurchases: market.publicPurchases(u), bio: u.bio, birthday: u.birthday, address: u.address,
    avatar: u.avatar, color: u.color, isAdmin: u.role === 'admin',
    verified: u.verified, premium: u.premium, supporter:!!u.supporter, stars: u.stars, kcoin:u.kcoin||0, coinHistory:u.coinHistory||[], coinPublic:!!u.coinPublic, founder:u.founder||null, scam:!!u.scam, frozen:!!u.frozen, statusArt:u.premium?u.statusArt||null:null, banner:u.banner||null, winterHat:!!u.winterHat, profileChannelId:u.profileChannelId||null, rating: ratingOf(u),
    starHistory: u.starHistory || [], contacts: u.contacts || [], blocked: u.blocked || [],
    privacy: u.privacy, settings: u.settings, online: u.online, lastSeen: u.lastSeen
  };
}

function giftWasReceived(gift) { return stage1.giftWasReceived(gift, Object.values(db.chats)); }

function sanitizePublicUser(u, viewerId) {
  if(u.deleted)return {id:u.id,firstName:'Удалённый аккаунт',lastName:'',username:'',avatar:null,color:'#596773',gifts:[],giftsHidden:true,kcoin:null,online:false,lastSeen:null,rating:{points:0,level:0}};
  const showLast = canSeePrivacy(u, viewerId, 'lastSeen');
  const showGifts = canSeePrivacy(u, viewerId, 'gifts');
  const userGifts = showGifts ? Object.values(db.gifts).filter(g => g.ownerId === u.id).map(g => ({ ...g, receivedAsGift: giftWasReceived(g) })) : [];
  return {
    id: u.id,
    firstName: u.firstName,
    lastName: u.lastName,
    username: u.username,
    marketPurchases: market.publicPurchases(u,canSeePrivacy(u,viewerId,'phone')),
    bio: u.bio,
    avatar: u.avatar,
    color: u.color,
    verified: u.verified,
    premium: u.premium, supporter:!!u.supporter, banner:u.banner||null, winterHat:!!u.winterHat, kcoin: u.coinPublic||u.id===viewerId ? (u.kcoin||0):null, founder:u.founder||null, scam:!!u.scam, frozen:!!u.frozen, statusArt:u.premium?u.statusArt||null:null,
    rating: ratingOf(u),
    phone: canSeePrivacy(u, viewerId, 'phone') ? u.phone : null,
    birthday: canSeePrivacy(u, viewerId, 'birthday') ? u.birthday : null,
    address: u.address,
    online: showLast ? u.online : false,
    lastSeen: showLast ? u.lastSeen : null,
    giftsHidden: !showGifts,
    gifts: userGifts
  };
}

// ==================== АВТОРИЗАЦИЯ И СЕССИИ ====================
app.post('/api/auth/register', async (req, res) => {
  if(!limit('register:'+req.ip,15,3600000))return res.status(429).json({error:'Слишком много попыток регистрации'});
  if(!botConfig.enabled)return res.status(503).json({error:'Регистрация временно закрыта: бот ещё не подключён'});
  const { phone, firstName, lastName = '', username = '', bio = '', avatar = null, password, cloudPassword } = req.body;
  if([phone,firstName,lastName,username,bio,password,cloudPassword].some(v=>typeof v!=='string'))return res.status(400).json({error:'Заполните все обязательные поля'});
  if(!firstName.trim()||firstName.length>80||lastName.length>80||bio.length>500)return res.status(400).json({error:'Проверьте имя и описание профиля'});
  if(password.length<8||password.length>256)return res.status(400).json({error:'Основной пароль: от 8 до 256 символов'});
  if(cloudPassword.length<8||cloudPassword.length>256)return res.status(400).json({error:'Облачный пароль: от 8 до 256 символов'});
  if(password===cloudPassword)return res.status(400).json({error:'Облачный пароль должен отличаться от основного'});
  if(!validAvatar(avatar))return res.status(400).json({error:'Некорректное фото'});
  const cw = parseCwNumber(phone);
  if (!cw) return res.status(400).json({ error: 'Выберите номер CW-Gram: +888 12-345' });
  const norm = cw.norm;
  if (!firstName?.trim() || !password || !cloudPassword) {
    return res.status(400).json({ error: 'Заполните номер, имя, пароль и облачный пароль' });
  }
  const phoneError = market.phoneError(db.users,cw);
  if(phoneError)return res.status(409).json({error:phoneError});
  const usernameError = market.usernameError(db.users,username);
  if(usernameError)return res.status(409).json({error:usernameError});
  const verified=registration.verify(db,norm,req.body.code,botConfig);
  if(verified.error){saveDB();return res.status(verified.status).json({error:verified.error});}
  const cleanUser = market.usernameKey(username) ? '@'+String(username).trim().replace(/^@/,'') : '';

  const p = hashSecret(password);
  const c = hashSecret(cloudPassword);
  const id = 'u_' + uid().slice(0, 8);
  const user = {
    id, phone: cw.display, normPhone: norm, firstName: firstName.trim(), lastName: lastName.trim(),
    username: cleanUser, bio: bio.trim(), birthday: '', address: '', avatar, color: '#45c4cc',
    passHash: p.hash, passSalt: p.salt, cloudHash: c.hash, cloudSalt: c.salt,
    role: 'user', verified: false, premium: false, banned: false, stars: 0, ton: 0,
    starHistory: [], contacts: [], blocked: [], online: false, lastSeen: Date.now(),
    privacy: { phone: 'everybody', lastSeen: 'everybody', birthday: 'everybody', groups: 'everybody', messages: 'everybody', gifts: 'everybody' },
    settings: { theme: 'dark', fontSize: 15, language: 'ru', autoDownload: true, notifications: true }
  };
  user.kcoin=0;user.coinHistory=[];user.coinPublic=false;
  db.founderCount ||= 0;
  if(db.founderCount<100)user.founder=++db.founderCount;
  user.telegramId=verified.id;
  db.users[id] = user;
  registration.claim(db,verified.id,id);
  ensureBotChat(user.id,'cowin-verif');
  const help=ensureBotChat(user.id,'cw-support');
  botMessage(help,'Добро пожаловать в CW-Gram! Напишите сюда, если нужна помощь. Сообщения получает администрация. Никогда не сообщайте пароли.');

  db.chats['saved_' + id] = {
    id: 'saved_' + id, type: 'saved', title: 'Избранное', description: 'Облачное хранилище',
    avatar: null, color: '#0a84ff', isPublic: false, inviteCode: null,
    ownerId: id, admins: [id], members: [id], pinnedMessageId: null,
    mutedBy: [], archivedBy: [], pinnedBy: [id], unreadCounts: {}, messages: []
  };

  const token = crypto.randomBytes(32).toString('hex');
  db.sessions[token] = { userId: id, device: req.headers['user-agent']?.slice(0, 60) || 'Web', createdAt: Date.now(), lastActive: Date.now() };
  try{await saveDB(true);}catch{return res.status(503).json({error:"Сохранение не подтверждено. Попробуйте войти, прежде чем регистрироваться снова."});}
  res.json({ token, user: sanitizeSelf(user) });
});

app.post('/api/auth/login', (req, res) => {
  const { phone, password, cloudPassword } = req.body;
  const norm = normPhone(phone);
  if(!limit('login-ip:'+req.ip,40,600000)||!limit('login-phone:'+norm,10,600000))return res.status(429).json({error:'Слишком много попыток входа. Подождите 10 минут'});
  if(typeof password!=='string'||typeof cloudPassword!=='string'||password.length>256||cloudPassword.length>256)return res.status(401).json({error:'Неверные данные входа'});
  const user = Object.values(db.users).find(u => u.normPhone === norm);
  if (!user || user.deleted) return res.status(401).json({ error: 'Неверные данные входа' });
  if (user.banned) return res.status(403).json({ error: 'Аккаунт заблокирован' });
  if (!verifySecret(password || '', user.passSalt, user.passHash)) {
    return res.status(401).json({ error: 'Неверный пароль' });
  }
  if (!verifySecret(cloudPassword || '', user.cloudSalt, user.cloudHash)) {
    return res.status(401).json({ error: 'Неверный облачный пароль' });
  }
  const token = crypto.randomBytes(32).toString('hex');
  db.sessions[token] = { userId: user.id, device: req.headers['user-agent']?.slice(0, 60) || 'Web', createdAt: Date.now(), lastActive: Date.now() };
  saveDB();
  res.json({ token, user: sanitizeSelf(user) });
});

app.post('/api/auth/logout', requireAuth, (req, res) => {
  delete db.sessions[req.token];for(const [k,s] of Object.entries(db.pushSubscriptions||{}))if(s.sessionToken===req.token)delete db.pushSubscriptions[k];
  for (const ws of socketsByUser.get(req.user.id)||[]) if(ws.sessionToken===req.token) ws.close(4001,'Session ended');
  saveDB();
  res.json({ ok: true });
});

app.get('/api/push/key',requireAuth,(req,res)=>res.json({publicKey:db.webPushKeys.publicKey}));
app.post('/api/push/subscribe',requireAuth,(req,res)=>{
 const sub=req.body.subscription;if(!webpush.validSubscription(sub))return res.status(400).json({error:'Push-провайдер не поддерживается'});
 const key=crypto.createHash('sha256').update(sub.endpoint).digest('hex');
 if(!db.pushSubscriptions[key]&&Object.values(db.pushSubscriptions).filter(s=>s.userId===req.user.id).length>=8)return res.status(400).json({error:'До 8 устройств'});
 db.pushSubscriptions[key]={userId:req.user.id,sessionToken:req.token,subscription:sub};saveDB();res.json({ok:true});
});
app.delete('/api/push/subscribe',requireAuth,(req,res)=>{
 for(const [k,s] of Object.entries(db.pushSubscriptions))if(s.userId===req.user.id&&s.sessionToken===req.token)delete db.pushSubscriptions[k];saveDB();res.json({ok:true});
});
app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: sanitizeSelf(req.user) });
});

// Verify every saved session and Aura entitlement on the server. No login or registration bypass.
app.post('/api/auth/accounts',requireAuth,(req,res)=>{
 const result=resolveAccounts(db,req.token,req.body?.tokens,sessionValid);
 if(!result)return res.status(400).json({error:'Некорректный список аккаунтов'});
 res.json(result);
});

const sessionId = t => crypto.createHash('sha256').update(t).digest('hex').slice(0,24);
app.get('/api/auth/sessions', requireAuth, (req, res) => {
  const list = Object.entries(db.sessions)
    .filter(([, s]) => s.userId === req.user.id)
    .map(([t, s]) => ({ id: sessionId(t), current: t === req.token, device: s.device, createdAt:s.createdAt, lastActive: s.lastActive }));
  res.json({ sessions: list });
});

app.delete('/api/auth/sessions/:id', requireAuth, (req,res)=>{
  const pair=Object.entries(db.sessions).find(([t,session])=>session.userId===req.user.id && sessionId(t)===req.params.id);
  if(!pair)return res.status(404).json({error:'Сессия не найдена'});
  if(pair[0]===req.token)return res.status(400).json({error:'Текущая сессия завершается через выход из аккаунта'});
  delete db.sessions[pair[0]];
  for(const socket of socketsByUser.get(req.user.id)||[]) if(socket.sessionToken===pair[0]) socket.close(4001,'Session ended');
  saveDB();res.json({ok:true});
});

// ==================== ЗАГРУЗКА МЕДИАФАЙЛОВ ====================
app.post('/api/upload', requireAuth, async (req, res) => {
  if (!limit('upload:' + req.user.id, 30, 60000)) return res.status(429).json({ error: 'Слишком много загрузок. Подождите минуту.' });
  const { dataUrl, fileName = 'file' } = req.body;
  const m = String(dataUrl || '').match(/^data:([\w/+.-]+);base64,(.+)$/);
  if (!m) return res.status(400).json({ error: 'Некорректный формат файла' });
  const mime = m[1];
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 12 * 1024 * 1024) return res.status(413).json({ error: 'Файл больше 12 МБ' });
  const extMap = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm', 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'application/pdf': 'pdf' };
  const ext = extMap[mime];if(!ext)return res.status(400).json({error:'Тип файла не поддерживается'});
  const name = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
  try{await pool.query('INSERT INTO cwgram_media(name,mime,content) VALUES($1,$2,$3)',[name,mime,buf]);}catch{return res.status(503).json({error:'Хранилище недоступно'});}
  res.json({ url: `/uploads/${name}`, mime, fileName: path.basename(fileName) });
});

// ==================== ПРОФИЛЬ, ПРИВАТНОСТЬ, НАСТРОЙКИ ====================
app.patch('/api/profile', requireAuth, (req, res) => {
  const u = req.user;
  const { firstName, lastName, username, bio, birthday, address, avatar } = req.body;
  if([firstName,lastName,username,bio,birthday,address].some(v=>v!==undefined&&(typeof v!=='string'||v.length>500))||(avatar!==undefined&&!validAvatar(avatar)))return res.status(400).json({error:'Некорректные данные профиля'});
  if (username !== undefined) {
    const error=market.usernameError(db.users,username,u);
    if(error)return res.status(409).json({error});
    u.username=market.usernameKey(username)?'@'+username.trim().replace(/^@/,''):'';
  }
  if (firstName !== undefined && firstName.trim()) u.firstName = firstName.trim();
  if (lastName !== undefined) u.lastName = lastName.trim();
  if (bio !== undefined) u.bio = bio.trim();
  if (birthday !== undefined) u.birthday = birthday.trim();
  if (address !== undefined) u.address = address.trim();
  if (avatar !== undefined) u.avatar = avatar;
  saveDB();
  res.json({ user: sanitizeSelf(u) });
});

const validAvatar = v=>v===null||(typeof v==='string'&&(/^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v)&&v.length<=600000||/^\/uploads\/[a-zA-Z0-9_.-]{1,100}$/.test(v)));
const validBanner = value => value===null || (typeof value==='string' && (/^#[0-9a-f]{6}$/i.test(value) || /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value) && value.length<=600000));
app.patch('/api/profile/style',requireAuth,(req,res)=>{
  const u=req.user,{banner,winterHat,profileChannelId,showCoin,statusArt}=req.body;
  if(banner!==undefined && !validBanner(banner))return res.status(400).json({error:'Недопустимый фон'});
  if(winterHat!==undefined && typeof winterHat!=='boolean')return res.status(400).json({error:'Некорректная настройка'});
  if(profileChannelId!==undefined && profileChannelId!==null){const c=db.chats[profileChannelId];if(!c||c.type!=='channel'||c.ownerId!==u.id||!c.isPublic)return res.status(400).json({error:'Выберите свой публичный канал'});}
  if(banner!==undefined)u.banner=banner;
  if(winterHat!==undefined)u.winterHat=winterHat;
  if(profileChannelId!==undefined)u.profileChannelId=profileChannelId;
  if(typeof showCoin==='boolean')u.coinPublic=showCoin;
  if(statusArt!==undefined){if(statusArt!==null&&(!u.premium||!['star','butterfly','crown','fire','gem_stone','crescent_moon','sparkles'].includes(statusArt)))return res.status(400).json({error:'Статус доступен с Coin Aura'});u.statusArt=statusArt;}
  saveDB();res.json({user:sanitizeSelf(u)});
});
app.patch('/api/profile/security', requireAuth, async (req, res) => {
  const u=req.user,{currentPassword,newPassword,newCloudPassword,newPhone}=req.body;
  if(typeof currentPassword!=='string'||!verifySecret(currentPassword,u.passSalt,u.passHash))return res.status(401).json({error:'Текущий пароль неверен'});
  const passwordError=stage1.passwordChangeError(u,newPassword,newCloudPassword,verifySecret);if(passwordError)return res.status(400).json({error:passwordError});
  let nextPhone=null;
  if(newPhone!==undefined){nextPhone=parseCwNumber(newPhone);if(!nextPhone)return res.status(400).json({error:'Номер должен иметь формат +888 12-345'});if(registration.pending(db,nextPhone.norm))return res.status(409).json({error:"Номер ожидает регистрации"});const error=market.phoneError(db.users,nextPhone,u);if(error)return res.status(409).json({error});}
  const changingPassword=(typeof newPassword==='string'&&newPassword.length>0)||(typeof newCloudPassword==='string'&&newCloudPassword.length>0);
  const previous={passHash:u.passHash,passSalt:u.passSalt,cloudHash:u.cloudHash,cloudSalt:u.cloudSalt,phone:u.phone,normPhone:u.normPhone,sessions:{...db.sessions},pushSubscriptions:{...(db.pushSubscriptions||{})}};
  if(typeof newPassword==='string'&&newPassword.length){const p=hashSecret(newPassword);u.passHash=p.hash;u.passSalt=p.salt;}
  if(typeof newCloudPassword==='string'&&newCloudPassword.length){const c=hashSecret(newCloudPassword);u.cloudHash=c.hash;u.cloudSalt=c.salt;}
  if(nextPhone){u.phone=nextPhone.display;u.normPhone=nextPhone.norm;}
  const revoked=new Set();
  if(changingPassword){for(const [t,session] of Object.entries(db.sessions))if(session.userId===u.id&&t!==req.token){revoked.add(t);delete db.sessions[t];}for(const [k,sub] of Object.entries(db.pushSubscriptions||{}))if(revoked.has(sub.sessionToken))delete db.pushSubscriptions[k];}
  try{await saveDB(true);}catch{u.passHash=previous.passHash;u.passSalt=previous.passSalt;u.cloudHash=previous.cloudHash;u.cloudSalt=previous.cloudSalt;u.phone=previous.phone;u.normPhone=previous.normPhone;db.sessions=previous.sessions;db.pushSubscriptions=previous.pushSubscriptions;return res.status(503).json({error:'Не удалось сохранить изменения. Повторите попытку.'});}
  if(revoked.size)for(const socket of socketsByUser.get(u.id)||[])if(revoked.has(socket.sessionToken))socket.close(4001,'Password changed');
  res.json({user:sanitizeSelf(u)});
});

app.patch('/api/profile/privacy', requireAuth, (req, res) => {
  const allowed=['phone','lastSeen','birthday','groups','messages','gifts'];const updates=req.body||{};
  if(!updates||typeof updates!=='object'||Array.isArray(updates)||Object.keys(updates).some(k=>!allowed.includes(k))||Object.values(updates).some(v=>!['everybody','contacts','nobody'].includes(v)))return res.status(400).json({error:'Недопустимые настройки приватности'});
  Object.assign(req.user.privacy,updates);saveDB();broadcastPresence(req.user);res.json({privacy:req.user.privacy});
});

app.patch('/api/profile/settings', requireAuth, (req, res) => {
  const b=req.body||{},settings=req.user.settings||={};
  for(const key of ['notifications','autoDownload','snow'])if(typeof b[key]==='boolean')settings[key]=b[key];
  if(['dark','light','glass'].includes(b.theme))settings.theme=b.theme;
  if(['dawn','dusk','aurora','plain'].includes(b.wallpaper))settings.wallpaper=b.wallpaper;
  if([14,15,17].includes(b.fontSize))settings.fontSize=b.fontSize;
  saveDB();
  res.json({ settings: req.user.settings });
});

// ==================== ПОЛЬЗОВАТЕЛИ, КОНТАКТЫ, БЛОКИРОВКИ ====================
app.get('/api/users/:id', requireAuth, (req, res) => {
  const target = db.users[req.params.id];
  if (!target) return res.status(404).json({ error: 'Пользователь не найден' });
  const sharedChats = Object.values(db.chats)
    .filter(c => (c.type === 'group' || c.type === 'channel') && c.members.includes(req.user.id) && c.members.includes(target.id))
    .map(c => ({ id: c.id, title: c.title, type: c.type, membersCount: c.members.length }));
  const ownedChannel = Object.values(db.chats).find(c => c.type === 'channel' && c.ownerId === target.id && (c.isPublic || c.members.includes(req.user.id)) && (target.profileChannelId===undefined || target.profileChannelId===c.id));
  res.json({
    user: sanitizePublicUser(target, req.user.id),
    isContact: req.user.contacts.includes(target.id),
    isBlocked: req.user.blocked.includes(target.id),
    sharedChats,
    savedStories: db.stories.filter(s => s.userId === target.id && stage1.canViewStory(s,target,req.user,Date.now(),true)).map(s => ({...s,authorName:(target.firstName+' '+target.lastName).trim(),authorAvatar:target.avatar||null})),
    channel: ownedChannel ? { id: ownedChannel.id, title: ownedChannel.title, avatar:ownedChannel.avatar, color:ownedChannel.color, subscribers: ownedChannel.members.length, lastPost: ownedChannel.messages.filter(m=>!m.deletedForAll && !(m.deletedFor||[]).includes(req.user.id)).slice(-1)[0]?.text || '' } : null
  });
});

app.get('/api/contacts', requireAuth, (req, res) => {
  const contacts = req.user.contacts.map(id => db.users[id]).filter(Boolean).map(u => sanitizePublicUser(u, req.user.id));
  const blocked = req.user.blocked.map(id => db.users[id]).filter(Boolean).map(u => sanitizePublicUser(u, req.user.id));
  res.json({ contacts, blocked });
});

app.post('/api/contacts', requireAuth, (req, res) => {
  const { query } = req.body;
  const q = String(query || '').trim();
  const norm = normPhone(q);
  const found = Object.values(db.users).find(u =>
    u.id !== req.user.id && (u.id === q || (norm && u.normPhone === norm) || (market.usernameKey(q) && (market.usernameKey(u.username) === market.usernameKey(q) || market.ownedIds(u).some(p=>p.type==='username'&&p.value===market.usernameKey(q)))))
  );
  if (!found) return res.status(404).json({ error: 'Пользователь не найден в CW-Gram' });
  if (!req.user.contacts.includes(found.id)) req.user.contacts.push(found.id);
  saveDB(); broadcastPresence(req.user);
  res.json({ contact: sanitizePublicUser(found, req.user.id) });
});

app.delete('/api/contacts/:id', requireAuth, (req, res) => {
  req.user.contacts = req.user.contacts.filter(x => x !== req.params.id);
  saveDB(); broadcastPresence(req.user);
  res.json({ ok: true });
});

app.post('/api/users/:id/block', requireAuth, (req, res) => {
  const tid=req.params.id;if(tid===req.user.id||!Object.hasOwn(db.users,tid))return res.status(404).json({error:'Пользователь не найден'});
  if(req.user.blocked.includes(tid))req.user.blocked=req.user.blocked.filter(x=>x!==tid);else req.user.blocked.push(tid);
  saveDB();broadcastPresence(req.user);broadcastPresence(db.users[tid]);res.json({blocked:req.user.blocked.includes(tid)});
});

app.post('/api/users/:id/report', requireAuth, (req, res) => {
  if(!Object.hasOwn(db.users,req.params.id)||!limit('report:'+req.user.id,10,3600000))return res.status(400).json({error:'Жалоба недоступна'});
  db.reports.push({ id: uid(), fromId: req.user.id, targetId: req.params.id, reason: String(req.body.reason || 'Спам').slice(0,500), createdAt: Date.now() });
  saveDB();
  res.json({ ok: true });
});

// ==================== ГЛОБАЛЬНЫЙ ПОИСК ====================
app.get('/api/search', requireAuth, (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  if (!q) return res.json({ users: [], chats: [], messages: [] });
  const users = Object.values(db.users)
    .filter(u => u.id !== req.user.id && !u.banned && (`${u.firstName} ${u.lastName} ${u.username} ${market.ownedIds(u).filter(p=>p.type==='username').map(p=>'@'+p.value).join(' ')}`).toLowerCase().includes(q))
    .slice(0, 15)
    .map(u => sanitizePublicUser(u, req.user.id));

  const chats = Object.values(db.chats)
    .filter(c => (c.members.includes(req.user.id) || c.isPublic) && c.title.toLowerCase().includes(q))
    .slice(0, 15)
    .map(c => ({ id: c.id, type: c.type, title: c.title, membersCount: c.members.length, isMember: c.members.includes(req.user.id) }));

  const messages = [];
  for (const c of Object.values(db.chats)) {
    if (!c.members.includes(req.user.id)||c.hiddenBy?.includes(req.user.id)) continue;
    for (const m of c.messages) {
      if (!m.deletedForAll && !(m.deletedFor || []).includes(req.user.id) && m.createdAt>(c.clearedAt?.[req.user.id]||0) && (m.text || '').toLowerCase().includes(q)) {
        messages.push({ chatId: c.id, chatTitle: c.title, msgId: m.id, text: m.text, createdAt: m.createdAt });
        if (messages.length >= 25) break;
      }
    }
  }
  res.json({ users, chats, messages });
});

// ==================== ЧАТЫ, ГРУППЫ, КАНАЛЫ И СООБЩЕНИЯ ====================
function formatChatForUser(c, userId) {
  let title = c.botId==='cw-support'&&userId==='u_owner'&&c.ownerId!==userId?'Поддержка · '+(db.users[c.ownerId]?.firstName||'Пользователь'):c.title;
  let avatar = c.avatar;
  let color = c.color;
  let peer = null;
  if (c.type === 'dm') {
    const peerId = c.members.find(id => id !== userId) || userId;
    const p = db.users[peerId];
    if (p) {
      title = `${p.firstName} ${p.lastName}`.trim();
      avatar = p.avatar;
      color = p.color;
      peer = sanitizePublicUser(p, userId);
    }
  }
  const visibleMsgs = c.messages.filter(m => !m.deletedForAll && !(m.deletedFor || []).includes(userId) && m.createdAt>(c.clearedAt?.[userId]||0));
  return {
    id: c.id, type: c.type, title, description: c.description, avatar, color,
    isPublic: c.isPublic, inviteCode: c.inviteCode, ownerId: c.ownerId, admins: c.admins,
    members: stage1.canSeeChannelMembers(c,userId) ? c.members.map(id => db.users[id] ? { id, name: `${db.users[id].firstName} ${db.users[id].lastName}`.trim(), avatar: db.users[id].avatar } : null).filter(Boolean) : [],
    membersCount: c.members.length,
    peer, pinnedMessageId: c.pinnedMessageId, banner:c.banner||null, chatBackground:c.chatBackground||null, paidReactions:!!c.paidReactions, botId:c.botId||null, giveaway:c.giveaway||null,
    muted: (c.mutedBy || []).includes(userId),
    archived: (c.archivedBy || []).includes(userId),
    pinned: (c.pinnedBy || []).includes(userId),
    unread: c.unreadCounts?.[userId] || 0,
    messages: visibleMsgs
  };
}

const SYSTEM_BOT={id:'cowin-verif',name:'COWIN Verif',description:'Поддержка проекта CW-Gram',system:true};
const HELP_BOT={id:'cw-support',name:'Поддержка CW-Gram',description:'Связь с администрацией',system:true};
function getBot(id){return id===SYSTEM_BOT.id?SYSTEM_BOT:id===HELP_BOT.id?HELP_BOT:(db.bots||[]).find(b=>b.id===id);}
function ensureBotChat(userId,botId){
  const bot=getBot(botId);if(!bot)return null;
  let c=Object.values(db.chats).find(c=>c.type==='bot'&&c.botId===botId&&c.ownerId===userId);
  if(!c){c={id:'bot_'+uid(),type:'bot',botId,title:bot.name,description:bot.description,avatar:null,color:'#327482',isPublic:false,inviteCode:null,ownerId:userId,admins:[userId],members:[userId],pinnedMessageId:null,mutedBy:[],archivedBy:[],pinnedBy:[],unreadCounts:{},messages:[]};db.chats[c.id]=c;}
  if(botId===HELP_BOT.id&&userId!=='u_owner'&&!c.members.includes('u_owner'))c.members.push('u_owner');
  return c;
}
function botMessage(c,text,action){
  const message={id:uid(),senderId:'bot:'+c.botId,type:'text',text,botAction:action||null,reactions:{},readBy:[],views:1,createdAt:Date.now()};
  c.messages.push(message);pushToChat(c,'message:new',{chatId:c.id,message});return message;
}
app.get('/api/bots',requireAuth,(req,res)=>{res.json({bots:[SYSTEM_BOT,HELP_BOT,...(db.bots||[]).map(b=>({id:b.id,name:b.name,description:b.description,ownerId:b.ownerId,...(b.ownerId===req.user.id?{start:b.start,keyword:b.keyword,reply:b.reply,fallback:b.fallback}:{})}))]});});
app.post('/api/bots',requireAuth,(req,res)=>{
  const {name,description,start,keyword,reply,fallback,id}=req.body;
  if(typeof name!=='string'||!name.trim()||name.length>60||/cowin\s*verif|cw\s*gram\s*verif/i.test(name))return res.status(400).json({error:'Введите другое имя бота'});
  const data={name:name.trim(),description:String(description||'').slice(0,200),start:String(start||'Привет!').slice(0,1000),keyword:String(keyword||'').trim().slice(0,80),reply:String(reply||'').slice(0,1000),fallback:String(fallback||'Не понимаю команду.').slice(0,1000)};
  db.bots ||= [];
  let bot=id&&db.bots.find(b=>b.id===id&&b.ownerId===req.user.id);
  if(id&&!bot)return res.status(404).json({error:'Бот не найден'});
  if(!bot){if(db.bots.filter(b=>b.ownerId===req.user.id).length>=10)return res.status(400).json({error:'До 10 ботов на аккаунт'});bot={id:uid(),ownerId:req.user.id};db.bots.push(bot);}
  Object.assign(bot,data);
  for(const c of Object.values(db.chats))if(c.botId===bot.id){c.title=bot.name;c.description=bot.description;}
  saveDB();res.json({bot});
});
app.post('/api/bots/:id/open',requireAuth,(req,res)=>{
  const c=ensureBotChat(req.user.id,req.params.id);if(!c)return res.status(404).json({error:'Бот не найден'});
  saveDB();res.json({chat:formatChatForUser(c,req.user.id)});
});
app.post('/api/bots/:id/support',requireAuth,(req,res)=>{
  if(req.params.id!==SYSTEM_BOT.id)return res.status(404).json({error:'Бот не найден'});
  const c=ensureBotChat(req.user.id,SYSTEM_BOT.id),u=req.user;
  if(u.supporter)return res.json({user:sanitizeSelf(u),already:true});
  if(!c.messages.some(m=>m.botAction==='support'))return res.status(400).json({error:'Сначала нажмите Старт'});
  if(u.stars+5000>MAX_POINTS)return res.status(400).json({error:'Достигнут предел баланса'});
  u.supporter=true;u.stars+=5000;(u.starHistory||=[]).unshift({title:'Поддержка CW-Gram',amount:'+5000 ★',delta:5000,at:Date.now()});
  botMessage(c,'Спасибо за поддержку проекта! Начислено 5 000 звёзд. Значок поддержки появился в профиле.');
  saveDB();notifyRating(u);pushToUser(u.id,'user:update',sanitizeSelf(u));res.json({user:sanitizeSelf(u),already:false});
});

app.get('/api/chats', requireAuth, (req, res) => {
  if(req.user.role!=='admin'&&!Object.values(db.chats).some(c=>c.botId===HELP_BOT.id&&c.ownerId===req.user.id)){const c=ensureBotChat(req.user.id,HELP_BOT.id);botMessage(c,'Поддержка CW-Gram. Напишите нам, если нужна помощь.');saveDB();}
  const list = Object.values(db.chats)
    .filter(c => c.members.includes(req.user.id) && !c.hiddenBy?.includes(req.user.id))
    .map(c => formatChatForUser(c, req.user.id));
  res.json({ chats: list });
});

app.post('/api/chats/dm', requireAuth, (req, res) => {
  const peer = db.users[req.body.peerId];
  if (!peer || peer.id===req.user.id || peer.banned) return res.status(404).json({ error: 'Пользователь не найден' });
  if (!dmAllowed(req.user,peer)) {
    return res.status(403).json({ error: 'Пользователь ограничил получение сообщений' });
  }
  let chat = Object.values(db.chats).find(c => c.type === 'dm' && c.members.includes(req.user.id) && c.members.includes(peer.id));
  if (!chat) {
    chat = {
      id: 'dm_' + uid().slice(0, 8), type: 'dm', title: '', description: '', avatar: null, color: peer.color,
      isPublic: false, inviteCode: null, ownerId: req.user.id, admins: [req.user.id, peer.id],
      members: [req.user.id, peer.id], pinnedMessageId: null, mutedBy: [], archivedBy: [], pinnedBy: [], unreadCounts: {}, messages: []
    };
    db.chats[chat.id] = chat;
    saveDB();
    pushToUser(peer.id, 'chat:new', formatChatForUser(chat, peer.id));
  }
  chat.hiddenBy=(chat.hiddenBy||[]).filter(id=>id!==req.user.id);saveDB();
  res.json({ chat: formatChatForUser(chat, req.user.id) });
});

app.post('/api/chats/create', requireAuth, (req, res) => {
  const { type, title, description = '', isPublic = true, avatar = null, memberIds = [] } = req.body;
  if (!['group', 'channel'].includes(type) || !title?.trim()) {
    return res.status(400).json({ error: 'Укажите название' });
  }
  const members = Array.from(new Set([req.user.id, ...memberIds.filter(id => db.users[id] && canSeePrivacy(db.users[id], req.user.id, 'groups'))]));
  const chat = {
    id: `${type}_${uid().slice(0, 8)}`, type, title: title.trim(), description: description.trim(),
    avatar, color: '#45c4cc', isPublic: !!isPublic, inviteCode: crypto.randomBytes(5).toString('hex'),
    ownerId: req.user.id, admins: [req.user.id], members, pinnedMessageId: null,
    mutedBy: [], archivedBy: [], pinnedBy: [], unreadCounts: {},
    messages: [{ id: uid(), senderId: req.user.id, type: 'system', text: `${type === 'channel' ? 'Канал' : 'Группа'} «${title.trim()}» создан(а)`, reactions: {}, readBy: [req.user.id], views: 1, createdAt: Date.now() }]
  };
  db.chats[chat.id] = chat;
  saveDB();
  for(const id of chat.members)if(id!==req.user.id)pushToUser(id,'chat:new',formatChatForUser(chat,id));
  res.json({ chat: formatChatForUser(chat, req.user.id) });
});

app.post('/api/chats/:id/join', requireAuth, (req, res) => {
  const chat = db.chats[req.params.id] || Object.values(db.chats).find(c => c.inviteCode === req.params.id);
  if (!chat || !['group','channel'].includes(chat.type) || (!chat.isPublic && chat.inviteCode !== req.body.inviteCode)) {
    return res.status(404).json({ error: 'Чат недоступен' });
  }
  if (!chat.members.includes(req.user.id)) chat.members.push(req.user.id);
  saveDB();
  res.json({ chat: formatChatForUser(chat, req.user.id) });
});

app.patch('/api/chats/:id/prefs', requireAuth, (req, res) => {
  const chat = db.chats[req.params.id];
  if (!chat || !chat.members.includes(req.user.id)) return res.status(404).json({ error: 'Чат не найден' });
  const { mute, archive, pinChat } = req.body;
  const toggleArr = (arr, val) => val ? (arr.includes(req.user.id) ? arr : [...arr, req.user.id]) : arr.filter(x => x !== req.user.id);
  if (mute !== undefined) chat.mutedBy = toggleArr(chat.mutedBy || [], mute);
  if (archive !== undefined) chat.archivedBy = toggleArr(chat.archivedBy || [], archive);
  if (pinChat !== undefined) chat.pinnedBy = toggleArr(chat.pinnedBy || [], pinChat);
  saveDB();
  res.json({ chat: formatChatForUser(chat, req.user.id) });
});

app.delete('/api/chats/:id',requireAuth,(req,res)=>{
 const c=db.chats[req.params.id],id=req.user.id;
 if(!c||!c.members.includes(id))return res.status(404).json({error:'Чат не найден'});
 if((c.type==='channel'||c.type==='group')&&c.ownerId===id){if(req.body.confirm!==true)return res.status(400).json({error:c.type==='group'?'Подтвердите удаление группы':'Подтвердите удаление канала'});pushToChat(c,'chat:removed',{chatId:c.id});delete db.chats[c.id];if(c.type==='channel')for(const u of Object.values(db.users))if(u.profileChannelId===c.id)u.profileChannelId=null;}
 else if(['channel','group'].includes(c.type)){c.members=c.members.filter(x=>x!==id);c.admins=c.admins.filter(x=>x!==id);}
 else {c.hiddenBy=[...new Set([...(c.hiddenBy||[]),id])];(c.clearedAt||={})[id]=Date.now();c.unreadCounts[id]=0;}
 saveDB();res.json({ok:true});
});
function channelAdmin(req,res){const c=db.chats[req.params.id];if(!c||c.type!=='channel'||!c.admins.includes(req.user.id)){res.status(403).json({error:'Только администратор канала'});return null;}return c;}
app.patch('/api/chats/:id/channel',requireAuth,(req,res)=>{
  const c=channelAdmin(req,res);if(!c)return;
  const {title,description,banner,chatBackground,paidReactions}=req.body;
  if([banner,chatBackground].some(v=>v!==undefined&&!validBanner(v)))return res.status(400).json({error:'Некорректный фон'});
  if(typeof title==='string'&&title.trim())c.title=title.trim().slice(0,100);
  if(typeof description==='string')c.description=description.slice(0,1000);
  if(banner!==undefined)c.banner=banner;
  if(chatBackground!==undefined)c.chatBackground=chatBackground;
  if(typeof paidReactions==='boolean')c.paidReactions=paidReactions;
  saveDB();res.json({chat:formatChatForUser(c,req.user.id)});
});
app.post('/api/chats/:id/giveaway',requireAuth,(req,res)=>{
  const c=channelAdmin(req,res);if(!c)return;
  if(c.giveaway&&!c.giveaway.winnerId)return res.status(409).json({error:'Завершите текущий розыгрыш'});
  const prize=String(req.body.prize||'').trim().slice(0,200);if(!prize)return res.status(400).json({error:'Укажите приз'});
  c.giveaway={id:uid(),prize,createdAt:Date.now(),winnerId:null};saveDB();res.json({chat:formatChatForUser(c,req.user.id)});
});
app.post('/api/chats/:id/giveaway/draw',requireAuth,(req,res)=>{
  const c=channelAdmin(req,res);if(!c)return;
  if(!c.giveaway||c.giveaway.winnerId)return res.status(409).json({error:'Нет активного розыгрыша'});
  const ids=c.members.filter(id=>!c.admins.includes(id)&&db.users[id]&&!db.users[id].banned);
  if(!ids.length)return res.status(400).json({error:'Нет участников кроме администраторов'});
  const winner=db.users[ids[crypto.randomInt(ids.length)]];
  c.giveaway.winnerId=winner.id;c.giveaway.winnerName=winner.firstName+' '+winner.lastName;c.giveaway.finishedAt=Date.now();
  const msg={id:uid(),senderId:req.user.id,type:'system',text:'Розыгрыш: '+c.giveaway.prize+' · Победитель: '+c.giveaway.winnerName,reactions:{},readBy:[req.user.id],views:1,createdAt:Date.now()};
  c.messages.push(msg);for(const id of c.members)if(id!==req.user.id)c.unreadCounts[id]=(c.unreadCounts[id]||0)+1;
  saveDB();pushToChat(c,'message:new',{chatId:c.id,message:msg});res.json({chat:formatChatForUser(c,req.user.id)});
});
app.post('/api/chats/:id/messages/:mid/stars',requireAuth,(req,res)=>{
  const c=db.chats[req.params.id],m=c?.messages.find(m=>m.id===req.params.mid&&!m.deletedForAll&&!(m.deletedFor||[]).includes(req.user.id));
  if(!c||c.type!=='channel'||!c.paidReactions||!c.members.includes(req.user.id)||!m||m.type==='system')return res.status(400).json({error:'Платные реакции недоступны'});
  const recipient=db.users[c.ownerId],amount=parseRating(req.body.amount);
  if(!recipient||recipient.id===req.user.id||amount===null||amount<1||amount>1000||req.user.stars<amount||recipient.stars+amount>MAX_POINTS)return res.status(400).json({error:'Недопустимая сумма или недостаточный баланс'});
  req.user.stars-=amount;recipient.stars+=amount;addRating(req.user,amount);
  (req.user.starHistory||=[]).unshift({title:'Реакция: '+c.title,amount:'-'+amount+' ★',delta:-amount,at:Date.now()});
  (recipient.starHistory||=[]).unshift({title:'Реакция на канал: '+c.title,amount:'+'+amount+' ★',delta:amount,at:Date.now()});
  m.paidStars=(m.paidStars||0)+amount;saveDB();notifyRating(req.user);pushToUser(recipient.id,'user:update',sanitizeSelf(recipient));pushToChat(c,'message:stars',{chatId:c.id,msgId:m.id,paidStars:m.paidStars});
  res.json({paidStars:m.paidStars,stars:req.user.stars});
});
app.post('/api/chats/:id/read', requireAuth, (req, res) => {
  const chat = db.chats[req.params.id];
  if (!chat || !chat.members.includes(req.user.id)) return res.status(404).json({ error: 'Не найден' });
  chat.unreadCounts[req.user.id] = 0;
  for (const m of chat.messages) {
    if (!m.readBy.includes(req.user.id)) { m.readBy.push(req.user.id); m.views = (m.views || 0) + 1; }
  }
  saveDB();
  pushToChat(chat, 'message:read', { chatId: chat.id, userId: req.user.id }, req.user.id);
  res.json({ ok: true });
});

app.post('/api/chats/:id/forward', requireAuth, (req, res) => {
  const dest=db.chats[req.params.id],source=db.chats[req.body.sourceChatId],ids=req.body.messageIds;
  if(!dest||!source||!dest.members.includes(req.user.id)||!source.members.includes(req.user.id))return res.status(404).json({error:'Исходный или целевой чат не найден'});
  if(!Array.isArray(ids)||!ids.length||ids.length>100||ids.some(id=>typeof id!=='string'))return res.status(400).json({error:'Выберите от 1 до 100 сообщений'});
  if(!limit('forward:'+req.user.id,30,60000))return res.status(429).json({error:'Слишком много пересылок. Подождите минуту.'});
  if(dest.type==='channel'&&!dest.admins.includes(req.user.id))return res.status(403).json({error:'В канал могут пересылать только администраторы'});
  if(dest.type==='group'&&dest.membersCanSend===false&&!dest.admins.includes(req.user.id))return res.status(403).json({error:'Участникам запрещено отправлять сообщения в этой группе'});
  if(dest.type==='dm'){const peer=db.users[dest.members.find(id=>id!==req.user.id)];if(!dmAllowed(req.user,peer))return res.status(403).json({error:'Отправка недоступна'});}
  const forwarded=[];
  for(const id of ids){const original=source.messages.find(m=>m.id===id&&!m.deletedForAll&&!(m.deletedFor||[]).includes(req.user.id));if(!original||original.type==='system'||(dest.type==='bot'&&original.type!=='text'))continue;const copy={id:uid(),senderId:req.user.id,type:original.type,text:String(original.text||'').slice(0,12000),mediaUrl:original.mediaUrl||null,fileName:original.fileName||null,duration:original.duration||null,forwardedFrom:source.title,edited:false,deletedFor:[],deletedForAll:false,reactions:{},readBy:[req.user.id],views:1,createdAt:Date.now()};if(original.type==='gift'&&original.giftSnapshot)copy.giftSnapshot=structuredClone(original.giftSnapshot);dest.messages.push(copy);forwarded.push(copy);for(const memberId of dest.members)if(memberId!==req.user.id)dest.unreadCounts[memberId]=(dest.unreadCounts[memberId]||0)+1;}
  if(!forwarded.length)return res.status(400).json({error:'Нет доступных сообщений для пересылки'});
  dest.hiddenBy=[];saveDB();for(const message of forwarded)pushToChat(dest,'message:new',{chatId:dest.id,message});res.json({messages:forwarded,count:forwarded.length});
});

app.post('/api/chats/:id/messages', requireAuth, (req, res) => {
  const chat = db.chats[req.params.id];
  if (!chat || !chat.members.includes(req.user.id)) return res.status(404).json({ error: 'Чат не найден' });
  if(!stage1.canWriteWhenFrozen(req.user,chat))return res.status(403).json({error:'Аккаунт заморожен. Можно писать только в поддержку: cowingram@gmail.com'});
  if (chat.type === 'channel' && !chat.admins.includes(req.user.id)) return res.status(403).json({ error: 'Писать в канал могут только админы' });

  if(chat.type==='dm'){const peer=db.users[chat.members.find(id=>id!==req.user.id)];if(!dmAllowed(req.user,peer))return res.status(403).json({error:'Отправка недоступна'});}
  const { type = 'text', text = '', mediaUrl = null, fileName = null, duration = null, replyToId = null, forwardedFrom = null } = req.body;
  if(mediaUrl!==null&&(typeof mediaUrl!=='string'||!/^\/uploads\/[a-zA-Z0-9_.-]{1,100}$/.test(mediaUrl)))return res.status(400).json({error:'Некорректная ссылка на файл'});
  if(!limit('message:'+req.user.id,120,60000))return res.status(429).json({error:'Слишком много сообщений'});
  if(!['text','photo','video','circle','voice','file'].includes(type))return res.status(400).json({error:'Недопустимый тип сообщения'});
  if(chat.type==='bot'&&type!=='text')return res.status(400).json({error:'Бот принимает текст'});
  const msg = {
    id: uid(), senderId: req.user.id, type, text: String(text).slice(0,12000), mediaUrl, fileName, duration,
    replyToId, forwardedFrom, edited: false, deletedFor: [], deletedForAll: false,
    reactions: {}, readBy: [req.user.id], views: 1, createdAt: Date.now()
  };
  chat.messages.push(msg);chat.hiddenBy=[];
  for (const mid of chat.members) {
    if (mid !== req.user.id) chat.unreadCounts[mid] = (chat.unreadCounts[mid] || 0) + 1;
  }
  saveDB();
  pushToChat(chat, 'message:new', { chatId: chat.id, message: msg });
  if(chat.type==='bot'){
    const bot=getBot(chat.botId),input=String(text).trim().toLowerCase();
    if(chat.botId===HELP_BOT.id){ /* messages are delivered only to the support conversation members */ }
    else if(bot?.system)botMessage(chat,req.user.supporter?'Вы уже поддержали проект. Спасибо!':input==='/start'?'Нажмите кнопку ниже, чтобы поддержать CW-Gram и получить 5 000 внутренних звёзд.':'Отправьте /start, чтобы начать.',!req.user.supporter&&input==='/start'?'support':null);
    else if(bot)botMessage(chat,input==='/start'?bot.start:bot.keyword&&input===bot.keyword.toLowerCase()?bot.reply:bot.fallback);
    saveDB();
  }
  res.json({ message: msg });
});

app.patch('/api/chats/:id/messages/:mid', requireAuth, (req, res) => {
  const chat = db.chats[req.params.id];
  const msg = chat?.messages.find(m => m.id === req.params.mid);
  if (!msg || !chat.members.includes(req.user.id) || msg.senderId !== req.user.id) return res.status(403).json({ error: 'Нельзя редактировать' });
  const textError=stage1.messageEditError(req.body.text);if(textError)return res.status(400).json({error:textError});
  if(!limit('edit:'+req.user.id,30,60000))return res.status(429).json({error:'Слишком много изменений сообщений. Подождите минуту.'});
  msg.text = req.body.text;
  msg.edited = true;
  saveDB();
  pushToChat(chat, 'message:edit', { chatId: chat.id, message: msg });
  res.json({ message: msg });
});

app.delete('/api/chats/:id/messages/:mid', requireAuth, (req, res) => {
  const chat = db.chats[req.params.id];
  const msg = chat?.messages.find(m => m.id === req.params.mid);
  if (!msg || !chat.members.includes(req.user.id)) return res.status(404).json({ error: 'Не найдено' });
  const forAll = !!req.body.forAll && (msg.senderId === req.user.id || chat.admins.includes(req.user.id));
  if (forAll) msg.deletedForAll = true;
  else { msg.deletedFor = msg.deletedFor || []; msg.deletedFor.push(req.user.id); }
  saveDB();
  if (forAll) pushToChat(chat, 'message:delete', { chatId: chat.id, msgId: msg.id, forAll: true });
  res.json({ ok: true });
});

app.post('/api/chats/:id/messages/:mid/react', requireAuth, (req, res) => {
  const chat = db.chats[req.params.id];
  const msg = chat?.messages.find(m => m.id === req.params.mid);
  if (!msg || !chat.members.includes(req.user.id)) return res.status(404).json({ error: 'Не найдено' });
  const emoji = String(req.body.emoji || '❤️');
  if(!['👍','❤️','🔥','😂','⚡','🎉'].includes(emoji))return res.status(400).json({error:'Недоступная реакция'});
  msg.reactions[emoji] = msg.reactions[emoji] || [];
  if (msg.reactions[emoji].includes(req.user.id)) {
    msg.reactions[emoji] = msg.reactions[emoji].filter(id => id !== req.user.id);
    if (!msg.reactions[emoji].length) delete msg.reactions[emoji];
  } else {
    msg.reactions[emoji].push(req.user.id);
  }
  saveDB();
  pushToChat(chat, 'message:react', { chatId: chat.id, msgId: msg.id, reactions: msg.reactions });
  res.json({ reactions: msg.reactions });
});

app.post('/api/chats/:id/pin', requireAuth, (req, res) => {
  const chat = db.chats[req.params.id];
  if (!chat || !chat.members.includes(req.user.id)) return res.status(404).json({ error: 'Не найдено' });
  if(!stage1.canPinInChat(chat,req.user.id))return res.status(403).json({error:'Закреплять и откреплять в канале могут только администраторы'});
  chat.pinnedMessageId = req.body.msgId || null;
  saveDB();
  pushToChat(chat, 'chat:pin', { chatId: chat.id, pinnedMessageId: chat.pinnedMessageId });
  res.json({ pinnedMessageId: chat.pinnedMessageId });
});

// ==================== ИСТОРИИ (STORIES) ====================
app.get('/api/stories', requireAuth, (req, res) => {
  const now=Date.now();
  const active=db.stories.filter(s=>stage1.canViewStory(s,db.users[s.userId],req.user,now,false)).map(s=>{const author=db.users[s.userId];return {...s,authorName:author?(author.firstName+' '+author.lastName).trim():'User',authorAvatar:author?.avatar||null};});
  res.json({stories:active});
});
app.post('/api/stories', requireAuth, (req, res) => {
  const {type='text',text='',mediaUrl=null,privacy='everybody',savedToProfile=false}=req.body||{};
  if(!['text','photo','video'].includes(type))return res.status(400).json({error:'Недопустимый тип истории'});
  if(typeof text!=='string'||text.length>2000)return res.status(400).json({error:'Текст истории — максимум 2 000 символов'});
  if(!['everybody','contacts','nobody'].includes(privacy))return res.status(400).json({error:'Недопустимая приватность истории'});
  if(typeof savedToProfile!=='boolean')return res.status(400).json({error:'Некорректная настройка сохранения'});
  if(type==='text'&&!text.trim())return res.status(400).json({error:'Введите текст истории'});
  if(type!=='text'&&(typeof mediaUrl!=='string'||!/^\/uploads\/[a-zA-Z0-9_.-]{1,100}$/.test(mediaUrl)))return res.status(400).json({error:'Загрузите медиафайл для истории'});
  const story={id:uid(),userId:req.user.id,type,text:text.trim(),mediaUrl:mediaUrl||null,privacy,savedToProfile,viewers:[req.user.id],reactions:{},createdAt:Date.now(),expiresAt:Date.now()+24*3600*1000};
  db.stories.unshift(story);saveDB();res.json({story});
});
app.post('/api/stories/:id/view', requireAuth, (req, res) => {
  const s=db.stories.find(x=>x.id===req.params.id);
  if(!s||!stage1.canViewStory(s,db.users[s.userId],req.user,Date.now(),false))return res.status(404).json({error:'История недоступна'});
  if(!Array.isArray(s.viewers))s.viewers=[s.userId];if(!s.viewers.includes(req.user.id))s.viewers.push(req.user.id);
  saveDB();res.json({viewers:s.viewers.length});
});

// ==================== ПОДАРКИ, NFT, МАРКЕТ И ЗВОНКИ ====================
app.get('/api/catalog', requireAuth, (req, res) => {
  const market = Object.values(db.gifts).filter(g => g.forSale&&!db.users[g.ownerId]?.banned&&!db.users[g.ownerId]?.frozen&&!db.users[g.ownerId]?.deleted);
  res.json({ regular: REGULAR_GIFTS, nft: NFT_GIFTS.map(g=>({...g,remaining:Math.max(0,g.limit-Object.keys(db.minted[g.slug]||{}).length)})), market });
});

app.post('/api/gifts/buy', requireAuth, (req, res) => {
  const { kind, idOrSlug, targetChatId = null, note = '' } = req.body;
  if (!['regular', 'nft'].includes(kind)) return res.status(400).json({ error: 'Неизвестный вид подарка' });
  if (targetChatId && (!db.chats[targetChatId]?.members.includes(req.user.id) || db.chats[targetChatId].type !== 'dm')) return res.status(400).json({ error: 'Выберите личный чат' });
  if(targetChatId){const c=db.chats[targetChatId],peer=db.users[c.members.find(id=>id!==req.user.id)];if(!dmAllowed(req.user,peer))return res.status(403).json({error:'Отправка недоступна'});}
  const tpl = kind === 'nft' ? NFT_GIFTS.find(x => x.slug === idOrSlug) : REGULAR_GIFTS.find(x => x.id === idOrSlug);
  if (!tpl) return res.status(404).json({ error: 'Подарок не найден' });
  if (req.user.stars < tpl.stars) return res.status(400).json({ error: 'Недостаточно звёзд ★' });

  const serial=kind==='nft'?mintNumber(tpl):null;if(kind==='nft'&&serial===null)return res.status(409).json({error:'Тираж закончился'});
  req.user.stars -= tpl.stars;
  addRating(req.user, tpl.stars);
  req.user.starHistory.unshift({ title: `Покупка: ${tpl.name}`, amount: `-${tpl.stars} ★`, at: Date.now() });

  const gift = {
    uid: uid(), ownerId: req.user.id, isNft: kind === 'nft', slug: tpl.slug || null, regularId: tpl.id || null,
    name: tpl.name, art:tpl.art||null, preview:!!tpl.preview, num: serial,
    sampleId: tpl.sampleId || null, emoji: tpl.emoji,
    model: kind === 'nft' ? NFT_MODELS[Math.floor(Math.random() * NFT_MODELS.length)] : null,
    pattern: kind === 'nft' ? NFT_PATTERNS[Math.floor(Math.random() * NFT_PATTERNS.length)] : null,
    bg: tpl.bg, rarity: kind === 'nft' ? `${(Math.random() * 2.5 + 0.2).toFixed(1)}%` : null,
    pinned: false, forSale: false, salePrice: tpl.stars, createdAt: Date.now()
  };

  if (targetChatId && db.chats[targetChatId]?.members.includes(req.user.id)) {
    const chat = db.chats[targetChatId];
    const peerId = chat.type === 'dm' ? (chat.members.find(x => x !== req.user.id) || req.user.id) : req.user.id;
    gift.ownerId = peerId; gift.receivedAsGift = true;
    db.gifts[gift.uid] = gift;
    const msg = { id: uid(), senderId: req.user.id, type: 'gift', text: String(note).slice(0,500), giftSnapshot: structuredClone(gift), reactions: {}, readBy: [req.user.id], views: 1, createdAt: Date.now() };
    chat.messages.push(msg);
    chat.hiddenBy = [];
    chat.unreadCounts[peerId]=(chat.unreadCounts[peerId]||0)+1;
    saveDB();
    notifyRating(req.user);
    pushToChat(chat, 'message:new', { chatId: chat.id, message: msg });
    return res.json({ stars: req.user.stars, gift, message: msg });
  }

  db.gifts[gift.uid] = gift;
  saveDB();
  notifyRating(req.user);
  res.json({ stars: req.user.stars, gift });
});

app.post('/api/gifts/:uid/pin', requireAuth, (req, res) => {
  const g = db.gifts[req.params.uid];
  if (!g || g.ownerId !== req.user.id) return res.status(403).json({ error: 'Не ваш подарок' });
  if(!g.isNft)return res.status(400).json({error:'Закреплять можно коллекционные подарки'});
  if(!g.pinned && Object.values(db.gifts).filter(x=>x.ownerId===req.user.id&&x.pinned).length>=6)return res.status(400).json({error:'Можно закрепить не более шести подарков'});
  g.pinned = !g.pinned;
  saveDB();
  res.json({ gift: g });
});

app.post('/api/gifts/:uid/convert', requireAuth, (req, res) => {
  const gift = Object.hasOwn(db.gifts,req.params.uid) ? db.gifts[req.params.uid] : null;
  if (!gift || gift.ownerId !== req.user.id || gift.isNft || gift.forSale) return res.status(400).json({ error:'Этот подарок нельзя обменять' });
  const template = REGULAR_GIFTS.find(g => g.id === gift.regularId);
  if (!template) return res.status(400).json({ error:'Неизвестный подарок' });
  const amount = Math.floor(template.stars * 0.8);
  if (req.user.stars + amount > MAX_POINTS) return res.status(400).json({error:'Достигнут предел баланса'});
  delete db.gifts[gift.uid];
  req.user.stars += amount;
  if (stage1.giftConversionAffectsRating(gift, Object.values(db.chats))) addRating(req.user, -amount);
  (req.user.starHistory ||= []).unshift({title:`Обмен подарка: ${gift.name}`,amount:`+${amount} ★`,delta:amount,at:Date.now()});
  saveDB();
  notifyRating(req.user);
  res.json({stars:req.user.stars,rating:ratingOf(req.user),amount});
});

app.post('/api/gifts/:uid/sale', requireAuth, (req, res) => {
  const g = db.gifts[req.params.uid];
  if (!g || g.ownerId !== req.user.id) return res.status(403).json({ error: 'Не ваш подарок' });
  if (!g.forSale) {
    const currency=req.body.currency==='kcoin'?'kcoin':'stars';
    const price = currency==='kcoin'?Number(req.body.price):parseRating(req.body.price);
    if (!Number.isFinite(price) || price <= 0 || price>MAX_POINTS || (currency==='kcoin'&&Math.abs(Math.round(price*1e6)-price*1e6)>1e-6)) return res.status(400).json({ error: 'Введите целую положительную цену' });
    g.salePrice = price;g.saleCurrency=currency;
  }
  g.forSale = !g.forSale;
  saveDB();
  res.json({ gift: g });
});

app.post('/api/gifts/:uid/buy-market', requireAuth, (req, res) => {
  const g = db.gifts[req.params.uid];
  if (!g || !g.forSale || g.ownerId === req.user.id) return res.status(400).json({ error: 'Лот недоступен' });
  if (!Number.isFinite(g.salePrice) || g.salePrice <= 0) return res.status(400).json({ error: 'Некорректная цена лота' });
  if (req.body?.expectedPrice !== undefined && req.body.expectedPrice !== g.salePrice) return res.status(409).json({ error: 'Цена изменилась. Выберите лот заново' });
  const seller = db.users[g.ownerId];if(!seller||seller.frozen||seller.banned||seller.deleted)return res.status(409).json({error:'Продавец недоступен'});
  if(req.body.expectedCurrency && req.body.expectedCurrency!==(g.saleCurrency||'stars'))return res.status(409).json({error:'Валюта лота изменилась'});
  if(g.saleCurrency==='kcoin'){
    if((req.user.kcoin||0)<g.salePrice)return res.status(400).json({error:'Недостаточно C-Coins'});
    if((seller.kcoin||0)+g.salePrice>MAX_POINTS)return res.status(400).json({error:'Предел баланса продавца'});
    coinLog(req.user,-g.salePrice,'Покупка: '+g.name);coinLog(seller,g.salePrice,'Продажа: '+g.name);
    g.ownerId=req.user.id;g.forSale=false;g.pinned=false;g.receivedAsGift=false;saveDB();pushToUser(seller.id,'user:update',sanitizeSelf(seller));return res.json({gift:g,kcoin:req.user.kcoin});
  }
  if (req.user.stars < g.salePrice || seller.stars+g.salePrice>MAX_POINTS) return res.status(400).json({ error: 'Недостаточно звёзд или предел баланса' });
  req.user.stars -= g.salePrice;
  addRating(req.user, g.salePrice);
  req.user.starHistory.unshift({ title: `Покупка с маркета: ${g.name}`, amount: `-${g.salePrice} ★`, at: Date.now() });
  if (seller) {
    seller.stars += g.salePrice;
    seller.starHistory.unshift({ title: `Продажа: ${g.name}`, amount: `+${g.salePrice} ★`, at: Date.now() });
  }
  g.ownerId = req.user.id; g.forSale = false; g.pinned = false; g.receivedAsGift = false;
  saveDB();
  notifyRating(req.user);
  res.json({ gift: g, stars: req.user.stars });
});

app.post('/api/gifts/:uid/send', requireAuth, (req, res) => {
  const g = db.gifts[req.params.uid];
  const chat = db.chats[req.body.chatId];
  if (!g || g.ownerId !== req.user.id || !chat || chat.type!=='dm' || !chat.members.includes(req.user.id)) return res.status(400).json({ error: 'Ошибка отправки' });
  const newOwner = chat.type === 'dm' ? (chat.members.find(x => x !== req.user.id) || req.user.id) : req.user.id;
  const peer=db.users[newOwner];if(!dmAllowed(req.user,peer))return res.status(403).json({error:'Отправка недоступна'});
  g.ownerId = newOwner; g.pinned = false; g.forSale = false; g.receivedAsGift = true;
  const msg = { id: uid(), senderId: req.user.id, type: 'gift', text: String(req.body.note||'').slice(0,500), giftSnapshot: structuredClone(g), reactions: {}, readBy: [req.user.id], views: 1, createdAt: Date.now() };
  chat.messages.push(msg);
  chat.hiddenBy = [];
  chat.unreadCounts[newOwner]=(chat.unreadCounts[newOwner]||0)+1;
  saveDB();
  pushToChat(chat, 'message:new', { chatId: chat.id, message: msg });
  res.json({ message: msg });
});

app.get('/api/calls/config',requireAuth,(req,res)=>{
 const iceServers=[{urls:'stun:stun.l.google.com:19302'}];
 if(process.env.TURN_URL&&process.env.TURN_USERNAME&&process.env.TURN_CREDENTIAL)iceServers.push({urls:process.env.TURN_URL,username:process.env.TURN_USERNAME,credential:process.env.TURN_CREDENTIAL});
 res.json({iceServers});
});
app.get('/api/calls', requireAuth, (req, res) => {
  const list = db.calls.filter(c => c.fromId === req.user.id || c.toId === req.user.id).slice(0, 30);
  res.json({ calls: list });
});

app.post('/api/calls', requireAuth, (req, res) => {
  const peer=db.users[req.body.toId];if(!peer||!limit('calls:'+req.user.id,30,60000))return res.status(400).json({error:'Звонок недоступен'});
  const call = { id: uid(), fromId: req.user.id, toId: peer.id, peerName:(peer.firstName+' '+peer.lastName).trim(), type: req.body.type==='video'?'video':'voice', duration: String(req.body.duration||'0:00').slice(0,80), createdAt: Date.now() };
  db.calls.unshift(call);
  saveDB();
  res.json({ call });
});

// ==================== АДМИН-ПАНЕЛЬ (СТРОГО НА СЕРВЕРЕ) ====================
app.get('/api/admin/overview', requireAuth, requireAdmin, (req, res) => {
  const users = Object.values(db.users).map(u => ({
    id: u.id, phone: u.phone, firstName: u.firstName, lastName: u.lastName, username: u.username,
    stars: u.stars, kcoin:u.kcoin||0, founder:u.founder||null, scam:!!u.scam, frozen:!!u.frozen, deleted:!!u.deleted, supporter:!!u.supporter, verified: u.verified, premium: u.premium, banned: u.banned, role: u.role, rating: ratingOf(u)
  }));
  res.json({ users, reports:(db.reports||[]).slice(-50).reverse(), market:market.inventory(db.users), maxLevel, maxPoints:MAX_POINTS, totalChats: Object.keys(db.chats).length, totalGifts: Object.keys(db.gifts).length, audit: db.adminAudit.slice(0, 30) });
});

app.post('/api/admin/market/grant',requireAuth,requireAdmin,async(req,res)=>{
  const {targetUserId,productId,paid,customPrice}=req.body;
  if(paid!==true)return res.status(400).json({error:'Подтвердите получение оплаты'});
  const target=Object.hasOwn(db.users,targetUserId)?db.users[targetUserId]:null;
  if(!target||target.banned||target.frozen||target.deleted)return res.status(404).json({error:'Активный пользователь не найден'});
  if(typeof productId==="string"&&/^number:\d{5}$/.test(productId)&&registration.pending(db,"+888"+productId.slice(7)))return res.status(409).json({error:"Номер ожидает регистрации"});
  const result=market.grant(db.users,target,productId,customPrice);
  if(result.error)return res.status(409).json(result);
  db.adminAudit.unshift({id:uid(),adminId:req.user.id,action:'marketSale',targetUserId:target.id,details:'CW Market: '+productId+' · '+result.purchase.price+' ₽ · '+target.firstName,createdAt:Date.now()});
  try {await saveDB(true);}
  catch {return res.status(503).json({error:'Сохранение не подтверждено. Проверьте состояние товара перед повторной выдачей.'});}
  pushToUser(target.id,'user:update',sanitizeSelf(target));
  res.json({ok:true,target:sanitizeSelf(target),purchase:result.purchase});
});

app.post('/api/admin/grant', requireAuth, requireAdmin, (req, res) => {
  const { targetUserId, action, amount, giftKind, giftKey, giftNum } = req.body;
  const target = Object.hasOwn(db.users, targetUserId) ? db.users[targetUserId] : null;
  if (!target || target.deleted) return res.status(404).json({ error: 'Пользователь не найден' });

  let auditDetails = `${action} -> ${target.firstName}`;
  if (action === 'rating' || action === 'ratingLevel') {
    const points = action === 'ratingLevel' ? pointsForLevel(amount) : parseRating(amount);
    if (points === null) return res.status(400).json({ error: 'Некорректный рейтинг или уровень' });
    const previous = ratingOf(target).points;
    target.ratingPoints = points;
    auditDetails = `Рейтинг: ${previous} → ${points} (${target.firstName})`;
  } else if (action === 'stars' || action === 'starsRefund') {
    const amt = parseRating(amount);
    if (amt === null || amt <= 0 || (action === 'stars' && target.stars + amt > MAX_POINTS) || (action === 'starsRefund' && target.stars < amt)) return res.status(400).json({ error: 'Некорректная сумма или недостаточный баланс' });
    const delta = action === 'starsRefund' ? -amt : amt;
    target.stars += delta;
    if (action === 'starsRefund') addRating(target, -amt);
    (target.starHistory ||= []).unshift({ title: action === 'starsRefund' ? 'Возврат звёзд' : 'Начисление системой', amount: `${delta>0?'+':''}${delta} ★`, delta, at: Date.now() });
    auditDetails = `Звёзды: ${delta>0?'+':''}${delta} (${target.firstName})`;
  } else if(action==='kcoin'){
    const amt=Number(amount);if(!Number.isFinite(amt)||amt<=0||amt>MAX_POINTS||(target.kcoin||0)+amt>MAX_POINTS||Math.abs(amt*1e6-Math.round(amt*1e6))>1e-6)return res.status(400).json({error:'Некорректное количество C-Coins'});coinLog(target,amt,'Начисление администрацией');
  } else if(['scam','freeze','deleteAccount','founder'].includes(action)){
    if(target.role==='admin'||target.deleted)return res.status(400).json({error:'Действие недоступно'});
    if(action==='scam')target.scam=!target.scam;
    if(action==='freeze')target.frozen=!target.frozen;
    if(action==='founder'){if(target.founder)return res.status(409).json({error:'Значок уже выдан'});db.founderCount||=0;if(db.founderCount>=100)return res.status(409).json({error:'Все 100 значков выданы'});target.founder=++db.founderCount;}
    if(action==='deleteAccount'){if(req.body.confirm!==true)return res.status(400).json({error:'Подтвердите удаление'});target.deleted=true;target.banned=true;target.firstName='Удалённый аккаунт';target.lastName='';target.bio='';target.avatar=null;target.statusArt=null;target.online=false;target.verified=false;target.premium=false;target.supporter=false;revokeAll(target);}
    if(action==='freeze' || action==='deleteAccount')for(const g of Object.values(db.gifts))if(g.ownerId===target.id)g.forSale=false;
  } else if (action === 'verified') {
    target.verified = !target.verified;
  } else if (action === 'premium') {
    target.premium = !target.premium;
  } else if (action === 'ban') {
    if (target.role === 'admin') return res.status(400).json({ error: 'Нельзя заблокировать администратора' });
    if(target.deleted)return res.status(400).json({error:'Аккаунт удалён'});target.banned = !target.banned;if(target.banned)revokeAll(target);
  } else if (action === 'gift') {
    const tpl = giftKind === 'nft' ? NFT_GIFTS.find(x => x.slug === giftKey) : REGULAR_GIFTS.find(x => x.id === giftKey);
    if (!tpl) return res.status(404).json({ error: 'Подарок не найден' });
    const serial=giftKind==='nft'?mintNumber(tpl,giftNum):null;if(giftKind==='nft'&&serial===null)return res.status(409).json({error:'Номер занят или выходит за тираж'});
    const g = {
      uid: uid(), ownerId: target.id, receivedAsGift: true, isNft: giftKind === 'nft', slug: tpl.slug || null, regularId: tpl.id || null,
      name: tpl.name, art:tpl.art||null, preview:!!tpl.preview, num: serial, sampleId: tpl.sampleId || null,
      emoji: tpl.emoji, model: 'Spectrum', pattern: 'Crown', bg: tpl.bg, rarity: '0.1%',
      pinned: false, forSale: false, salePrice: tpl.stars, createdAt: Date.now()
    };
    db.gifts[g.uid] = g;
  } else return res.status(400).json({ error: 'Неизвестное действие' });

  db.adminAudit.unshift({ id: uid(), adminId: req.user.id, action, targetUserId: target.id, details: auditDetails, createdAt: Date.now() });
  saveDB();
  pushToUser(target.id, 'user:update', sanitizeSelf(target));
  if (['rating','ratingLevel','starsRefund','verified','premium'].includes(action)) notifyRating(target);
  res.json({ ok: true, target: sanitizeSelf(target) });
});

app.post('/api/admin/broadcast', requireAuth, requireAdmin, (req, res) => {
  const text = String(req.body.text || '').trim();
  if (!text) return res.status(400).json({ error: 'Пустое сообщение' });
  for (const user of Object.values(db.users).filter(u=>!u.banned&&u.id!==req.user.id)) {
    const chat=ensureBotChat(user.id,'cw-support');
    const msg = { id: uid(), senderId: req.user.id, type: 'text', text, reactions: {}, readBy: [req.user.id], views: 1, createdAt: Date.now() };
    chat.messages.push(msg);
    chat.hiddenBy = (chat.hiddenBy || []).filter(id => id !== user.id);
    chat.unreadCounts[user.id] = (chat.unreadCounts[user.id] || 0) + 1;
    pushToChat(chat, 'message:new', { chatId: chat.id, message: msg });
  }
  db.adminAudit.unshift({ id: uid(), adminId: req.user.id, action: 'broadcast', details: text.slice(0, 60), createdAt: Date.now() });
  saveDB();
  res.json({ ok: true });
});


initDB()
  .then(() => {
    server.listen(PORT, () => {
      console.log('CW-Gram server running on port ' + PORT);
    });
  })
  .catch(err => {
    console.error('Ошибка запуска CW-Gram:', err);
    process.exit(1);
  });

