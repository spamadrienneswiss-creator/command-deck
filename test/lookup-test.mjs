// Look Up: which alert pops up, and when quiet holds it. node test/lookup-test.mjs
import assert from 'assert/strict';
import { pick, cleanNote, ago, FRESH_MS } from '../lookup/app/logic.js';

const now = 1_800_000_000_000;
const a = (id, minsAgo, extra = {}) => ({ id, at: now - minsAgo * 60000, from: 'Nick', note: '', replies: {}, ...extra });
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('  ✓', name); };

ok('newest fresh alert shows, others fold into it', () => {
  const r = pick([a('x', 5), a('y', 1), a('z', 3)], { uid: 'me', shown: [], now });
  assert.equal(r.show.id, 'y'); assert.equal(r.more, 2);
});
ok('already shown or answered alerts stay away', () => {
  const r = pick([a('x', 1), a('y', 2, { replies: { me: { text: 'Seen' } } })], { uid: 'me', shown: ['x'], now });
  assert.equal(r.show, null);
});
ok('someone else answering does not hide it', () => {
  assert.equal(pick([a('x', 1, { replies: { other: { text: 'Seen' } } })], { uid: 'me', shown: [], now }).show.id, 'x');
});
ok('stale alerts (PC was off) are skipped', () => {
  assert.equal(pick([a('x', FRESH_MS / 60000 + 1)], { uid: 'me', shown: [], now }).show, null);
});
ok('quiet holds them, and they show once quiet ends', () => {
  const list = [a('x', 2)];
  const r = pick(list, { uid: 'me', shown: [], quietUntil: now + 60000, now });
  assert.equal(r.show, null); assert.equal(r.held, 1);
  assert.equal(pick(list, { uid: 'me', shown: [], quietUntil: now - 1, now }).show.id, 'x');
});
ok('notes are tidied and capped', () => {
  assert.equal(cleanNote('  dinner \n  is ready '), 'dinner is ready');
  assert.equal(cleanNote('x'.repeat(200)).length, 80);
});
ok('time label', () => { assert.equal(ago(now - 10000, now), 'now'); assert.equal(ago(now - 5 * 60000, now), '5 min ago'); });
console.log(`Look Up: ${n} checks passed`);
