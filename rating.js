// CW-Gram's internal reputation scale; independent of Telegram or TON.
const MAX_POINTS = 1000000000000;
const thresholds = [0, 100, 500, 1500, 3500, 7500, 15000, 30000, 60000, 100000];

function threshold(level) {
  if (level < thresholds.length) return thresholds[level];
  const k = level - 9;
  return 100000 + 25000 * k * (k + 1);
}
function levelFor(points) {
  let low = 0, high = 10000;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (threshold(mid) <= points) low = mid;
    else high = mid - 1;
  }
  return low;
}
function ratingOf(user) {
  const points = Number.isSafeInteger(user.ratingPoints) ? Math.min(MAX_POINTS, Math.max(-MAX_POINTS, user.ratingPoints)) : 0;
  if (points < 0) {
    const band = Math.max(1, levelFor(-points));
    return { points, level: -band, floor: Math.max(-MAX_POINTS, 1 - threshold(band + 1)), next: band === 1 ? 0 : 1 - threshold(band) };
  }
  const level = levelFor(points), next = threshold(level + 1);
  return { points, level, floor: threshold(level), next: next <= MAX_POINTS ? next : null };
}

function parseRating(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^-?\d+$/.test(value.trim()))) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && Math.abs(number) <= MAX_POINTS ? number : null;
}

function pointsForLevel(level) {
  const n = parseRating(level);
  if (n === null || Math.abs(n) > levelFor(MAX_POINTS)) return null;
  return n === -1 ? -1 : n < 0 ? -threshold(-n) : threshold(n);
}

function addRating(user, amount) {
  if (Number.isSafeInteger(amount)) user.ratingPoints = Math.max(-MAX_POINTS, Math.min(MAX_POINTS, ratingOf(user).points + amount));
}

module.exports = { ratingOf, parseRating, addRating, pointsForLevel, MAX_POINTS, maxLevel: levelFor(MAX_POINTS) };
