// CW-Gram's internal reputation scale; independent of Telegram or TON.
const MAX_POINTS = 1000000000;
const thresholds = [0, 100, 500, 1500, 3500, 7500, 15000, 30000, 60000, 100000];

function ratingOf(user) {
  const points = Number.isSafeInteger(user.ratingPoints) ? Math.min(MAX_POINTS, Math.max(0, user.ratingPoints)) : 0;
  let level = 0;
  while (level + 1 < thresholds.length && points >= thresholds[level + 1]) level++;
  return { points, level, floor: thresholds[level], next: thresholds[level + 1] ?? null };
}

function parseRating(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^\d+$/.test(value.trim()))) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 0 && number <= MAX_POINTS ? number : null;
}

function addRating(user, amount) {
  if (Number.isSafeInteger(amount) && amount > 0) user.ratingPoints = Math.min(MAX_POINTS, ratingOf(user).points + amount);
}

module.exports = { ratingOf, parseRating, addRating };
