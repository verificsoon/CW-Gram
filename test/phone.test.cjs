const {test}=require('node:test');
const assert=require('node:assert/strict');
const {parseCwNumber}=require('../phone');
test('canonical CW phone numbers',()=>{
  const number={norm:'+88812345',display:'+888 12-345'};
  assert.deepEqual(parseCwNumber('+888 12-345'),number);
  assert.deepEqual(parseCwNumber('+88812345'),number);
  for(const n of ['+888 12-34','+888 123-456','+15551234567','+8881234','+888123456',null]) assert.equal(parseCwNumber(n),null);
});
