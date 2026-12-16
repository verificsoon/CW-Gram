const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ratingOf, parseRating, addRating, pointsForLevel } = require('../rating');

test('existing accounts start at zero without migration', () => {
  assert.deepEqual(ratingOf({}), { points:0, level:0, floor:0, next:100 });
});
test('rating progresses at thresholds and continues beyond level nine', () => {
  const user = {};
  addRating(user, 99);
  assert.equal(ratingOf(user).level, 0);
  addRating(user, 1);
  assert.equal(ratingOf(user).level, 1);
  addRating(user, 400);
  assert.equal(ratingOf(user).level, 2);
  addRating(user, 99500);
  assert.equal(ratingOf(user).level, 9);
  assert.equal(ratingOf(user).next, 150000);
  addRating(user,50000);
  assert.equal(ratingOf(user).level,10);
});
test('admin values are strict whole numbers and can reset', () => {
  for (const bad of ['', ' ', '1.5', '1e3', null, true, {}, Infinity, 1000000000001, -1000000000001]) assert.equal(parseRating(bad), null);
  assert.equal(parseRating('0'), 0);
  assert.equal(parseRating('1500'), 1500);
  assert.equal(parseRating(1000000000), 1000000000);
});
test('direct level assignment and negative rating recovery', () => {
  for (let level = -9; level <= 9; level++) assert.equal(ratingOf({ratingPoints:pointsForLevel(level)}).level, level);
  assert.equal(ratingOf({ratingPoints:pointsForLevel(42)}).level,42);
  assert.equal(ratingOf({ratingPoints:pointsForLevel(-42)}).level,-42);
  assert.equal(pointsForLevel(100000),null);
  const u = {ratingPoints:-500};
  assert.equal(ratingOf(u).next,-499);
  addRating(u,500);
  assert.equal(ratingOf(u).level,0);
});
