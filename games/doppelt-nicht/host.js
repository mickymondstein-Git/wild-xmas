/* =====================================================================
   Doppelt hält schlechter – Moderation
   ▶ Kategorie stellen → 1 Minute tippen (Uhr schließt von selbst, oder
   ⏹ früher schließen) → App prüft (alles noch verdeckt) → pro Team
   „▶ Nächste aufdecken“ (falsche zuerst, gültige zum Schluss) oder alles →
   Zweifelsfälle antippen (richtig ↔ falsch, Punkte rechnen sich neu) →
   📜 Lösung auf dem TV zeigen → nächste Kategorie.
   Die Lösungsliste siehst du schon während des Tippens (nur hier).
   ===================================================================== */

import { ANSWER_MS, matchItem, splitItem, judge, teamPoints, revealOrder } from './index.js';
import { norm } from '../gleich-gedacht/index.js';
import { elapsed } from '../../js/core/live-game.js';

export default function mount(el, ctx) {
  const { esc, patch, onAction, toast } = ctx.ui;
  el.innerHTML = '<div class="dn-host"></div>';
  const box = el.firstElementChild;
  let busy = false;

  const hg = () => ctx.hostGame();
  const cur = () => (hg().cats || [])[hg().qIdx ?? -1] || null;
  const activeTeams = () => {
    const tb = ctx.game().tiebreakTeams;
    return ctx.teams().filter((t) => (!tb || tb[t.id]) && ctx.players(t.id).length);
  };
  const answerOf = (g, uid) => {
    const a = g.inputs?.[uid];
    return a && a.q === g.qNo ? String(a.text || '').trim() : '';
  };
  const left = (g) => (g.timer?.limit || ANSWER_MS) - elapsed(g.timer, ctx.api.now());

  async function once(fn) {
    if (busy) return;
    // Sicherung: Kommt vom Server keine Bestätigung (WLAN weg), Sperre nach 8 s wieder lösen
    const mine = {};
    busy = mine;
    const guard = setTimeout(() => {
      if (busy !== mine) return;
      busy = false;
      toast('Keine Antwort vom Server – Verbindung prüfen, dann nochmal tippen.', 'bad');
    }, 8000);
    try { await fn(); } catch (e) { console.error(e); toast(e.message || 'Das ging schief.', 'bad'); } finally { clearTimeout(guard); if (busy === mine) busy = false; }
  }

  /** Ergebnis eines Teams speichern (optional Antworten aufdecken) und die Punkte-Differenz verbuchen. */
  async function saveResult(teamId, rows, showAdd = []) {
    const g = ctx.game();
    const shown = { ...(g.shown || {}) };
    const upd = { [`result/${teamId}`]: rows.length ? rows : null };
    for (const uid of showAdd) { shown[uid] = true; upd[`shown/${uid}`] = true; }
    const before = Number(g.pts?.[teamId]) || 0;
    const after = teamPoints(rows, shown);
    upd[`pts/${teamId}`] = after;
    await ctx.updateGame(upd);
    if (after !== before) await ctx.addRoundPoints(teamId, after - before);
  }

  async function close() {
    const g = ctx.game();
    if (g.step !== 'answer') return;
    await ctx.updateGame({ inputsOpen: false });
    const c = cur();
    const items = c?.begriffe || [];
    await ctx.updateGame({ step: 'reveal', revealAt: ctx.api.TS, shown: null, solution: items.map((b) => splitItem(b).name), timer: { ...g.timer, running: false } });
    for (const t of activeTeams()) {
      const rows = ctx.players(t.id)
        .map((p) => ({ uid: p.uid, text: answerOf(g, p.uid) }))
        .filter((a) => a.text)
        .map((a) => {
          const i = matchItem(a.text, items);
          return { uid: a.uid, key: i >= 0 ? `i${i}` : `t:${norm(a.text)}`, ok: i >= 0 };
        });
      await saveResult(t.id, revealOrder(rows));
    }
  }

  onAction(box, {
    ask: () => once(async () => {
      const cats = hg().cats || [];
      const qIdx = (hg().qIdx ?? -1) + 1;
      const c = cats[qIdx];
      if (!c) return toast('Keine Kategorien mehr übrig. Jetzt „Spiel beenden & werten“.', 'bad');
      await ctx.updateHostGame({ qIdx });
      await ctx.updateGame({
        step: 'answer', qNo: (ctx.game().qNo || 0) + 1, question: c.kategorie, total: (c.begriffe || []).length,
        inputs: null, result: null, shown: null, pts: null, solution: null, showSolution: null, revealAt: null, inputsOpen: true,
        timer: { running: true, startAt: ctx.api.now(), elapsed: 0, limit: ANSWER_MS },
      });
    }),
    close: () => once(close),
    // Antwort antippen: richtig ↔ falsch
    toggle: (d) => once(async () => {
      const g = ctx.game();
      const rows = (g.result?.[d.team] || []).map((r) => ({ ...r }));
      const r = rows.find((x) => x.uid === d.uid);
      if (!r) return;
      r.ok = !r.ok;
      if (r.ok && !r.key.startsWith('i')) {
        // von Hand für richtig erklärt: passt es doch zu einer Lösung? Sonst eigener Schlüssel (Text)
        const i = matchItem(answerOf(g, r.uid), cur()?.begriffe || []);
        if (i >= 0) r.key = `i${i}`;
      }
      await saveResult(d.team, rows);
    }),
    // nächste verdeckte Antwort dieses Teams aufdecken
    next: (d) => once(async () => {
      const g = ctx.game();
      const rows = g.result?.[d.team] || [];
      const r = rows.find((x) => !g.shown?.[x.uid]);
      if (r) await saveResult(d.team, rows, [r.uid]);
    }),
    showAll: () => once(async () => {
      for (const t of activeTeams()) {
        const g = ctx.game();
        const rows = g.result?.[t.id] || [];
        const hidden = rows.filter((x) => !g.shown?.[x.uid]).map((x) => x.uid);
        if (hidden.length) await saveResult(t.id, rows, hidden);
      }
    }),
    solution: () => once(() => ctx.updateGame({ showSolution: true })),
  });

  function draw() {
    const g = ctx.game();
    if (!g.id) return;
    const dis = g.phase === 'result' ? 'disabled' : '';
    const cats = hg().cats || [];
    const leftCats = cats.length - ((hg().qIdx ?? -1) + 1);
    const teams = activeTeams();
    const nextBtn = `<button class="btn btn-lg btn-block btn-green" data-action="ask" ${dis || (leftCats ? '' : 'disabled')}>
      ▶ ${g.step === 'idle' ? 'Erste Kategorie stellen' : 'Nächste Kategorie'}</button>
      <p class="muted small">Noch ${leftCats} ${leftCats === 1 ? 'Kategorie' : 'Kategorien'}${g.contentSource === 'beispiel' ? ' (Beispiele)' : ''}.</p>`;

    if (g.step === 'idle') {
      patch(box, `<div class="panel h-card">
        <p>Alle Teams bekommen dieselbe Kategorie. Jede Person tippt geheim <b>einen</b> Begriff – 1 Minute.
          <b>1 Punkt</b> für jeden richtigen Begriff, den im Team nur eine Person genannt hat. Doppeltes zählt für keinen.</p>
        ${nextBtn}</div>`);
      return;
    }

    const c = cur();
    const head = `<div class="label muted">Runde ${g.qNo} · ${g.total || 0} Lösungen</div><div class="dn-h-q">${esc(g.question || '')}</div>`;
    const solList = (marks) => `<div class="dn-h-sol">${(c?.begriffe || []).map((b, i) => {
      const m = marks?.[`i${i}`] || [];
      return `<span class="dn-h-solitem ${m.length ? 'is-named' : ''}">${esc(splitItem(b).name)}${m.length ? ` <small>${m.map((x) => `<i style="background:${x}"></i>`).join('')}</small>` : ''}</span>`;
    }).join('')}</div>`;

    if (g.step === 'answer') {
      const ms = Math.max(0, left(g));
      const rows = teams.map((t) => {
        const ps = ctx.players(t.id);
        const done = ps.filter((p) => answerOf(g, p.uid));
        return `<div class="dn-h-team" style="--team:${ctx.teamColor(t.id)}">
          <b><span class="dn-dot"></span>${esc(t.name)}</b> <span class="h-pill ${done.length === ps.length ? 'ok' : ''}">${done.length} / ${ps.length}</span>
          <div class="small muted">${ps.map((p) => `${answerOf(g, p.uid) ? '✔' : '…'} ${esc(p.name)}`).join(' · ')}</div>
        </div>`;
      }).join('');
      const all = teams.every((t) => ctx.players(t.id).every((p) => answerOf(g, p.uid)));
      patch(box, `<div class="panel h-card">${head}
        <div class="dn-h-clock ${ms <= 10000 ? 'is-last' : ''}">⏱ ${Math.ceil(ms / 1000)} s</div>
        <div class="dn-h-teams">${rows}</div>
        <button class="btn btn-lg btn-block ${all ? 'btn-green' : 'btn-dark'}" data-action="close" ${dis}>⏹ Eingabe schließen &amp; auswerten</button>
        <p class="muted small">Nach 1 Minute schließt die Eingabe von selbst.</p>
        <details class="dn-h-details"><summary class="small">Lösung (nur für dich)</summary>${solList()}</details>
      </div>`);
      return;
    }

    // ---- Ausgewertet ----
    const marks = {};
    let anyHidden = false;
    const rows = teams.map((t) => {
      const res = judge(g.result?.[t.id] || []);
      for (const r of res) if (r.ok) (marks[r.key] = marks[r.key] || []).push(ctx.teamColor(t.id));
      const missing = ctx.players(t.id).filter((p) => !answerOf(g, p.uid));
      const hidden = res.filter((r) => !g.shown?.[r.uid]).length;
      if (hidden) anyHidden = true;
      return `<div class="dn-h-team" style="--team:${ctx.teamColor(t.id)}">
        <div class="dn-h-teamhead"><b><span class="dn-dot"></span>${esc(t.name)}</b> <span class="dn-h-pts">+${Number(g.pts?.[t.id]) || 0}</span></div>
        ${hidden ? `<button class="btn btn-block btn-green" data-action="next" data-team="${esc(t.id)}" ${dis}>▶ Nächste aufdecken <small>(noch ${hidden})</small></button>` : res.length ? '<div class="small muted">✔ Alles aufgedeckt</div>' : ''}
        <div class="dn-h-ans">${res.map((r) => `
          <button class="dn-h-a is-${r.status} ${g.shown?.[r.uid] ? '' : 'is-hidden'}" data-action="toggle" data-team="${esc(t.id)}" data-uid="${esc(r.uid)}" ${dis}>
            ${r.status === 'ok' ? '✓' : r.status === 'dup' ? '⧉' : '✗'} ${esc(answerOf(g, r.uid))} <small>${esc(ctx.player(r.uid)?.name || '')}</small>
          </button>`).join('') || '<span class="muted small">Keine Antworten.</span>'}</div>
        ${missing.length ? `<div class="small muted">Ohne Antwort: ${missing.map((p) => esc(p.name)).join(', ')}</div>` : ''}
      </div>`;
    }).join('');
    patch(box, `<div class="panel h-card">${head}
      <p class="small dn-h-help">Verdeckte Antworten siehst nur du (blass). ✓ zählt · ⧉ doppelt im Team (zählt nicht) · ✗ falsch. Antippen = richtig ↔ falsch umschalten, die Punkte rechnen sich neu.</p>
      <div class="dn-h-teams">${rows}</div>
      ${anyHidden ? `<button class="btn btn-dark btn-block" data-action="showAll" ${dis}>👁 Alles aufdecken</button>` : ''}
      ${g.showSolution ? '<p class="small muted">📜 Lösung steht auf dem TV.</p>' : `<button class="btn btn-block btn-dark" data-action="solution" ${dis}>📜 Komplette Lösung auf dem TV zeigen</button>`}
      ${solList(marks)}
      ${nextBtn}
    </div>`);
  }

  const unsub = ctx.subscribe(draw);
  const iv = setInterval(() => {
    const g = ctx.game();
    if (g.step !== 'answer') return;
    if (left(g) <= 0 && !busy) once(close);
    else draw();
  }, 500);
  draw();
  return () => { unsub(); clearInterval(iv); };
}
