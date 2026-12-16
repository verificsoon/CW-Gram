const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ratingOf, parseRating, addRating } = require('../rating');

test('existing accounts start at zero without migration', () => {
  assert.deepEqual(ratingOf({}), { points:0, level:0, floor:0, next:100 });
});
test('rating progresses at thresholds and caps at level nine', () => {
  const user = {};
  addRating(user, 99);
  assert.equal(ratingOf(user).level, 0);
  addRating(user, 1);
  assert.equal(ratingOf(user).level, 1);
  addRating(user, 400);
  assert.equal(ratingOf(user).level, 2);
  addRating(user, 99500);
  assert.equal(ratingOf(user).level, 9);
  assert.equal(ratingOf(user).next, null);
});
test('admin values are strict whole numbers and can reset', () => {
  for (const bad of ['', ' ', '-1', '1.5', '1e3', null, true, {}, Infinity, 1000000001]) assert.equal(parseRating(bad), null);
  assert.equal(parseRating('0'), 0);
  assert.equal(parseRating('1500'), 1500);
  assert.equal(parseRating(1000000000), 1000000000);
});
