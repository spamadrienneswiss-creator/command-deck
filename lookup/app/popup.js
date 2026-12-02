import { REPLIES, ago } from './logic.js';
const $ = (id) => document.getElementById(id);
let cur = null, tick = null;

$('acts').innerHTML = REPLIES.map((r) => `<button class="${r.pri ? 'pri' : ''}" data-r="${r.text}">${r.label}</button>`).join('');
document.body.addEventListener('click', (e) => {
  const b = e.target.closest('[data-r]');
  if (b) lu.reply({ text: b.dataset.r });
});
$('ok').addEventListener('click', () => lu.reply({ text: 'Seen' }));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') lu.reply({ text: 'Seen' }); });

lu.onAlert((a) => {
  cur = a;
  const from = (a.from || 'Command Deck').split(/[\s·]/)[0];
  $('who').textContent = `${from} is trying to get your attention`;
  $('note').hidden = !a.note;
  $('note').textContent = a.note || '';
  const more = (a.more || []).length;
  $('time').textContent = ago(a.at) + (more ? ` · +${more}` : '');
  clearInterval(tick);
  tick = setInterval(() => { $('time').textContent = ago(cur.at) + (more ? ` · +${more}` : ''); }, 15000);
  document.body.classList.remove('in'); void document.body.offsetWidth; document.body.classList.add('in');
  chime(a.chime, a.volume);
});
lu.onLeave(() => document.body.classList.remove('in'));

// Chimes made on the spot (no sound files).
function chime(kind, vol = 0.8) {
  if (kind === 'off') return;
  let ctx;
  try { ctx = new AudioContext(); } catch (e) { return; }
  const t0 = ctx.currentTime + 0.05;
  const tone = (f, at, dur, v = 1, type = 'sine') => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0 + at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, 0.32 * vol * v), t0 + at + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t0 + at); o.stop(t0 + at + dur + 0.05);
  };
  if (kind === 'chirp') { [0, 0.16, 0.32].forEach((at) => { tone(1320, at, 0.12, 0.7, 'triangle'); tone(1760, at + 0.06, 0.1, 0.5, 'triangle'); }); }
  else if (kind === 'door') { tone(659, 0, 1.1, 1); tone(1318, 0, 0.6, 0.15); tone(523, 0.55, 1.6, 1); tone(1046, 0.55, 0.8, 0.15); }
  else { [[880, 0], [1320, 0.09], [1760, 0.18]].forEach(([f, at]) => { tone(f, at, 1.6, 0.8); tone(f * 2.01, at, 0.5, 0.12); }); tone(880, 1.1, 1.8, 0.5); tone(1320, 1.19, 1.8, 0.35); }
  setTimeout(() => ctx.close(), 4500);
}
