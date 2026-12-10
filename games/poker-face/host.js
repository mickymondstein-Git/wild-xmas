/* =====================================================================
   Poker Face – Moderation
   Wählt das erzählende Team, sieht die geheimen Rollen (genau EIN Lügner
   pro Team und Runde), schaltet die Geschichten weiter, tippt danach je
   ratendem Team den Tipp „Wer lügt?“ ein und löst einmal auf.
   ===================================================================== */

import { ROLLE, shuffle } from './index.js';

export default function mount(el, ctx) {
  const { esc, patch, onAction, toast, confirmDialog } = ctx.ui;
  el.innerHTML = '<div class="pf-host"></div>';
  const box = el.firstElementChild;
  const R = `rooms/${ctx.roomId}`;
  let busy = false;

  const hg = () => ctx.hostGame();
  const questions = () => hg().questions || [];
  /** Teams, die gerade mitspielen (im Tiebreak nur die gleichauf liegenden). */
  const activeTeams = () => {
    const tb = ctx.game().tiebreakTeams;
    return ctx.teams().filter((t) => !tb || tb[t.id]);
  };
  const guessTeams = (g) => activeTeams().filter((t) => t.id !== g.tellTeam);
  /** Vorschlag: das Team, das am seltensten erzählt hat (bei Gleichstand das nächste nach dem letzten). */
  function suggestTeam(g) {
    const ts = activeTeams().filter((t) => ctx.players(t.id).length);
    if (!ts.length) return null;
    const told = g.told || {};
    const last = ts.findIndex((t) => t.id === g.tellTeam);
    const ordered = last < 0 ? ts : [...ts.slice(last + 1), ...ts.slice(0, last + 1)];
    return ordered.reduce((best, t) => ((told[t.id] || 0) < (told[best.id] || 0) ? t : best), ordered[0]);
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

  async function startRound(teamId) {
    const g = ctx.game();
    const team = ctx.team(teamId);
    const members = ctx.players(teamId);
    if (!team || !members.length) return toast('Dieses Team hat keine Mitspieler.', 'bad');
    const qIndex = (hg().qIndex ?? -1) + 1;
    const q = questions()[qIndex];
    if (!q) return toast('Keine Fragen mehr übrig. Jetzt „Spiel beenden & werten“.', 'bad');
    const round = (g.round || 0) + 1;
    const tellers = shuffle(members.map((p) => p.uid));
    // Genau ein Lügner pro Team und Runde – alle anderen erzählen die Wahrheit
    const liar = tellers[Math.floor(Math.random() * tellers.length)];
    const roles = {};
    const priv = {};
    for (const uid of tellers) {
      roles[uid] = uid === liar ? 'luege' : 'wahrheit';
      priv[uid] = { pf: { rolle: roles[uid], round } };
    }
    await ctx.api.update('', {
      [`hostOnly/${ctx.roomId}/game/roles`]: roles,
      [`hostOnly/${ctx.roomId}/game/qIndex`]: qIndex,
      [`${R}/private`]: priv,
      [`${R}/game/step`]: 'story',
      [`${R}/game/round`]: round,
      [`${R}/game/tellTeam`]: teamId,
      [`${R}/game/question`]: q.frage,
      [`${R}/game/tellers`]: tellers,
      [`${R}/game/tellerIdx`]: 0,
      [`${R}/game/guesses`]: null,
      [`${R}/game/reveal`]: null,
      [`${R}/game/told/${teamId}`]: ((g.told || {})[teamId] || 0) + 1,
    });
  }

  onAction(box, {
    start: (d) => once(() => startRound(d.team)),

    otherQuestion: () => once(async () => {
      const qIndex = (hg().qIndex ?? -1) + 1;
      const q = questions()[qIndex];
      if (!q) return toast('Keine weiteren Fragen übrig.', 'bad');
      await ctx.updateHostGame({ qIndex });
      await ctx.updateGame({ question: q.frage });
    }),

    guess: (d) => once(async () => {
      const g = ctx.game();
      if (g.step !== 'guess') return;
      const cur = g.guesses?.[d.team];
      await ctx.updateGame({ [`guesses/${d.team}`]: cur === d.uid ? null : d.uid });
    }),

    reveal: () => once(async () => {
      const g = ctx.game();
      if (g.step !== 'guess') return;
      const roles = hg().roles || {};
      const liar = Object.keys(roles).find((u) => roles[u] === 'luege');
      if (!liar) return toast('Lügner nicht gefunden.', 'bad');
      const right = {};
      let fooled = 0;
      for (const t of guessTeams(g)) {
        const tip = g.guesses?.[t.id];
        if (!tip) continue;
        right[t.id] = tip === liar;
        if (!right[t.id]) fooled++;
      }
      // Erst die Auflösung, dann die Punkte – der TV hält sie während des Trommelwirbels zurück
      await ctx.updateGame({ step: 'revealed', reveal: { uid: liar, rolle: 'luege', right, fooled, at: ctx.api.TS } });
      for (const [tid, ok] of Object.entries(right)) if (ok) await ctx.addRoundPoints(tid, 1);
      if (fooled) await ctx.addRoundPoints(g.tellTeam, fooled);
    }),

    // Rückfrage vor der Sperre – sonst zählt die Bedenkzeit zur 8-s-Sicherung
    skip: async () => {
      const g0 = ctx.game();
      const u = g0.tellers?.[g0.tellerIdx];
      const p = ctx.player(u);
      const isLiar = hg().roles?.[u] === 'luege';
      if (!(await confirmDialog('Überspringen?', `${p?.name || 'Diese Person'} erzählt in dieser Runde nicht.${isLiar ? ' Achtung: Das ist der Lügner – geraten wird trotzdem.' : ''}`, 'Überspringen'))) return;
      await once(() => advance());
    },

    nextTeller: () => once(() => advance()),
  });

  /** Zur nächsten Geschichte – nach der letzten wird geraten. */
  async function advance() {
    const g = ctx.game();
    if (g.step !== 'story') return;
    const next = (g.tellerIdx || 0) + 1;
    if (next < (g.tellers?.length || 0)) await ctx.updateGame({ tellerIdx: next });
    else await ctx.updateGame({ step: 'guess', guesses: null });
  }

  const unsub = ctx.subscribe((s) => {
    const g = s.game;
    if (!g) return;
    const done = g.phase === 'result';
    const dis = done ? 'disabled' : '';
    const qLeft = questions().length - ((hg().qIndex ?? -1) + 1);
    const sug = suggestTeam(g);
    const between = g.step === 'idle' || g.step === 'revealed';

    const teamPicker = () => `
      ${sug ? `<button class="btn btn-lg btn-block btn-green" data-action="start" data-team="${sug.id}" ${dis || (qLeft ? '' : 'disabled')}>
        ▶ Erzählrunde: ${esc(sug.name)}</button>` : '<p class="muted">Keine Teams mit Mitspielern.</p>'}
      <div class="pf-h-others">
        <span class="muted small">Oder ein anderes Team:</span>
        ${activeTeams().filter((t) => t.id !== sug?.id && ctx.players(t.id).length).map((t) => `
          <button class="btn btn-sm btn-dark" style="--team:${ctx.teamColor(t.id)}" data-action="start" data-team="${t.id}" ${dis || (qLeft ? '' : 'disabled')}>
            <span class="pf-dot"></span>${esc(t.name)}</button>`).join('')}
      </div>
      <p class="muted small">Noch ${qLeft} ${qLeft === 1 ? 'Frage' : 'Fragen'} übrig. ${g.contentSource === 'beispiel' ? '(Beispielfragen)' : ''}</p>`;

    let main = '';
    if (g.step === 'idle') {
      main = `<p class="pf-h-intro">Wähle das Team, das zuerst erzählt. Die Rollen landen dann geheim auf den Handys.</p>${teamPicker()}`;
    } else {
      const team = ctx.team(g.tellTeam);
      const roles = hg().roles || {};
      const uid = g.tellers?.[g.tellerIdx];
      const p = ctx.player(uid);
      const gts = guessTeams(g);
      const allIn = gts.every((t) => g.guesses?.[t.id]);
      const someIn = gts.some((t) => g.guesses?.[t.id]);
      const last = (g.tellerIdx || 0) >= (g.tellers?.length || 0) - 1;

      const order = (g.tellers || []).map((u, i) => {
        const r = roles[u];
        const st = g.step !== 'story' || i < g.tellerIdx ? 'is-done' : i === g.tellerIdx ? 'is-now' : '';
        return `<li class="pf-h-teller ${st}">${ctx.face(u, null, 'face-sm')} ${esc(ctx.player(u)?.name || '?')}
          <span class="pf-h-role pf-${r}">${ROLLE[r]?.icon || ''} ${esc(ROLLE[r]?.label || '?')}</span></li>`;
      }).join('');

      let story = '';
      if (g.step === 'story' && p) {
        story = `
          <div class="pf-h-now" style="--team:${ctx.teamColor(g.tellTeam)}">
            <div class="pf-h-now-who">${ctx.face(uid, null, 'face-lg')} <div><b>${esc(p.name)}</b> erzählt
              <div class="pf-h-role pf-${roles[uid]}">geheim: ${ROLLE[roles[uid]]?.icon} ${esc(ROLLE[roles[uid]]?.label || '?')}</div></div></div>
          </div>
          <button class="btn btn-lg btn-block btn-green" data-action="nextTeller" ${dis}>
            ${last ? '✋ Alle haben erzählt – jetzt raten' : `▶ Nächste Geschichte: ${esc(ctx.player(g.tellers[g.tellerIdx + 1])?.name || '?')}`}</button>
          <div class="h-actions">
            ${g.tellerIdx === 0 ? `<button class="btn btn-sm btn-dark" data-action="otherQuestion" ${dis || (qLeft ? '' : 'disabled')}>🔄 Andere Frage</button>` : ''}
            <button class="btn btn-sm btn-dark" data-action="skip" ${dis}>⏭ ${esc(p.name)} überspringen</button>
          </div>`;
      } else if (g.step === 'guess') {
        story = `
          <div class="label muted">Wer lügt? Teams einigen lassen, dann je Team eine Person antippen</div>
          <div class="pf-h-guesses">
            ${gts.length ? gts.map((t) => {
              const tip = g.guesses?.[t.id];
              return `
                <div class="pf-h-guess" style="--team:${ctx.teamColor(t.id)}">
                  <div class="pf-h-guess-team"><span class="pf-dot"></span>${esc(t.name)}</div>
                  <div class="pf-h-suspects">${(g.tellers || []).map((u) => `
                    <button class="btn ${tip === u ? 'btn-red' : 'btn-dark'}" data-action="guess" data-team="${t.id}" data-uid="${u}" ${dis}>
                      ${ctx.face(u, null, 'face-sm')} ${esc(ctx.player(u)?.name || '?')}</button>`).join('')}</div>
                </div>`;
            }).join('') : '<p class="muted">Keine anderen Teams zum Raten.</p>'}
          </div>
          <button class="btn btn-lg btn-block" data-action="reveal" ${dis || (someIn ? '' : 'disabled')}>
            👁 Auflösen${allIn || !someIn ? '' : ' (nicht alle haben getippt)'}</button>`;
      } else if (g.step === 'revealed' && g.reveal) {
        const rp = ctx.player(g.reveal.uid);
        const right = Object.entries(g.reveal.right || {});
        story = `
          <div class="pf-h-result pf-luege">
            🤥 Gelogen hat: <b>${esc(rp?.name || '?')}</b>
            <div class="small">${right.map(([tid, ok]) => `${esc(ctx.team(tid)?.name || '')} ${ok ? '✅ +1' : '❌'}`).join(' · ')}
              ${g.reveal.fooled ? ` · ${esc(team?.name || '')} +${g.reveal.fooled} fürs Reinlegen` : ''}</div>
          </div>`;
      }

      main = `
        <div class="pf-h-q">
          <div class="label muted">Runde ${g.round} · Erzählrunde: <span style="color:${ctx.teamColor(g.tellTeam)}">${esc(team?.name || '')}</span></div>
          <div class="pf-h-qtext">${esc(g.question || '')}</div>
        </div>
        <ol class="pf-h-order">${order}</ol>
        ${story}
        ${between && g.step !== 'idle' ? `<div class="pf-h-next"><div class="label muted">Runde fertig – wer erzählt als Nächstes?</div>${teamPicker()}</div>` : ''}`;
    }

    patch(box, `<div class="panel h-card">${main}</div>`);
  });

  return () => unsub();
}
