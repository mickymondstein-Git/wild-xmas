/* =====================================================================
   Wild Xmas – Feedback der Moderation 🐞
   ---------------------------------------------------------------------
   Ein Knopf oben in der Moderation öffnet ein Textfeld. Was dir beim
   Testen auffällt, schreibst (oder diktierst) du hinein. Automatisch
   dazu kommen: Abend, Uhrzeit, offener Reiter, was der TV zeigt, das
   laufende Spiel mit Schritt und Frage, Bildschirmgröße, Browser und
   die letzten Skriptfehler.

   Gespeichert unter feedback/{key} – nur Admins können es lesen.
   Die Liste steht in der Moderation unter ⚙️ Raum → 🐞 Feedback.
   ===================================================================== */

import { esc, toast } from './ui.js';

/* Die letzten Skriptfehler mitschreiben (hilft beim Nachvollziehen). */
const errors = [];
const keep = (s) => {
  errors.push(`${new Date().toLocaleTimeString('de-DE')} ${s}`.slice(0, 400));
  if (errors.length > 10) errors.shift();
};
window.addEventListener('error', (e) => keep(`${e.message} (${String(e.filename || '').split('/').pop()}:${e.lineno})`));
window.addEventListener('unhandledrejection', (e) => keep(`Promise: ${e.reason?.message || String(e.reason)}`));

/** Kurzer Ausschnitt des laufenden Spiels (nur einfache Felder). */
function gameSnapshot(g) {
  if (!g) return null;
  const out = {};
  for (const k of ['id', 'phase', 'step', 'round', 'qNo', 'matchNo', 'question', 'tellTeam', 'control', 'strikes']) {
    const v = g[k];
    if (v != null && typeof v !== 'object') out[k] = typeof v === 'string' ? v.slice(0, 200) : v;
  }
  return out;
}

/**
 * Feedback-Dialog öffnen.
 * ctx: { api, roomId, state: () => store.state, tab: () => Reitername }
 */
export function openFeedback({ api, roomId, state, tab }) {
  const bd = document.createElement('div');
  bd.className = 'modal-backdrop';
  bd.innerHTML = `
    <div class="modal panel fb-modal" role="dialog" aria-modal="true" aria-label="Feedback">
      <h2 class="script gold-text" style="font-size:2.4rem">🐞 Feedback</h2>
      <p class="muted small">Was ist dir aufgefallen – Fehler, Holpriges, Ideen? Abend, Uhrzeit, Spiel, Spielschritt
        und Gerät schicke ich automatisch mit.</p>
      <textarea class="field fb-text" rows="6" maxlength="3000" placeholder="z. B. Beim Klauen war der Text auf dem TV zu klein …"></textarea>
      <div class="modal-actions">
        <button class="btn btn-dark" data-fb="cancel">Abbrechen</button>
        <button class="btn btn-green" data-fb="send" disabled>Abschicken</button>
      </div>
    </div>`;
  const ta = bd.querySelector('.fb-text');
  const send = bd.querySelector('[data-fb="send"]');
  const close = () => bd.remove();
  ta.addEventListener('input', () => { send.disabled = !ta.value.trim(); });
  bd.addEventListener('click', async (e) => {
    if (e.target === bd && !ta.value.trim()) return close();
    const b = e.target.closest('[data-fb]');
    if (!b) return;
    if (b.dataset.fb === 'cancel') return close();
    const text = ta.value.trim();
    if (!text) return;
    send.disabled = true;
    send.textContent = 'Sende …';
    const s = state() || {};
    const entry = {
      text: text.slice(0, 3000),
      at: api.TS,
      room: roomId,
      roomName: s.meta?.name || '',
      tab: tab?.() || '',
      tvView: s.meta?.view || '',
      game: gameSnapshot(s.game),
      screen: `${window.innerWidth}×${window.innerHeight} @${window.devicePixelRatio}`,
      browser: navigator.userAgent.slice(0, 300),
      errors: errors.length ? [...errors] : null,
      uid: api.uid,
    };
    try {
      await api.set(`feedback/${api.newKey('feedback')}`, entry);
      close();
      toast('Danke! Feedback gespeichert. 🐞', 'ok');
    } catch (err) {
      send.disabled = false;
      send.textContent = 'Abschicken';
      toast(/permission/i.test(err?.message || '') ? 'Keine Berechtigung – sind die neuen Datenbank-Regeln eingespielt?' : 'Speichern ging nicht – bitte nochmal.', 'bad');
    }
  });
  document.body.append(bd);
  setTimeout(() => ta.focus(), 50);
}

/** Feedback-Liste als Text (zum Kopieren, z. B. für Claude). */
export function feedbackText(list) {
  return list.map((f) => {
    const g = f.game ? ` · Spiel ${f.game.id || '?'}${f.game.step ? `/${f.game.step}` : ''}${f.game.qNo ? ` Frage ${f.game.qNo}` : ''}` : '';
    return `[${fmtTime(f.at)}] ${f.roomName || f.room}${g} · Reiter ${tabName(f.tab)} · TV ${f.tvView || '?'}${f.done ? ' · ✓ erledigt' : ''}\n${f.text}`;
  }).join('\n\n');
}

const TABS = { control: 'Steuerung', plan: 'Ablauf', teams: 'Teams', points: 'Punkte', room: 'Raum' };
const tabName = (t) => TABS[t] || t || '?';

export const fmtTime = (ts) => (ts ? new Date(ts).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');

/** Liste der Feedbacks (neueste zuerst) als HTML für ⚙️ Raum. */
export function feedbackListHtml(list) {
  if (!list.length) return '<p class="muted small">Noch kein Feedback. Den 🐞-Knopf findest du oben neben dem Logo.</p>';
  return `<div class="fb-list">${list.map((f) => `
    <div class="fb-item ${f.done ? 'is-done' : ''}">
      <div class="fb-meta small muted">${esc(fmtTime(f.at))} · ${esc(f.roomName || f.room || '')}
        ${f.game?.id ? ` · 🎮 ${esc(f.game.id)}${f.game.step ? ` / ${esc(f.game.step)}` : ''}${f.game.qNo ? ` · Frage ${esc(f.game.qNo)}` : ''}` : ''}
        · Reiter ${esc(tabName(f.tab))}${f.errors?.length ? ` · ⚠️ ${f.errors.length} Skriptfehler` : ''}</div>
      <div class="fb-text-out">${esc(f.text)}</div>
      <div class="h-actions">
        <button class="btn btn-sm ${f.done ? 'btn-dark' : 'btn-green'}" data-action="fbDone" data-key="${esc(f.key)}">${f.done ? '↩ Wieder offen' : '✓ Erledigt'}</button>
        <button class="btn btn-sm btn-dark" data-action="fbDelete" data-key="${esc(f.key)}">🗑</button>
      </div>
    </div>`).join('')}</div>`;
}
