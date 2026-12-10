/* =====================================================================
   Doppelt hält schlechter – TV
   Kategorie groß, während des Tippens die Uhr (1:00) und pro Team die
   Gesichter, die schon getippt haben. Nach dem Schließen je Team verdeckte
   Karten („?“), die Moderation deckt eine nach der anderen auf:
   ✓ grün (+1), doppelt durchgestrichen, falsch rot.
   Auf Kommando die komplette Lösungsliste (Genanntes leuchtet).
   ===================================================================== */

import { freshIn } from '../../js/core/fx.js';
import { ANSWER_MS, judge } from './index.js';
import { elapsed } from '../../js/core/live-game.js';

export default function mount(el, ctx) {
  const { esc, patch, addBulbs } = ctx.ui;
  const { play } = ctx.sound;
  el.innerHTML = `
    <div class="dn-tv">
      <div class="dn-top label"></div>
      <div class="marquee dn-qframe"><div class="marquee-inner dn-qinner"><div class="dn-question"></div></div></div>
      <div class="dn-stage"></div>
    </div>`;
  addBulbs(el.querySelector('.dn-qframe'), { spacing: 34, size: 13 });
  const $ = (s) => el.querySelector(s);
  let prev = null;
  let lastSec = null;

  const tick = () => {
    const g = ctx.game();
    const c = el.querySelector('.dn-clock');
    if (!c || g.step !== 'answer') return;
    const ms = Math.max(0, (g.timer?.limit || ANSWER_MS) - elapsed(g.timer, ctx.api.now()));
    const sec = Math.ceil(ms / 1000);
    c.textContent = ms > 0 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : 'ZEIT!';
    c.classList.toggle('is-last', ms > 0 && ms <= 10000);
    if (sec !== lastSec && sec <= 5 && sec > 0) play('tick');
    lastSec = sec;
  };

  const unsub = ctx.subscribe((s) => {
    const g = s.game;
    if (!g) return;
    const mod = ctx.moderator;
    const tb = g.tiebreakTeams;
    const teams = ctx.teams().filter((t) => (!tb || tb[t.id]) && ctx.players(t.id).length);
    const answerOf = (uid) => {
      const a = g.inputs?.[uid];
      return a && a.q === g.qNo ? String(a.text || '').trim() : '';
    };
    const ptsSum = Object.values(g.pts || {}).reduce((a, b) => a + (Number(b) || 0), 0);

    if (prev) {
      if (g.step === 'answer' && prev.qNo !== g.qNo) { mod?.release(); mod?.react('ansage', 2400); setTimeout(() => ctx.moderator?.hold('spannung'), 2500); }
      if (g.step === 'reveal' && prev.step !== 'reveal') { mod?.release(); play('reveal'); mod?.hold('spannung'); }
      if (g.step === 'reveal' && prev.step === 'reveal') {
        const fresh = Object.keys(g.shown || {}).filter((u) => !prev.shown[u]);
        if (fresh.length === 1) {
          const r = teams.flatMap((t) => judge(g.result?.[t.id] || [])).find((x) => x.uid === fresh[0]);
          if (r?.status === 'ok') { play('correct'); mod?.release(); mod?.react('richtig', 2400); }
          else if (r?.status === 'dup') play('pop');
          else { play('wrong'); mod?.release(); mod?.react('falsch', 2000); }
        } else if (fresh.length > 1) { play('tusch'); mod?.release(); mod?.react(ptsSum ? 'richtig' : 'falsch', 2600); }
      }
      if (g.showSolution && !prev.showSolution) play('tusch');
    } else if (g.step === 'answer') mod?.hold('spannung');
    prev = { step: g.step, qNo: g.qNo, showSolution: !!g.showSolution, shown: { ...(g.shown || {}) } };

    patch($('.dn-top'), g.step === 'idle' ? '' : `🧩 Runde ${g.qNo} · ${g.total || 0} Lösungen${g.step === 'answer' ? ' · jede Person tippt EINEN Begriff' : ''}`);
    const q = g.step === 'idle' ? 'Doppelt hält schlechter – nennt jeder etwas anderes?' : (g.question || '');
    const qEl = $('.dn-question');
    qEl.classList.toggle('is-waiting', g.step === 'idle');
    qEl.classList.toggle('is-long', q.length > 60);
    patch(qEl, esc(q));
    freshIn(qEl, g.step === 'idle' ? '' : q);

    let stage = '';
    if (g.step === 'idle') {
      stage = '<div class="dn-idle">🧩</div><div class="dn-idle-text">Jeder richtige Begriff = 1 Punkt – aber nur, wenn ihn im Team sonst keiner nennt!</div>';
    } else if (g.step === 'answer') {
      stage = `<div class="dn-clock"></div>
        <div class="dn-progress">${teams.map((t) => {
          const ps = ctx.players(t.id);
          const n = ps.filter((p) => answerOf(p.uid)).length;
          return `<div class="dn-prog-team ${n === ps.length ? 'is-done' : ''}" style="--team:${ctx.teamColor(t.id)}">
            <div class="dn-prog-name"><span class="dn-dot"></span>${esc(t.name)}</div>
            <div class="dn-prog-faces">${ps.map((p) => `<span class="dn-prog-face ${answerOf(p.uid) ? 'is-in' : ''}">${ctx.face(p.uid, null, 'dn-face')}</span>`).join('')}</div>
          </div>`;
        }).join('')}</div>`;
    } else if (g.showSolution) {
      const named = {};
      for (const t of teams) for (const r of judge(g.result?.[t.id] || [])) if (r.ok && r.key.startsWith('i')) (named[r.key] = named[r.key] || []).push({ color: ctx.teamColor(t.id), status: r.status });
      const sol = g.solution || [];
      stage = `<div class="dn-sol ${sol.length > 12 ? 'is-many' : ''}">${sol.map((name, i) => {
        const n = named[`i${i}`] || [];
        return `<div class="dn-sol-item ${n.length ? 'is-named' : ''}" style="--d:${(i * 0.08).toFixed(2)}s">
          ${esc(name)}${n.length ? `<span class="dn-sol-dots">${n.map((x) => `<i style="--team:${x.color}" class="${x.status === 'dup' ? 'is-dup' : ''}"></i>`).join('')}</span>` : ''}
        </div>`;
      }).join('')}</div>`;
    } else {
      stage = `<div class="dn-reveal" data-n="${teams.length}">${teams.map((t) => {
        const res = judge(g.result?.[t.id] || []);
        return `<div class="dn-col" style="--team:${ctx.teamColor(t.id)}">
          <div class="dn-col-head"><span class="dn-dot"></span>${esc(t.name)} <b class="dn-col-pts">+${Number(g.pts?.[t.id]) || 0}</b></div>
          <div class="dn-col-ans">${res.map((r) => (!g.shown?.[r.uid] ? `
            <div class="dn-card is-hidden">
              <span class="dn-card-face">${ctx.face(r.uid, null, 'dn-face')}</span>
              <span class="dn-card-text">?</span>
            </div>` : `
            <div class="dn-card is-${r.status}">
              <span class="dn-card-face">${ctx.face(r.uid, null, 'dn-face')}</span>
              <span class="dn-card-text">${esc(answerOf(r.uid))}</span>
              <span class="dn-card-tag">${r.status === 'ok' ? '+1' : r.status === 'dup' ? 'doppelt!' : '✗'}</span>
            </div>`)).join('') || '<div class="dn-card is-wrong"><span class="dn-card-text">– keine Antworten –</span></div>'}
          </div>
        </div>`;
      }).join('')}</div>`;
    }
    patch($('.dn-stage'), stage);
    tick();
  });

  const iv = setInterval(tick, 200);
  return () => { unsub(); clearInterval(iv); ctx.moderator?.release(); };
}
