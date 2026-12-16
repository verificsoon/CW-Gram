'use strict';

const {createHash} = require('node:crypto');
const SESSION_TTL = 30 * 24 * 60 * 60 * 1000;
const OWNER_NAMES = new Set(['@dev', '@owner', '@cowin', '@cowinbog']);
const OWNER_NUMBERS = new Set(['+88801', '+8888888888888']);
const REACTIONS = new Set(['👍', '❤️', '🔥', '😂', '⚡', '🎉']);
const isPrivileged = user => ['owner', 'admin'].includes(user?.role);
const isReservedName = name => OWNER_NAMES.has(String(name).toLowerCase());
const isReservedNumber = number => OWNER_NUMBERS.has(number);
const isText = (value, max, min = 0) => typeof value === 'string' && value.length <= max && value.trim().length >= min;
const validSecret = value => isText(value, 256, 12);
const validAvatar = value => value === null || (typeof value === 'string' && value.length <= 1024 * 1024 && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value));
const validMedia = value => value === null || (typeof value === 'string' && /^\/uploads\/[0-9]+_[a-f0-9]{12}\.[a-z0-9]+$/.test(value));
function sessionKey(token) {
  return typeof token === 'string' && /^[a-f0-9]{64}$/.test(token) ? 'h:' + createHash('sha256').update(token).digest('hex') : null;
}
function migrateSessions(db) {
  let changed = false;
  for (const [key, value] of Object.entries(db.sessions)) {
    const hashed = sessionKey(key);
    if (!hashed) continue;
    db.sessions[hashed] = value;
    delete db.sessions[key];
    changed = true;
  }
  return changed;
}
function activeSessionByKey(db, key, now = Date.now()) {
  if (typeof key !== 'string' || !/^h:[a-f0-9]{64}$/.test(key)) return null;
  const session = db.sessions[key];
  return session && Number.isFinite(session.createdAt) && session.createdAt + SESSION_TTL > now && db.users[session.userId] && !db.users[session.userId].banned ? session : null;
}
function activeSession(db, token, now = Date.now()) { return activeSessionByKey(db, sessionKey(token), now); }
function canSee(target, viewerId, field) {
  if (!target || !viewerId) return false;
  if (target.id === viewerId) return true;
  if (target.blocked?.includes(viewerId) || target.banned) return false;
  const rule = target.privacy?.[field] || 'everybody';
  return rule === 'everybody' || (rule === 'contacts' && target.contacts?.includes(viewerId));
}
function canSeeStory(story, users, viewerId, now = Date.now()) {
  const author = users[story.userId];
  if (!author || author.banned || (!(story.expiresAt > now) && !story.savedToProfile)) return false;
  if (author.id === viewerId) return true;
  if (author.blocked?.includes(viewerId)) return false;
  return story.privacy === 'everybody' || (story.privacy === 'contacts' && author.contacts?.includes(viewerId));
}
function canMessage(sender, recipient) {
  return !!sender && !!recipient && !sender.blocked?.includes(recipient.id) && canSee(recipient, sender.id, 'messages');
}
function rateLimiter({limit, windowMs, maxKeys = 20000}) {
  const entries = new Map();
  let nextSweep = 0;
  return (key, now = Date.now()) => {
    if (now >= nextSweep) {
      for (const [k, item] of entries) if (now >= item.until) entries.delete(k);
      nextSweep = now + windowMs;
    }
    let item = entries.get(key);
    if (!item || now >= item.until) {
      if (!item && entries.size >= maxKeys) return false;
      item = {count: 0, until: now + windowMs};
      entries.set(key, item);
    }
    return ++item.count <= limit;
  };
}
module.exports = { sessionKey, migrateSessions, activeSessionByKey, SESSION_TTL, isPrivileged, isReservedName, isReservedNumber, isText, validSecret, validAvatar, validMedia, activeSession, canSee, canSeeStory, canMessage, rateLimiter, REACTIONS };
