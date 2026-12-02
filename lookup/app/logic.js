// Look Up: which alerts to show. Pure, so test/lookup-test.js can check it without Electron.
// An alert: { id, from, note, at, replies: { uid: { text, name, at } } }.

export const FRESH_MS = 30 * 60000;    // older alerts are stale (the PC was off or asleep)
export const REPLIES = [
  { text: 'On my way!', label: 'Coming!', pri: true },
  { text: 'Give me 5 minutes', label: 'Give me 5' },
  { text: 'Busy right now', label: 'Busy' }
];

/**
 * @param {object[]} alerts  every alert in the deck
 * @param {object} st        { uid, shown: [ids], quietUntil, now }
 * @returns {{ show: object|null, held: number, more: number }}
 *   show = the newest alert to pop up now (null while quiet or none), held = waiting out quiet,
 *   more = other unanswered alerts folded into the one shown.
 */
export function pick(alerts, st) {
  const now = st.now || Date.now();
  const shown = new Set(st.shown || []);
  const fresh = (alerts || [])
    .filter((a) => a && a.id && a.at && now - a.at < FRESH_MS && a.at <= now + 60000)
    .filter((a) => !shown.has(a.id) && !(a.replies && a.replies[st.uid]))
    .sort((a, b) => b.at - a.at);
  if (!fresh.length) return { show: null, held: 0, more: 0 };
  if (st.quietUntil && st.quietUntil > now) return { show: null, held: fresh.length, more: 0 };
  return { show: fresh[0], held: 0, more: fresh.length - 1 };
}

export function cleanNote(n) { return String(n || '').replace(/\s+/g, ' ').trim().slice(0, 80); }

export function ago(at, now = Date.now()) {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 45) return 'now';
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min ago` : 'a while ago';
}
