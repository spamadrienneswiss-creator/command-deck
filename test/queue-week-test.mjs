// Queue weeks (v1.45): Sunday-to-Saturday weeks, overdue on top of this week, no-date tasks every week.
import assert from 'assert/strict';
import { sunStart, sunWeekLabel, queueWeek, addDays } from '../shared/roster.js';

const now = new Date(2026, 11, 9, 15, 0); // Wednesday, Dec 9 2026, 3 PM
const isOverdue = (t, n) => !!t.due && new Date(t.due) < new Date(n.getFullYear(), n.getMonth(), n.getDate());
const at = (y, m, d) => new Date(y, m, d, 12).toISOString();
const tasks = [
  { id: 'late', due: at(2026, 11, 2) },       // last week, overdue
  { id: 'mon', due: at(2026, 11, 7) },        // this Monday, overdue
  { id: 'fri', due: at(2026, 11, 11) },       // this Friday
  { id: 'sat', due: at(2026, 11, 12) },       // this Saturday
  { id: 'sun', due: at(2026, 11, 13) },       // next Sunday
  { id: 'none', due: null }
];
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('  ✓', name); };
ok('weeks start on Sunday', () => { const s = sunStart(now); assert.equal(s.getDay(), 0); assert.equal(s.getDate(), 6); });
ok('this week: overdue on top, Fri + Sat dated, no-date kept', () => {
  const w = queueWeek(tasks, sunStart(now), now, isOverdue);
  assert.deepEqual(w.over.map((t) => t.id), ['late', 'mon']);
  assert.deepEqual(w.dated.map((t) => t.id), ['fri', 'sat']);
  assert.deepEqual(w.nodate.map((t) => t.id), ['none']);
  assert.equal(w.thisWeek, true);
});
ok('next week: only its own dates plus no-date', () => {
  const w = queueWeek(tasks, addDays(sunStart(now), 7), now, isOverdue);
  assert.deepEqual(w.over, []);
  assert.deepEqual(w.dated.map((t) => t.id), ['sun']);
  assert.deepEqual(w.nodate.map((t) => t.id), ['none']);
});
ok('labels', () => {
  assert.equal(sunWeekLabel(sunStart(now), now), 'THIS WEEK · DEC 6 – 12');
  assert.equal(sunWeekLabel(addDays(sunStart(now), 7), now), 'NEXT WEEK · DEC 13 – 19');
  assert.equal(sunWeekLabel(addDays(sunStart(now), 21), now), 'WEEK OF DEC 27 – JAN 2');
});
console.log(`Queue weeks: ${n} checks passed`);
