// The hidden page that talks to Firebase: pairs, keeps a heartbeat, watches for alerts and sends replies.
// lib/core.js and lib/sync.js are copied from ../shared by scripts/build-lookup.js.
import * as fb from './lib/core.js';
import { startFirebase, signIn, normalizePairCode, fetchHostingConfig } from './lib/sync.js';
import { pick, cleanNote } from './logic.js';

const B = { fire: null, uid: null, s: null, alerts: new Map(), offAlerts: null, offMe: null, beat: null, shown: new Set() };

async function connect(host) {
  if (B.fire) return;
  let cfg;
  try { cfg = await fetchHostingConfig(host); localStorage.setItem('cfg', JSON.stringify(cfg)); }
  catch (e) { cfg = JSON.parse(localStorage.getItem('cfg') || 'null'); if (!cfg) throw e; }
  B.fire = startFirebase(fb, cfg, 'look-up');
  const user = await signIn(fb, B.fire.auth);
  B.uid = user.uid;
}

lu.onPair(async ({ code, name, host }) => {
  try {
    const c = normalizePairCode(code);
    if (c.length !== 6) throw new Error('Enter the 6-character code from Command Deck.');
    await connect(host);
    let snap;
    try { snap = await fb.getDoc(fb.doc(B.fire.db, 'pairCodes', c)); } catch (e) { throw new Error('That code has expired. Show a new one on Command Deck.'); }
    if (!snap.exists()) throw new Error('Code not recognized. Check it, or show a new one on Command Deck.');
    const deckId = snap.data().deckId;
    try {
      await fb.setDoc(fb.doc(B.fire.db, 'decks', deckId, 'members', B.uid), { kind: 'lookup', name, joinedAt: Date.now(), code: c, seen: Date.now(), quietUntil: 0 });
    } catch (e) { throw new Error('Command Deck refused the code (it may have just expired). Show a new one and try again.'); }
    B.s = { ...B.s, deckId, name };
    lu.paired({ ok: true, deckId });
    watch();
  } catch (e) {
    lu.paired({ ok: false, error: e.message || String(e) });
  }
});

function watch() {
  stop();
  const { deckId } = B.s;
  const me = fb.doc(B.fire.db, 'decks', deckId, 'members', B.uid);
  let seen = false;
  B.offMe = fb.onSnapshot(me, (snap) => {
    if (snap.exists()) { seen = true; lu.status('online'); return; }
    if (seen) unpaired();
  }, (err) => { if (/permission/i.test(err.code || err.message || '')) unpaired(); else lu.status('offline'); });
  B.offAlerts = fb.onSnapshot(fb.collection(B.fire.db, 'decks', deckId, 'alerts'), (snap) => {
    snap.docChanges().forEach((ch) => {
      if (ch.type === 'removed') B.alerts.delete(ch.doc.id);
      else B.alerts.set(ch.doc.id, ch.doc.data());
    });
    lu.status('online');
    check();
  }, () => lu.status('offline'));
  heartbeat();
  B.beat = setInterval(heartbeat, 2 * 60000);
}
function stop() {
  if (B.offAlerts) B.offAlerts();
  if (B.offMe) B.offMe();
  clearInterval(B.beat);
  B.offAlerts = B.offMe = null;
}
function heartbeat() {
  if (!B.s || !B.s.deckId) return;
  fb.updateDoc(fb.doc(B.fire.db, 'decks', B.s.deckId, 'members', B.uid), { seen: Date.now(), quietUntil: B.s.quietUntil || 0 })
    .then(() => lu.status('online')).catch(() => lu.status('offline'));
}
function check() {
  const r = pick([...B.alerts.values()], { uid: B.uid, shown: [...B.shown], quietUntil: B.s.quietUntil, now: Date.now() });
  if (!r.show) return;
  const others = [...B.alerts.values()].filter((a) => a.id !== r.show.id && !B.shown.has(a.id) && !(a.replies && a.replies[B.uid]) && Date.now() - a.at < 30 * 60000).map((a) => a.id);
  [r.show.id, ...others].forEach((id) => B.shown.add(id));
  lu.shown([...B.shown]);
  lu.alert({ id: r.show.id, at: r.show.at, from: r.show.from || 'Command Deck', note: cleanNote(r.show.note), more: others });
}

lu.onReply(async ({ id, text, more }) => {
  if (!B.s || !B.s.deckId) return;
  const r = { text, name: B.s.name || 'Look Up', at: Date.now() };
  for (const a of [id, ...(more || [])]) {
    fb.updateDoc(fb.doc(B.fire.db, 'decks', B.s.deckId, 'alerts', a), { [`replies.${B.uid}`]: r }).catch(() => {});
  }
});
lu.onQuiet((until) => { if (!B.s) return; B.s.quietUntil = until; heartbeat(); check(); });
lu.onWake(() => { heartbeat(); });
lu.onUnpair(async () => {
  try { await fb.deleteDoc(fb.doc(B.fire.db, 'decks', B.s.deckId, 'members', B.uid)); } catch (e) { /* already gone */ }
  unpaired();
});
function unpaired() {
  stop();
  if (B.s) B.s.deckId = null;
  B.alerts.clear();
  lu.status('starting');
  lu.unpaired();
}

(async () => {
  B.s = await lu.settings();
  (B.s.shown || []).forEach((id) => B.shown.add(id));
  if (!B.s.deckId) return;
  for (let i = 0; ; i++) {
    try { await connect(B.s.host); break; } catch (e) { lu.status('offline'); await new Promise((r) => setTimeout(r, Math.min(60000, 5000 * (i + 1)))); }
  }
  watch();
})();
