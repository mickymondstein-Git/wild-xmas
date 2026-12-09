/* =====================================================================
   Mind the Gap – Moderation
   Wählt, wer dran ist, startet den Song, wertet automatisch aus.
   ===================================================================== */

import { ID, CHOICES } from './index.js';
import { fmtDiff } from './audio.js';
import { syncClock, serverNow } from '../../js/core/clock.js';

export default function mount(el, ctx) {
  const { esc, patch, onAction, toast, confirmDialog } = ctx.ui;
  el.innerHTML = '<div class="rf-host"></div>';
  const box = el.firstElementChild;
  const R = `rooms/${ctx.roomId}`;
  let busy = false;
  let revealing = null;   // playId, der gerade ausgewertet wird
  let picking = false;
  syncClock(ctx.api);

  const songs = () => ctx.hostGame().songs || [];
  const rotate = (arr, k) => (arr.length ? [...arr.slice(k % arr.length), ...arr.slice(0, k % arr.length)] : arr);
  const activeTeams = () => {
    const tb = ctx.game().tiebreakTeams;
    return ctx.teams().filter((t) => (!tb || tb[t.id]) && ctx.players(t.id).length);
  };
  const roundRes = (g) => g.results?.[g.round] || {};
  const pendingTeams = (g) => {
    const done = new Set(Object.values(roundRes(g)).map((r) => r.teamId));
    return rotate(activeTeams(), (g.round || 1) - 1).filter((t) => !done.has(t.id));
  };
  function suggest(g) {
    const team = pendingTeams(g)[0];
    if (!team) return null;
    const ps = rotate(ctx.players(team.id), Math.floor(((g.round || 1) - 1) / Math.max(1, activeTeams().length)));
    return ps.reduce((best, p) => ((g.plays?.[p.uid] || 0) < (g.plays?.[best.uid] || 0) ? p : best), ps[0]);
  }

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

  async function choose(uid) {
    const g = ctx.game();
    const p = ctx.player(uid);
    if (!p) return;
    const free = songs().map((s, i) => i).filter((i) => !g.used?.[i]);
    if (!free.length) return toast('Alle Songs sind gespielt. Jetzt „Spiel beenden & werten“.', 'bad');
    for (let i = free.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [free[i], free[j]] = [free[j], free[i]]; }
    // Selbst ausgewählte Songs (die ersten hostGame().picked) kommen zuerst zur Wahl
    const mine = ctx.hostGame().picked || 0;
    free.sort((a, b) => (a < mine ? 0 : 1) - (b < mine ? 0 : 1));
    const choices = free.slice(0, CHOICES).map((i) => ({ i, titel: songs()[i].titel, interpret: songs()[i].interpret || '' }));
    await ctx.api.update('', {
      [`${R}/gameMedia`]: null,
      [`${R}/game/step`]: 'choose',
      [`${R}/game/turn`]: { uid, teamId: p.teamId },
      [`${R}/game/choices`]: choices,
      [`${R}/game/song`]: null,
      [`${R}/game/reveal`]: null,
      [`${R}/game/inputs`]: null,
      [`${R}/game/playId`]: null,
      [`${R}/game/startAt`]: null,
      [`${R}/game/inputsOpen`]: true,
    });
  }

  async function pick(i) {
    const g = ctx.game();
    if (g.step !== 'choose' || picking) return;
    const s = songs()[i];
    if (!s) return;
    picking = true;
    try {
      await ctx.updateGame({
        step: 'loading', inputsOpen: false, inputs: null,
        song: { i, titel: s.titel, interpret: s.interpret || '', stumm: s.stumm, dauer: s.dauer },
      });
      let media;
      if (s.key) {
        const audio = await ctx.api.get(`libraryMedia/${ID}/${s.key}`);
        if (!audio) {
          await ctx.updateGame({ step: 'choose', inputsOpen: true, song: null });
          return toast(`Zu „${s.titel}“ fehlt die Musik in der Datenbank – bitte einen anderen Song wählen.`, 'bad');
        }
        media = { i, audio };
      } else {
        media = { i, demo: s.demo, refrain: s.refrain, dauer: s.dauer };
      }
      await ctx.api.update('', {
        [`${R}/gameMedia`]: media,
        [`${R}/game/step`]: 'ready',
        [`${R}/game/used/${i}`]: true,
        [`${R}/game/plays/${g.turn.uid}`]: (g.plays?.[g.turn.uid] || 0) + 1,
      });
    } finally {
      picking = false;
    }
  }

  async function play() {
    await syncClock(ctx.api);
    await ctx.updateGame({
      step: 'playing',
      playId: ctx.api.newKey(`${R}/game`),
      startAt: Math.round(serverNow() + 3000),     // 3 s Vorlauf: TV und Handys sind bereit
      inputs: null,
      inputsOpen: true,
      reveal: null,
    });
  }

  async function reveal(tap) {
    const g = ctx.game();
    if (g.step !== 'playing' || revealing === g.playId) return;
    revealing = g.playId;
    // Sind mehrere Moderationsgeräte offen, wertet nur eines (wer zuerst den Abspielvorgang beansprucht).
    const claim = await ctx.api.transaction(ctx.gamePath('revealedFor'), (cur) => (cur === g.playId ? undefined : g.playId));
    if (!claim.committed) return;
    const s = songs()[g.song.i];
    const diff = tap == null ? null : Math.round(tap - (g.startAt + s.refrain * 1000));
    const res = { ...roundRes(g), [g.turn.uid]: { teamId: g.turn.teamId, diff, titel: s.titel } };
    const upd = {
      step: 'revealed', inputsOpen: false,
      reveal: { uid: g.turn.uid, diff, refrain: s.refrain, stumm: s.stumm, at: ctx.api.TS },
      [`results/${g.round}/${g.turn.uid}`]: res[g.turn.uid],
    };
    // Runde komplett? → Sieger: kleinste Abweichung (Gleichstand: alle)
    const done = new Set(Object.values(res).map((r) => r.teamId));
    if (activeTeams().every((t) => done.has(t.id))) {
      const vals = Object.values(res).filter((r) => r.diff != null);
      const best = Math.min(...vals.map((r) => Math.abs(r.diff)));
      const winners = [...new Set(vals.filter((r) => Math.abs(r.diff) === best).map((r) => r.teamId))];
      for (const t of winners) await ctx.addRoundPoints(t, 1);
      if (winners.length) upd[`roundWin/${g.round}`] = Object.fromEntries(winners.map((t) => [t, true]));
    }
    await ctx.updateGame(upd);
  }

  onAction(box, {
    choose: (d) => once(() => choose(d.uid)),
    pick: (d) => once(() => pick(Number(d.i))),
    play: () => once(play),
    // Rückfragen vor der Sperre – sonst zählt die Bedenkzeit zur 8-s-Sicherung
    noBuzz: async () => {
      if (!(await confirmDialog('Ohne Buzz auflösen?', 'Es wurde nicht gedrückt – das zählt in dieser Runde als schlechtestes Ergebnis.', 'Auflösen'))) return;
      await once(() => reveal(null));
    },
    redo: async () => {
      if (!(await confirmDialog('Nochmal spielen?', 'Der Versuch wird gelöscht und der gleiche Song startet neu (z. B. wenn der Ton fehlte).', 'Nochmal'))) return;
      await once(async () => {
        const g = ctx.game();
        await ctx.updateGame({ step: 'ready', reveal: null, inputs: null, [`results/${g.round}/${g.turn.uid}`]: null });
      });
    },
    nextRound: () => once(() => ctx.updateGame({ round: (ctx.game().round || 1) + 1, step: 'idle', turn: null, song: null, reveal: null, choices: null })),
  });

  const unsub = ctx.subscribe((s) => {
    const g = s.game;
    if (!g) return;
    const done = g.phase === 'result';
    const dis = done ? 'disabled' : '';

    // Handy-Eingaben übernehmen
    const inp = g.turn ? g.inputs?.[g.turn.uid] : null;
    if (!done && g.step === 'choose' && inp?.pick != null && g.choices?.some((c) => c.i === inp.pick)) once(() => pick(inp.pick));
    if (!done && g.step === 'playing' && inp?.tap && inp.playId === g.playId) reveal(inp.tap).catch((e) => toast(e.message, 'bad'));

    const res = roundRes(g);
    const pend = pendingTeams(g);
    const roundDone = !pend.length && Object.keys(res).length > 0;
    const sug = suggest(g);
    const left = songs().length - Object.keys(g.used || {}).length;
    const p = g.turn ? ctx.player(g.turn.uid) : null;
    const pname = esc(p?.name || '?');

    const table = activeTeams().map((t) => {
      const e = Object.entries(res).find(([, r]) => r.teamId === t.id);
      const won = g.roundWin?.[g.round]?.[t.id];
      return `<div class="rf-h-row ${won ? 'is-win' : ''}" style="--team:${ctx.teamColor(t.id)}">
        <span class="rf-dot"></span><b>${esc(t.name)}</b>
        <span class="muted">${e ? `${esc(ctx.player(e[0])?.name || '?')} · ${esc(e[1].titel)}` : '–'}</span>
        <span class="rf-h-diff">${e ? esc(fmtDiff(e[1].diff)) : ''}${won ? ' 🏆' : ''}</span></div>`;
    }).join('');

    let main = '';
    if (g.step === 'idle' || g.step === 'revealed') {
      const others = pend.flatMap((t) => ctx.players(t.id)).filter((x) => x.uid !== sug?.uid);
      main = `
        ${g.step === 'revealed' && g.reveal ? `
          <div class="rf-h-result">${pname}: <b>${esc(fmtDiff(g.reveal.diff))}</b></div>` : ''}
        ${roundDone ? `
          <button class="btn btn-lg btn-block btn-green" data-action="nextRound" ${dis}>▶ Runde ${(g.round || 1) + 1} starten</button>`
        : sug ? `
          <button class="btn btn-lg btn-block btn-green" data-action="choose" data-uid="${sug.uid}" ${dis || (left ? '' : 'disabled')}>
            ▶ ${esc(sug.name)} ist dran</button>
          ${others.length ? `<div class="rf-h-others"><span class="muted small">Oder:</span>
            ${others.map((x) => `<button class="btn btn-sm btn-dark" style="--team:${ctx.teamColor(x.teamId)}" data-action="choose" data-uid="${x.uid}" ${dis}>
              <span class="rf-dot"></span>${esc(x.name)}</button>`).join('')}</div>` : ''}`
        : '<p class="muted">Keine Teams mit Mitspielern.</p>'}
        ${g.step === 'revealed' && !g.roundWin?.[g.round] ? `<button class="btn btn-sm btn-dark" data-action="redo" ${dis}>↩ Versuch wiederholen (z. B. Tonproblem)</button>` : ''}`;
    } else if (g.step === 'choose') {
      main = `
        <p class="rf-h-intro">${ctx.face(g.turn.uid, null, 'face-md')} <b>${pname}</b> wählt am Handy … oder du tippst für sie/ihn:</p>
        <div class="rf-h-choices">
          ${(g.choices || []).map((c) => `<button class="btn btn-dark rf-h-choice" data-action="pick" data-i="${c.i}" ${dis}>
            <b>${esc(c.titel)}</b><span class="small">${esc(c.interpret)}</span></button>`).join('')}
        </div>`;
    } else if (g.step === 'loading') {
      main = `<p class="rf-h-intro">⏳ „${esc(g.song?.titel || '')}“ wird an den Fernseher geschickt …</p>`;
    } else if (g.step === 'ready') {
      main = `
        <p class="rf-h-intro"><b>${pname}</b> spielt <b>„${esc(g.song?.titel || '')}“</b> ${g.song?.interpret ? `(${esc(g.song.interpret)})` : ''}</p>
        <button class="btn btn-lg btn-block btn-green" data-action="play" ${dis}>▶ Song abspielen</button>
        <p class="muted small">Nach dem Klick startet der Song nach 3 Sekunden auf dem TV.</p>`;
    } else if (g.step === 'playing') {
      main = `
        <p class="rf-h-intro">🎧 <b>${pname}</b> hört „${esc(g.song?.titel || '')}“ … das Ergebnis kommt automatisch, sobald gedrückt wird.</p>
        <div class="h-actions">
          <button class="btn btn-dark" data-action="noBuzz" ${dis}>⏹ Ohne Buzz auflösen</button>
          <button class="btn btn-dark" data-action="play" ${dis}>🔁 Neu starten</button>
        </div>`;
    }

    patch(box, `
      <div class="panel h-card">
        <div class="label muted">Runde ${g.round || 1} · noch ${left} ${left === 1 ? 'Song' : 'Songs'} ${g.contentSource === 'beispiel' ? '(Testlieder)' : ''}</div>
        <div class="rf-h-table">${table}</div>
        ${main}
      </div>`);
  });

  return () => unsub();
}
