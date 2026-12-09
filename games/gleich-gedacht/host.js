/* =====================================================================
   Gleich gedacht – Moderation
   ▶ Frage stellen → Handys tippen → ⏹ Eingabe schließen (App gruppiert,
   alles noch verdeckt) → pro Team „▶ Nächste aufdecken“ (Einzelgänger
   zuerst, größte Übereinstimmung zum Schluss) oder 👁 gezielt eine Gruppe.
   Punkte gibt es erst beim Aufdecken.
   Korrektur per Antippen: Antwort A antippen, dann Antwort B → B kommt
   in A's Gruppe. „✂ Trennen“ löst eine Antwort heraus. Die Punkte
   werden bei jeder Änderung neu gerechnet (auch in der Wertung).
   ===================================================================== */

import { autoGroups, isShown, shownPoints, revealOrder } from './index.js';

export default function mount(el, ctx) {
  const { esc, patch, onAction, toast } = ctx.ui;
  el.innerHTML = '<div class="gg-host"></div>';
  const box = el.firstElementChild;
  let busy = false;
  let picked = null;              // { team, uid } – erste angetippte Antwort

  const hg = () => ctx.hostGame();
  const activeTeams = () => {
    const tb = ctx.game().tiebreakTeams;
    return ctx.teams().filter((t) => (!tb || tb[t.id]) && ctx.players(t.id).length);
  };
  const answerOf = (g, uid) => {
    const a = g.inputs?.[uid];
    return a && a.q === g.qNo ? String(a.text || '').trim() : '';
  };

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

  /** Gruppen/Aufgedecktes eines Teams speichern und die Punkte-Differenz verbuchen. */
  async function saveGroups(teamId, groups, shownAdd = []) {
    const g = ctx.game();
    const clean = groups.filter((x) => x.length);
    const shown = { ...(g.shown || {}) };
    const upd = { [`groups/${teamId}`]: clean };
    for (const uid of shownAdd) { shown[uid] = true; upd[`shown/${uid}`] = true; }
    const before = Number(g.pts?.[teamId]) || 0;
    const after = shownPoints(clean, shown);
    upd[`pts/${teamId}`] = after;
    await ctx.updateGame(upd);
    if (after !== before) await ctx.addRoundPoints(teamId, after - before);
  }
  const groupsOf = (team) => (ctx.game().groups?.[team] || []).map((x) => [...x]);

  onAction(box, {
    ask: () => once(async () => {
      const qs = hg().questions || [];
      const qIdx = (hg().qIdx ?? -1) + 1;
      const q = qs[qIdx];
      if (!q) return toast('Keine Fragen mehr übrig. Jetzt „Spiel beenden & werten“.', 'bad');
      picked = null;
      await ctx.updateHostGame({ qIdx });
      await ctx.updateGame({
        step: 'answer', qNo: (ctx.game().qNo || 0) + 1, question: q,
        inputs: null, groups: null, shown: null, pts: null, revealAt: null, inputsOpen: true,
      });
    }),

    reveal: () => once(async () => {
      const g = ctx.game();
      if (g.step !== 'answer') return;
      await ctx.updateGame({ inputsOpen: false });
      const upd = { step: 'reveal', revealAt: ctx.api.TS, shown: null };
      for (const t of activeTeams()) {
        const answers = ctx.players(t.id).map((p) => ({ uid: p.uid, text: answerOf(g, p.uid) })).filter((a) => a.text);
        const groups = revealOrder(autoGroups(answers));
        upd[`groups/${t.id}`] = groups.length ? groups : null;
        upd[`pts/${t.id}`] = 0;
      }
      await ctx.updateGame(upd);
    }),

    // nächste verdeckte Gruppe dieses Teams aufdecken (in Aufdeck-Reihenfolge)
    next: (d) => once(async () => {
      const groups = groupsOf(d.team);
      const grp = groups.find((x) => !isShown(x, ctx.game().shown));
      if (grp) await saveGroups(d.team, groups, grp);
    }),
    // gezielt eine Gruppe aufdecken
    show: (d) => once(async () => {
      const groups = groupsOf(d.team);
      const grp = groups.find((x) => x.includes(d.uid));
      if (grp) await saveGroups(d.team, groups, grp);
    }),
    showAll: () => once(async () => {
      for (const t of activeTeams()) {
        const groups = groupsOf(t.id);
        const hidden = groups.filter((x) => !isShown(x, ctx.game().shown)).flat();
        if (hidden.length) await saveGroups(t.id, groups, hidden);
      }
    }),

    // Antwort antippen: erste = auswählen, zweite (gleiches Team) = zusammenlegen
    pick: (d) => once(async () => {
      const { team, uid } = d;
      if (!picked || picked.team !== team) { picked = { team, uid }; draw(); return; }
      if (picked.uid === uid) { picked = null; draw(); return; }
      const groups = groupsOf(team);
      const from = groups.find((x) => x.includes(uid));
      const to = groups.find((x) => x.includes(picked.uid));
      picked = null;
      if (!from || !to || from === to) { draw(); return; }
      // die ganze Gruppe der zweiten Antwort wandert mit (Gans + Gänse + Weihnachtsgans)
      to.push(...from);
      from.length = 0;
      await saveGroups(team, groups);
    }),

    split: (d) => once(async () => {
      const groups = (ctx.game().groups?.[d.team] || []).map((x) => x.filter((u) => u !== d.uid));
      groups.push([d.uid]);
      picked = null;
      await saveGroups(d.team, groups);
    }),

    cancelPick: () => { picked = null; draw(); },
  });

  function draw() {
    const g = ctx.game();
    if (!g.id) return;
    const dis = g.phase === 'result' ? 'disabled' : '';
    const left = (hg().questions || []).length - ((hg().qIdx ?? -1) + 1);
    const teams = activeTeams();
    const nextBtn = `<button class="btn btn-lg btn-block btn-green" data-action="ask" ${dis || (left ? '' : 'disabled')}>
      ▶ ${g.step === 'idle' ? 'Erste Frage stellen' : 'Nächste Frage'}</button>
      <p class="muted small">Noch ${left} ${left === 1 ? 'Frage' : 'Fragen'}${g.contentSource === 'beispiel' ? ' (Beispielfragen)' : ''}.</p>`;

    if (g.step === 'idle') {
      patch(box, `<div class="panel h-card">
        <p>Alle Teams bekommen gleichzeitig dieselbe Frage. Jede Person tippt geheim eine Antwort.
          Beim Aufdecken bringt jede Antwort, die mit mindestens einer anderen aus dem eigenen Team übereinstimmt, <b>1 Punkt</b>.</p>
        ${nextBtn}</div>`);
      return;
    }

    const head = `<div class="label muted">Frage ${g.qNo}</div><div class="gg-h-q">${esc(g.question || '')}</div>`;

    if (g.step === 'answer') {
      const rows = teams.map((t) => {
        const ps = ctx.players(t.id);
        const done = ps.filter((p) => answerOf(g, p.uid));
        return `<div class="gg-h-team" style="--team:${ctx.teamColor(t.id)}">
          <b><span class="gg-dot"></span>${esc(t.name)}</b> <span class="h-pill ${done.length === ps.length ? 'ok' : ''}">${done.length} / ${ps.length}</span>
          <div class="small muted">${ps.map((p) => `${answerOf(g, p.uid) ? '✔' : '…'} ${esc(p.name)}`).join(' · ')}</div>
        </div>`;
      }).join('');
      const all = teams.every((t) => ctx.players(t.id).every((p) => answerOf(g, p.uid)));
      patch(box, `<div class="panel h-card">${head}
        <div class="gg-h-teams">${rows}</div>
        <button class="btn btn-lg btn-block ${all ? 'btn-green' : 'btn-dark'}" data-action="reveal" ${dis}>⏹ Eingabe schließen</button>
        ${all ? '' : '<p class="muted small">Wer bis dahin nichts getippt hat, bekommt für diese Frage keinen Punkt.</p>'}
      </div>`);
      return;
    }

    // ---- Aufgedeckt: Gruppen je Team, Korrektur per Antippen ----
    let anyHidden = false;
    const rows = teams.map((t) => {
      const groups = g.groups?.[t.id] || [];
      const hidden = groups.filter((grp) => !isShown(grp, g.shown)).length;
      if (hidden) anyHidden = true;
      const missing = ctx.players(t.id).filter((p) => !answerOf(g, p.uid));
      return `<div class="gg-h-team" style="--team:${ctx.teamColor(t.id)}">
        <div class="gg-h-teamhead"><b><span class="gg-dot"></span>${esc(t.name)}</b> <span class="gg-h-pts">+${Number(g.pts?.[t.id]) || 0}</span></div>
        ${hidden ? `<button class="btn btn-block btn-green gg-h-next" data-action="next" data-team="${esc(t.id)}" ${dis}>▶ Nächste aufdecken <small>(noch ${hidden})</small></button>` : '<div class="small muted">✔ Alles aufgedeckt</div>'}
        <div class="gg-h-groups">${groups.map((grp) => `
          <div class="gg-h-group ${grp.length >= 2 ? 'is-match' : ''} ${isShown(grp, g.shown) ? 'is-shown' : 'is-hidden'}">
            ${isShown(grp, g.shown) ? '' : `<button class="gg-h-eye" data-action="show" data-team="${esc(t.id)}" data-uid="${esc(grp[0])}" title="diese Gruppe jetzt aufdecken" ${dis}>👁</button>`}
            ${grp.map((uid) => {
              const isPicked = picked?.team === t.id && picked.uid === uid;
              return `<span class="gg-h-ans ${isPicked ? 'is-picked' : ''}">
                <button class="gg-h-pick" data-action="pick" data-team="${esc(t.id)}" data-uid="${esc(uid)}" ${dis}>
                  ${esc(answerOf(g, uid))} <small>${esc(ctx.player(uid)?.name || '')}</small></button>
                ${grp.length >= 2 ? `<button class="gg-h-split" data-action="split" data-team="${esc(t.id)}" data-uid="${esc(uid)}" title="aus der Gruppe lösen" ${dis}>✂</button>` : ''}
              </span>`;
            }).join('')}
          </div>`).join('') || '<span class="muted small">Keine Antworten.</span>'}
        </div>
        ${missing.length ? `<div class="small muted">Ohne Antwort: ${missing.map((p) => esc(p.name)).join(', ')}</div>` : ''}
      </div>`;
    }).join('');
    patch(box, `<div class="panel h-card">${head}
      <div class="gg-h-help ${picked ? 'is-picking' : ''}">${picked
        ? `<span class="gg-h-help-icon">👉</span><div>Jetzt die Antwort antippen, die zu „<b>${esc(answerOf(g, picked.uid))}</b>“ gehört (gleiches Team).</div>
           <button class="btn btn-sm btn-dark" data-action="cancelPick">Abbrechen</button>`
        : `<span class="gg-h-help-icon">🔗</span><div><b>Gleich gemeint, aber nicht erkannt?</b><br>
           Erst die eine Antwort antippen, dann die andere → zusammengelegt. ✂ trennt wieder.
           <span class="muted">Verdeckte Antworten siehst nur du (blass).</span></div>`}</div>
      <div class="gg-h-teams">${rows}</div>
      ${anyHidden ? `<button class="btn btn-dark btn-block" data-action="showAll" ${dis}>👁 Alles aufdecken</button>` : ''}
      ${nextBtn}
    </div>`);
  }

  const unsub = ctx.subscribe(draw);
  draw();
  return () => unsub();
}
