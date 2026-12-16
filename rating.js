// CW-Gram's internal reputation scale; independent of Telegram or TON.
const MAX_POINTS = 1000000000;
const thresholds = [0, 100, 500, 1500, 3500, 7500, 15000, 30000, 60000, 100000];

function ratingOf(user) {
  const points = Number.isSafeInteger(user.ratingPoints) ? Math.min(MAX_POINTS, Math.max(-MAX_POINTS, user.ratingPoints)) : 0;
  if (points < 0) {
    let band = 1;
    while (band < thresholds.length - 1 && -points >= thresholds[band + 1]) band++;
    return { points, level: -band, floor: band === thresholds.length - 1 ? -MAX_POINTS : 1 - thresholds[band + 1], next: band === 1 ? 0 : 1 - thresholds[band] };
  }
  let level = 0;
  while (level + 1 < thresholds.length && points >= thresholds[level + 1]) level++;
  return { points, level, floor: thresholds[level], next: thresholds[level + 1] ?? null };
}

function parseRating(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^-?\d+$/.test(value.trim()))) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && Math.abs(number) <= MAX_POINTS ? number : null;
}

function pointsForLevel(level) {
  const n = parseRating(level);
  if (n === null || Math.abs(n) >= thresholds.length) return null;
  return n === -1 ? -1 : n < 0 ? -thresholds[-n] : thresholds[n];
}

function addRating(user, amount) {
  if (Number.isSafeInteger(amount) && amount > 0) user.ratingPoints = Math.min(MAX_POINTS, ratingOf(user).points + amount);
}

module.exports = { ratingOf, parseRating, addRating, pointsForLevel };
