/* =====================================================================
   Wild Xmas – kleine UI-Helfer (ohne Framework)
   ===================================================================== */

import { THEME } from '../config.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** Text sicher in HTML einsetzen (Schutz vor eingeschleustem HTML). */
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

/**
 * Inhalt eines Elements nur dann neu setzen, wenn er sich geändert hat.
 * Tippt jemand gerade in ein Eingabefeld darin, wird das Update bis zum
 * Verlassen des Feldes aufgeschoben (sonst ginge die Eingabe verloren).
 */
export function patch(el, html) {
  if (!el) return;
  if (el._html === html) return;
  const a = document.activeElement;
  if (a && el.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) {
    el._pending = html;
    if (!el._waitBlur) {
      el._waitBlur = true;
      el.addEventListener('focusout', () => {
        el._waitBlur = false;
        // erst nach dem Fokuswechsel anwenden
        setTimeout(() => { if (el._pending != null) { const h = el._pending; el._pending = null; patch(el, h); } }, 0);
      }, { once: true });
    }
    return;
  }
  el._html = html;
  el._pending = null;
  el.innerHTML = html;
}

/**
 * Klicks per Ereignis-Delegation: <button data-action="foo" data-id="1">
 * ruft handlers.foo(dataset, element, event) auf.
 */
export function onAction(root, handlers) {
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-action]');
    if (!b || !root.contains(b) || b.disabled) return;
    const fn = handlers[b.dataset.action];
    if (!fn) return;
    e.preventDefault();
    Promise.resolve(fn(b.dataset, b, e)).catch((err) => {
      console.error(err);
      toast(fehlertext(err), 'bad');
    });
  });
}

/** Verständliche Fehlermeldung für Nicht-Programmierer. */
export function fehlertext(err) {
  const m = String(err?.message || err || '');
  if (/permission|PERMISSION_DENIED/i.test(m)) return 'Keine Berechtigung – bist du als Moderation angemeldet?';
  if (/network|offline/i.test(m)) return 'Keine Verbindung – bitte kurz warten.';
  return 'Ups: ' + m;
}

let toastHost = null;
/** Kurze Meldung unten einblenden. kind: '' | 'ok' | 'bad' */
export function toast(msg, kind = '') {
  if (!toastHost) {
    toastHost = document.createElement('div');
    toastHost.className = 'toast-host';
    document.body.append(toastHost);
  }
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.textContent = msg;
  toastHost.append(t);
  setTimeout(() => t.remove(), 3200);
}

/**
 * Einfacher Dialog. buttons: [{label, value, cls}]
 * Liefert den value des gewählten Buttons (oder null bei Abbruch).
 */
export function modal({ title = '', html = '', buttons = [{ label: 'OK', value: true }] }) {
  return new Promise((resolve) => {
    const bd = document.createElement('div');
    bd.className = 'modal-backdrop';
    bd.innerHTML = `
      <div class="modal panel" role="dialog" aria-modal="true">
        ${title ? `<h2 class="script gold-text" style="font-size:2.4rem">${esc(title)}</h2>` : ''}
        <div class="modal-body">${html}</div>
        <div class="modal-actions">
          ${buttons.map((b, i) => `<button class="btn ${b.cls || ''}" data-i="${i}">${esc(b.label)}</button>`).join('')}
        </div>
      </div>`;
    const close = (v) => { bd.remove(); resolve(v); };
    bd.addEventListener('click', (e) => {
      if (e.target === bd) return close(null);
      const b = e.target.closest('[data-i]');
      if (b) close(buttons[+b.dataset.i].value);
    });
    document.body.append(bd);
  });
}

export const confirmDialog = (title, text, okLabel = 'Ja', cls = '') =>
  modal({ title, html: `<p>${esc(text)}</p>`, buttons: [{ label: 'Abbrechen', value: false, cls: 'btn-dark' }, { label: okLabel, value: true, cls }] });

/** In die Zwischenablage kopieren (mit Rückfallebene). */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Kopiert! 📋', 'ok');
  } catch {
    window.prompt('Zum Kopieren markieren:', text);
  }
}

/** Zufalls-ID ohne verwechselbare Zeichen (0/O, 1/l …). */
export function rid(n = 8) {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  const a = new Uint32Array(n);
  crypto.getRandomValues(a);
  return [...a].map((x) => abc[x % abc.length]).join('');
}

export const params = () => new URLSearchParams(location.search);

/** Basis-Adresse der App (funktioniert lokal und auf GitHub Pages). */
export const baseUrl = () => new URL('.', location.href).href;

/** Hinweis-Leiste im Demo-Modus. */
export function showDemoBanner() {
  const b = document.createElement('div');
  b.className = 'demo-banner';
  b.textContent = 'DEMO-MODUS · nur in diesem Browser · Firebase noch nicht eingetragen';
  document.body.append(b);
}

/**
 * Avatar einer Person: Selfie (falls vorhanden), sonst Emoji.
 * cls: zusätzliche CSS-Klasse für die Größe (z. B. 'face-sm').
 */
export function face(photo, emoji, cls = '') {
  return photo
    ? `<img class="face ${cls}" src="${esc(photo)}" alt="">`
    : `<span class="face face-emoji ${cls}">${esc(emoji || THEME.face)}</span>`;
}

/** Kurz vibrieren (falls das Handy es kann). */
export function vibrate(pattern) {
  try { navigator.vibrate?.(pattern); } catch { /* egal */ }
}

/** Fenstertitel und Browser-Symbol passend zum Anlass (js/config.js). */
export function applyTheme(view, icon = THEME.icon) {
  document.title = `${THEME.name} – ${view}`;
  const l = document.querySelector('link[rel="icon"]');
  if (l) l.href = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>${icon}</text></svg>`)}`;
}
