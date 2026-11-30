/* =====================================================================
   Top Secret – Moderation
   Sieht die ganze Rangliste, wertet jede Antwort mit einem Tipp auf die
   richtige Zeile (oder ❌) und führt durch Duell, Spielen, Klauen und
   Aufdecken. Ein Schritt lässt sich rückgängig machen.
   ===================================================================== */

import { topRank } from './index.js';

/** Felder, die ein Schritt ändern kann (für „Rückgängig“). */
const FIELDS = ['step', 'shown', 'duel', 'control', 'order', 'turn', 'strikes', 'winner', 'bank',
  'buzz', 'buzzerOpen', 'lockedPlayers', 'k', 'awardedFor'];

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
    busy = true;
    try { await fn(); } catch (e) { console.error(e); toast(e.message || 'Das ging schief.', 'bad'); } finally { busy = false; }
  }

  /** Zustand vor einem Schritt merken. */
  function remember(g) {
    const fields = {};
    for (const f of FIELDS) fields[f] = g[f] ?? null;
    undo = { fields, award: null };
  }

  /** Duell-Paar Nummer k: reihum aus beiden Teams. */
  function pair(g, k) {
    const [A, B] = g.teams || [];
    const pa = ctx.players(A);
    const pb = ctx.players(B);
    if (!pa.length || !pb.length) return null;
    return { a: pa[k % pa.length].uid, b: pb[k % pb.length].uid, first: null };
  }

  /** Alle außer den beiden Duellanten sperren. */
  function locks(duel) {
    const l = {};
    for (const uid of Object.keys(ctx.state.players || {})) if (uid !== duel.a && uid !== duel.b) l[uid] = true;
    return l;
  }

  function duelFields(g) {
    const k = g.k || 0;
    const duel = pair(g, k);
    if (!duel) throw new Error('Beide Teams brauchen mindestens eine Person.');
    return { duel, k: k + 1, buzz: null, buzzerOpen: true, lockedPlayers: locks(duel) };
  }

  const buzzOf = (uid, teamId) => {
    const p = ctx.player(uid);
    return { uid, teamId, name: p?.name || '?', emoji: p?.emoji || '', at: ctx.api.now() };
  };

  /** Ein Team hat das Duell gewonnen und spielt jetzt reihum. */
  function controlFields(g, team, duellist, shown) {
    const members = ctx.players(team).map((p) => p.uid);
    const at = members.indexOf(duellist);
    const order = at < 0 ? members : [...members.slice(at + 1), ...members.slice(0, at + 1)];
    return {
      step: 'play', control: team, order, turn: 0, strikes: 0,
      buzz: null, buzzerOpen: false, lockedPlayers: null, shown,
    };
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

  async function startQuestion({ replace = false } = {}) {
    const g0 = ctx.game();
    // „Andere Frage“: gleiche Nummer, gleiches Duell-Paar
    const g = replace ? { ...g0, qNo: Math.max(0, (g0.qNo || 1) - 1), k: Math.max(0, (g0.k || 1) - 1) } : g0;
    const tb = g.tiebreakTeams ? Object.keys(g.tiebreakTeams) : null;
    let teams = g.teams || [];
    if (tb && tb.length === 2 && !(teams.length === 2 && teams.every((t) => tb.includes(t)))) teams = tb;
    if (teams.length !== 2) return toast('Bitte zuerst zwei Teams auswählen.', 'bad');
    const qIndex = (hg().qIndex ?? -1) + 1;
    const q = questions()[qIndex];
    if (!q) return toast('Keine Fragen mehr übrig. Jetzt „Spiel beenden & werten“.', 'bad');
    const gg = { ...g, teams };
    const d = duelFields(gg);
    undo = null;
    await ctx.updateHostGame({ qIndex });
    await ctx.updateGame({
      ...d, teams, step: 'duel', qNo: (g.qNo || 0) + 1,
      question: q.frage, ranks: q.antworten.map((a) => a.rang),
      shown: null, control: null, order: null, turn: 0, strikes: 0,
      winner: null, bank: null, hit: null, miss: null,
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

    if (g.step === 'duel') {
      const d = g.duel || {};
      if (!g.buzz) return toast('Erst muss jemand buzzern (oder „war zuerst“ antippen).', 'bad');
      const team = g.buzz.teamId;
      const uid = g.buzz.uid;
      if (ok) shown[i] = { text: list[i].text, by: team };
      const hitMiss = ok ? { hit: { i, team, at } } : { miss: { team, strikes: 0, at } };

      if (!d.first) {
        if (ok && list[i].rang === topRank(g.ranks || list.map((a) => a.rang))) {
          // Platz 1 getroffen → Team spielt
          const f = controlFields(g, team, uid, shown);
          if (allShown(shown)) return finish(g, team, shown, hitMiss);
          return ctx.updateGame({ ...f, ...hitMiss });
        }
        // Jetzt darf die andere Person
        const otherUid = uid === d.a ? d.b : d.a;
        return ctx.updateGame({
          ...hitMiss, shown,
          duel: { ...d, first: { uid, team, i: ok ? i : -1 } },
          buzz: buzzOf(otherUid, otherTeam(g, team)), buzzerOpen: false,
        });
      }

      // Zweite Antwort im Duell
      const first = d.first;
      let winner = null;
      let duellist = null;
      if (ok && (first.i < 0 || list[i].rang < list[first.i].rang)) { winner = team; duellist = uid; }
      else if (first.i >= 0) { winner = first.team; duellist = first.uid; }
      if (!winner) {
        // Beide daneben → nächstes Paar
        return ctx.updateGame({ ...hitMiss, shown, ...duelFields(g) });
      }
      if (allShown(shown)) return finish(g, winner, shown, hitMiss);
      return ctx.updateGame({ ...controlFields(g, winner, duellist, shown), ...hitMiss });
    }

    if (g.step === 'play') {
      const turn = (g.turn || 0) + 1;
      if (ok) {
        shown[i] = { text: list[i].text, by: g.control };
        const hit = { i, team: g.control, at };
        if (allShown(shown)) return finish(g, g.control, shown, { hit, turn });
        return ctx.updateGame({ shown, turn, hit });
      }
      const strikes = (g.strikes || 0) + 1;
      return ctx.updateGame({
        strikes, turn, miss: { team: g.control, strikes, at },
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

    first: (d) => once(async () => {
      const g = ctx.game();
      if (g.step !== 'duel' || g.buzz) return;
      const team = ctx.player(d.uid)?.teamId;
      await ctx.updateGame({ buzz: buzzOf(d.uid, team), buzzerOpen: false });
    }),

    hit: (d) => once(() => judge(Number(d.i))),
    wrong: () => once(() => judge(-1)),

    nextPair: () => once(async () => {
      const g = ctx.game();
      if (g.step !== 'duel') return;
      remember(g);
      await ctx.updateGame(duelFields(g));
    }),

    otherQuestion: () => once(async () => {
      if (!(await confirmDialog('Andere Frage?', 'Diese Frage wird übersprungen und nicht mehr gestellt.', 'Andere Frage'))) return;
      await startQuestion({ replace: true });
    }),

    skipPlayer: () => once(async () => {
      const g = ctx.game();
      if (g.step !== 'play') return;
      remember(g);
      await ctx.updateGame({ turn: (g.turn || 0) + 1 });
    }),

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
    const d = g.duel || {};
    let status = '';
    let extra = '';
    const canJudge = ['duel', 'play', 'steal'].includes(g.step) && (g.step !== 'duel' || !!g.buzz);
    if (g.step === 'duel') {
      if (!g.buzz) {
        status = `⚡ <b>Duell:</b> ${ctx.face(d.a, null, 'face-sm')} ${esc(name(d.a))} gegen ${ctx.face(d.b, null, 'face-sm')} ${esc(name(d.b))}
          <div class="small muted">${g.buzzerOpen ? '🟢 Buzzer frei – wer zuerst drückt, antwortet.' : ''}</div>`;
        extra = `<div class="h-actions"><span class="muted small">Ohne Buzzer:</span>
          <button class="btn btn-sm btn-dark" data-action="first" data-uid="${d.a}" ${dis}>${esc(name(d.a))} war zuerst</button>
          <button class="btn btn-sm btn-dark" data-action="first" data-uid="${d.b}" ${dis}>${esc(name(d.b))} war zuerst</button></div>`;
      } else if (!d.first) {
        status = `🔔 ${ctx.face(g.buzz.uid, null, 'face-sm')} <b>${esc(g.buzz.name)}</b> antwortet <span class="muted small">(${esc(teamName(g.buzz.teamId))})</span>
          <div class="small muted">Platz ${topRank(g.ranks || [1])} → ihr Team spielt sofort.</div>`;
      } else {
        const fi = d.first.i;
        status = `🎯 ${ctx.face(g.buzz.uid, null, 'face-sm')} <b>${esc(g.buzz.name)}</b> darf kontern <span class="muted small">(${esc(teamName(g.buzz.teamId))})</span>
          <div class="small muted">${fi >= 0 ? `Muss besser sein als Platz ${list[fi]?.rang} (${esc(list[fi]?.text || '')}).` : 'Erste Antwort war falsch – jede richtige Antwort reicht.'}</div>`;
      }
    } else if (g.step === 'play') {
      const uid = g.order?.length ? g.order[(g.turn || 0) % g.order.length] : null;
      status = `${chip(g.control)} spielt · ❌ ${g.strikes || 0}/3
        <div class="td-h-now">Jetzt: ${uid ? `${ctx.face(uid, null, 'face-sm')} <b>${esc(name(uid))}</b>` : '–'}</div>`;
      extra = `<div class="h-actions"><button class="btn btn-sm btn-dark" data-action="skipPlayer" ${dis}>⏭ ${esc(name(uid))} überspringen</button></div>`;
    } else if (g.step === 'steal') {
      status = `🦊 ${chip(otherTeam(g, g.control))} darf <b>klauen</b> – eine Antwort, nach Absprache.
        <div class="small muted">Richtig → alle ${bankOf(shown) + 1} Punkte. Falsch → ${esc(teamName(g.control))} bekommt ${bankOf(shown)}.</div>`;
    } else if (g.step === 'end') {
      const missing = list.filter((_, i) => !shown[i]).length;
      status = `🏆 ${chip(g.winner)} gewinnt die Runde: <b>+${g.bank || 0}</b>`;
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
      </div>
      <div class="td-h-status">${status}</div>
      <div class="td-h-board ${canJudge ? 'can-judge' : ''}">${rows}</div>
      ${canJudge ? `<button class="btn btn-lg btn-block btn-red td-h-wrong" data-action="wrong" ${dis}>❌ Falsch</button>` : ''}
      ${extra}
      <div class="h-actions">
        ${g.step === 'duel' ? `<button class="btn btn-sm btn-dark" data-action="nextPair" ${dis}>👥 Nächstes Paar</button>` : ''}
        ${g.step === 'duel' && !Object.keys(shown).length && !g.buzz && qLeft ? `<button class="btn btn-sm btn-dark" data-action="otherQuestion" ${dis}>🔄 Andere Frage</button>` : ''}
        ${undo && !done ? '<button class="btn btn-sm btn-dark" data-action="undo">↩ Rückgängig</button>' : ''}
      </div>
    </div>`);
  });

  return () => unsub();
}
