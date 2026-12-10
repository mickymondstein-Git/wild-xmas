/* =====================================================================
   Hitparade – Moderation
   Sieht die ganze Rangliste, wertet jede Antwort mit einem Tipp auf die
   richtige Zeile (oder ❌) und führt durch Spielen, Klauen und
   Aufdecken. Das Startteam wechselt mit jeder Frage. Ein Schritt lässt sich rückgängig machen.
   ===================================================================== */

/** Felder, die ein Schritt ändern kann (für „Rückgängig“). */
const FIELDS = ['step', 'shown', 'control', 'strikes', 'winner', 'bank', 'awardedFor'];

export default function mount(el, ctx) {
  const { esc, patch, onAction, toast, confirmDialog } = ctx.ui;
  el.innerHTML = '<div class="td-host"></div>';
  const box = el.firstElementChild;
  let busy = false;
  let undo = null;            // { fields, award: { team, n } | null }

  const hg = () => ctx.hostGame();
  const questions = () => hg().questions || [];
  const current = () => questions()[hg().qIndex] || null;
  const answers = () => current()?.antworten || [];
  const name = (uid) => ctx.player(uid)?.name || '?';
  const teamName = (id) => ctx.team(id)?.name || '?';
  const otherTeam = (g, t) => (g.teams || []).find((x) => x !== t);
  const bankOf = (shown) => Object.values(shown || {}).filter((s) => s && s.by).length;
  const allShown = (shown) => answers().every((_, i) => shown?.[i]);

  /** Teams, aus denen gewählt werden kann (im Tiebreak nur die gleichauf liegenden). */
  const choosable = () => {
    const tb = ctx.game().tiebreakTeams;
    return ctx.teams().filter((t) => (!tb || tb[t.id]) && ctx.players(t.id).length);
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

  /** Zustand vor einem Schritt merken. */
  function remember(g) {
    const fields = {};
    for (const f of FIELDS) fields[f] = g[f] ?? null;
    undo = { fields, award: null };
  }

  /** Runde beenden: der ganze Topf geht an winner (nur einmal pro Frage). */
  async function finish(g, winner, shown, extra = {}) {
    const bank = bankOf(shown);
    await ctx.updateGame({
      ...extra, shown, step: 'end', winner, bank,
      buzz: null, buzzerOpen: false, lockedPlayers: null,
    });
    const claim = await ctx.api.transaction(ctx.gamePath('awardedFor'), (cur) => (cur === g.qNo ? undefined : g.qNo));
    if (claim.committed && bank > 0) {
      await ctx.addRoundPoints(winner, bank);
      if (undo) undo.award = { team: winner, n: bank };
    }
  }

  /** Startteam einer Frage: abwechselnd A, B, A … (nach Fragenummer). */
  const starter = (teams, qNo) => teams[(qNo - 1) % 2];

  async function startQuestion({ replace = false } = {}) {
    const g = ctx.game();
    const tb = g.tiebreakTeams ? Object.keys(g.tiebreakTeams) : null;
    let teams = g.teams || [];
    if (tb && tb.length === 2 && !(teams.length === 2 && teams.every((t) => tb.includes(t)))) teams = tb;
    if (teams.length !== 2) return toast('Bitte zuerst zwei Teams auswählen.', 'bad');
    const qIndex = (hg().qIndex ?? -1) + 1;
    const q = questions()[qIndex];
    if (!q) return toast('Keine Fragen mehr übrig. Jetzt „Spiel beenden & werten“.', 'bad');
    // „Andere Frage“: gleiche Nummer, gleiches Startteam
    const qNo = replace ? Math.max(1, g.qNo || 1) : (g.qNo || 0) + 1;
    undo = null;
    await ctx.updateHostGame({ qIndex });
    await ctx.updateGame({
      teams, step: 'play', qNo, control: starter(teams, qNo), strikes: 0,
      question: q.frage, source: q.quelle || null, ranks: q.antworten.map((a) => a.rang),
      shown: null, winner: null, bank: null, hit: null, miss: null,
      // Reste des alten Duell-Ablaufs aufräumen
      duel: null, k: null, order: null, turn: null, buzz: null, buzzerOpen: false, lockedPlayers: null,
    });
  }

  /** Eine Antwort werten: i = Zeile der Rangliste oder -1 für ❌. */
  async function judge(i) {
    const g = ctx.game();
    const list = answers();
    if (!list.length) return;
    const shown = { ...(g.shown || {}) };
    const ok = i >= 0 && list[i] && !shown[i];
    if (i >= 0 && !ok) return;
    remember(g);
    const at = ctx.api.TS;

    if (g.step === 'play') {
      if (ok) {
        shown[i] = { text: list[i].text, by: g.control };
        const hit = { i, team: g.control, at };
        if (allShown(shown)) return finish(g, g.control, shown, { hit });
        return ctx.updateGame({ shown, hit });
      }
      const strikes = (g.strikes || 0) + 1;
      return ctx.updateGame({
        strikes, miss: { team: g.control, strikes, at },
        ...(strikes >= 3 ? { step: 'steal' } : {}),
      });
    }

    if (g.step === 'steal') {
      const thief = otherTeam(g, g.control);
      if (ok) {
        shown[i] = { text: list[i].text, by: thief };
        return finish(g, thief, shown, { hit: { i, team: thief, at } });
      }
      return finish(g, g.control, shown, { miss: { team: thief, strikes: 0, at } });
    }
  }

  onAction(box, {
    pickTeam: (d) => once(async () => {
      const g = ctx.game();
      let sel = (g.teams || []).filter((t) => choosable().some((c) => c.id === t));
      if (sel.includes(d.team)) sel = sel.filter((t) => t !== d.team);
      else sel = [...sel, d.team].slice(-2);
      await ctx.updateGame({ teams: sel });
    }),

    start: () => once(startQuestion),

    hit: (d) => once(() => judge(Number(d.i))),
    wrong: () => once(() => judge(-1)),

    // Rückfrage vor der Sperre – sonst zählt die Bedenkzeit zur 8-s-Sicherung
    otherQuestion: async () => {
      if (!(await confirmDialog('Andere Frage?', 'Diese Frage wird übersprungen und nicht mehr gestellt.', 'Andere Frage'))) return;
      await once(() => startQuestion({ replace: true }));
    },

    reveal: (d) => once(async () => {
      const g = ctx.game();
      if (g.step !== 'end') return;
      const list = answers();
      const i = d.i != null ? Number(d.i) : list.findIndex((_, n) => !g.shown?.[n]);
      if (i < 0 || !list[i] || g.shown?.[i]) return;
      undo = null;
      await ctx.updateGame({ [`shown/${i}`]: { text: list[i].text, by: null }, hit: { i, team: null, at: ctx.api.TS } });
    }),

    undo: () => once(async () => {
      if (!undo) return;
      const u = undo;
      undo = null;
      if (u.award) await ctx.addRoundPoints(u.award.team, -u.award.n);
      await ctx.updateGame({ ...u.fields, hit: null, miss: null });
      toast('Letzter Schritt rückgängig gemacht.', 'ok');
    }),
  });

  const unsub = ctx.subscribe((s) => {
    const g = s.game;
    if (!g) return;
    const done = g.phase === 'result';
    const dis = done ? 'disabled' : '';
    const qLeft = questions().length - ((hg().qIndex ?? -1) + 1);
    const [A, B] = g.teams || [];
    const list = answers();
    const shown = g.shown || {};
    const color = (t) => ctx.teamColor(t);
    const chip = (t) => `<span class="td-chip" style="--team:${color(t)}"><span class="td-dot"></span>${esc(teamName(t))}</span>`;

    // ---- Teamwahl (vor der ersten Frage und zwischen den Fragen) ----
    const pickable = choosable();
    const picker = (g.step === 'idle' || g.step === 'end') && (pickable.length > 2 || g.tiebreakTeams) ? `
      <div class="td-h-pick">
        <div class="label muted">Wer spielt? (zwei Teams)</div>
        ${pickable.map((t) => `
          <button class="btn btn-sm ${(g.teams || []).includes(t.id) ? 'btn-green' : 'btn-dark'}" style="--team:${color(t.id)}"
            data-action="pickTeam" data-team="${t.id}" ${dis}><span class="td-dot"></span>${esc(t.name)}</button>`).join('')}
      </div>` : '';
    const startBtn = (label) => `
      <button class="btn btn-lg btn-block btn-green" data-action="start" ${dis || (qLeft && (g.teams || []).length === 2 ? '' : 'disabled')}>${label}</button>
      <p class="muted small">Noch ${qLeft} ${qLeft === 1 ? 'Frage' : 'Fragen'} übrig. ${g.contentSource === 'beispiel' ? '(Beispielfragen)' : ''}</p>`;

    if (g.step === 'idle') {
      patch(box, `<div class="panel h-card">
        <p class="td-h-intro">${A && B ? `${chip(A)} <b>gegen</b> ${chip(B)}` : 'Bitte zwei Teams wählen.'}</p>
        ${picker}
        ${startBtn('▶ Erste Frage')}
      </div>`);
      return;
    }

    // ---- Lage ----
    let status = '';
    let extra = '';
    const canJudge = ['play', 'steal'].includes(g.step);
    if (g.step === 'play') {
      status = `Am Zug: ${chip(g.control)} · ❌ ${g.strikes || 0}/3
        <div class="small muted">Das Team berät sich und nennt dir eine Antwort.</div>`;
    } else if (g.step === 'steal') {
      status = `🦊 <b>Klau-Chance</b> für ${chip(otherTeam(g, g.control))} – eine Antwort, nach Absprache.
        <div class="small muted">Richtig → alle ${bankOf(shown) + 1} Punkte. Falsch → ${bankOf(shown)} für ${esc(teamName(g.control))}.</div>`;
    } else if (g.step === 'end') {
      const missing = list.filter((_, i) => !shown[i]).length;
      status = `🏆 Rundensieg: ${chip(g.winner)} <b>+${g.bank || 0}</b>`;
      extra = `
        ${missing ? `<button class="btn btn-lg btn-block" data-action="reveal" ${dis}>👁 Nächste fehlende Antwort aufdecken (${missing})</button>` : ''}
        ${picker}
        ${startBtn('▶ Nächste Frage')}`;
    }

    // ---- Rangliste ----
    const rows = list.map((a, i) => {
      const s = shown[i];
      const cls = s ? (s.by ? 'is-found' : 'is-revealed') : '';
      const clickable = !s && !done && (canJudge || g.step === 'end');
      const action = g.step === 'end' ? 'reveal' : 'hit';
      return `<${clickable ? `button data-action="${action}" data-i="${i}"` : 'div'} class="td-h-row ${cls}" ${s?.by ? `style="--team:${color(s.by)}"` : ''}>
          <span class="td-h-rank">${a.rang}</span><span class="td-h-text">${esc(a.text)}</span>
          <span class="td-h-tag">${s ? (s.by ? `<span class="td-dot"></span>${esc(teamName(s.by))}` : 'aufgedeckt') : clickable ? (g.step === 'end' ? '👁' : '✔') : ''}</span>
        </${clickable ? 'button' : 'div'}>`;
    }).join('');

    patch(box, `<div class="panel h-card">
      <div class="td-h-head">
        <div class="label muted">Frage ${g.qNo} · ${chip(A)} gegen ${chip(B)} · Topf: <b>${bankOf(shown)}</b></div>
        <div class="td-h-q">${esc(g.question || '')}</div>
        ${current()?.quelle ? `<div class="td-h-source">Quelle: ${esc(current().quelle)}</div>` : ''}
      </div>
      <div class="td-h-status">${status}</div>
      <div class="td-h-board ${canJudge ? 'can-judge' : ''}">${rows}</div>
      ${canJudge ? `<button class="btn btn-lg btn-block btn-red td-h-wrong" data-action="wrong" ${dis}>❌ Falsch</button>` : ''}
      ${extra}
      <div class="h-actions">
        ${g.step === 'play' && !Object.keys(shown).length && !g.strikes && qLeft ? `<button class="btn btn-sm btn-dark" data-action="otherQuestion" ${dis}>🔄 Andere Frage</button>` : ''}
        ${undo && !done ? '<button class="btn btn-sm btn-dark" data-action="undo">↩ Rückgängig</button>' : ''}
      </div>
    </div>`);
  });

  return () => unsub();
}
