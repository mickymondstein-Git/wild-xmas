/* =====================================================================
   Poker Face – Moderation
   Wählt das erzählende Team, sieht die geheimen Rollen, tippt die Tipps
   der ratenden Teams ein und löst auf.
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
    const roles = {};
    const priv = {};
    for (const uid of tellers) {
      roles[uid] = Math.random() < 0.5 ? 'wahrheit' : 'luege';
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
      if (g.step !== 'story') return;
      const cur = g.guesses?.[d.team];
      await ctx.updateGame({ [`guesses/${d.team}`]: cur === d.val ? null : d.val });
    }),

    reveal: () => once(async () => {
      const g = ctx.game();
      if (g.step !== 'story') return;
      const uid = g.tellers?.[g.tellerIdx];
      const rolle = hg().roles?.[uid];
      if (!rolle) return toast('Rolle nicht gefunden.', 'bad');
      const right = {};
      let fooled = 0;
      for (const t of guessTeams(g)) {
        const tip = g.guesses?.[t.id];
        if (!tip) continue;
        right[t.id] = tip === rolle;
        if (right[t.id]) await ctx.addRoundPoints(t.id, 1);
        else fooled++;
      }
      if (fooled) await ctx.addRoundPoints(g.tellTeam, fooled);
      await ctx.updateGame({ step: 'revealed', reveal: { uid, rolle, right, fooled, at: ctx.api.TS } });
    }),

    // Rückfrage vor der Sperre – sonst zählt die Bedenkzeit zur 8-s-Sicherung
    skip: async () => {
      const p = ctx.player(ctx.game().tellers?.[ctx.game().tellerIdx]);
      if (!(await confirmDialog('Überspringen?', `${p?.name || 'Diese Person'} erzählt in dieser Runde nicht. Es gibt keine Punkte.`, 'Überspringen'))) return;
      await once(async () => {
        const g = ctx.game();
        await ctx.updateGame({ tellerIdx: (g.tellerIdx || 0) + 1, guesses: null, reveal: null, step: (g.tellerIdx || 0) + 1 < g.tellers.length ? 'story' : 'revealed' });
      });
    },

    nextTeller: () => once(async () => {
      const g = ctx.game();
      await ctx.updateGame({ tellerIdx: (g.tellerIdx || 0) + 1, guesses: null, reveal: null, step: 'story' });
    }),
  });

  const unsub = ctx.subscribe((s) => {
    const g = s.game;
    if (!g) return;
    const done = g.phase === 'result';
    const dis = done ? 'disabled' : '';
    const qLeft = questions().length - ((hg().qIndex ?? -1) + 1);
    const sug = suggestTeam(g);
    const roundOver = g.step === 'revealed' && (g.tellerIdx || 0) >= (g.tellers?.length || 0) - 1;
    const between = g.step === 'idle' || roundOver || (g.step === 'revealed' && !g.reveal);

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

      const order = (g.tellers || []).map((u, i) => {
        const r = roles[u];
        const st = i < g.tellerIdx || (i === g.tellerIdx && g.step === 'revealed') ? 'is-done' : i === g.tellerIdx ? 'is-now' : '';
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
          <div class="label muted">Tipps der Teams – erst einigen lassen, dann eintippen</div>
          <div class="pf-h-guesses">
            ${gts.length ? gts.map((t) => {
              const tip = g.guesses?.[t.id];
              return `
                <div class="pf-h-guess" style="--team:${ctx.teamColor(t.id)}">
                  <div class="pf-h-guess-team"><span class="pf-dot"></span>${esc(t.name)}</div>
                  <button class="btn ${tip === 'wahrheit' ? 'btn-green' : 'btn-dark'}" data-action="guess" data-team="${t.id}" data-val="wahrheit" ${dis}>😇 Wahrheit</button>
                  <button class="btn ${tip === 'luege' ? 'btn-red' : 'btn-dark'}" data-action="guess" data-team="${t.id}" data-val="luege" ${dis}>🤥 Lüge</button>
                </div>`;
            }).join('') : '<p class="muted">Keine anderen Teams zum Raten.</p>'}
          </div>
          <button class="btn btn-lg btn-block" data-action="reveal" ${dis || (someIn ? '' : 'disabled')}>
            👁 Auflösen${allIn || !someIn ? '' : ' (nicht alle haben getippt)'}</button>
          <div class="h-actions">
            ${g.tellerIdx === 0 && !someIn ? `<button class="btn btn-sm btn-dark" data-action="otherQuestion" ${dis || (qLeft ? '' : 'disabled')}>🔄 Andere Frage</button>` : ''}
            <button class="btn btn-sm btn-dark" data-action="skip" ${dis}>⏭ ${esc(p.name)} überspringen</button>
          </div>`;
      } else if (g.step === 'revealed' && g.reveal) {
        const rp = ctx.player(g.reveal.uid);
        const right = Object.entries(g.reveal.right || {});
        story = `
          <div class="pf-h-result pf-${g.reveal.rolle}">
            ${esc(rp?.name || '?')}: <b>${ROLLE[g.reveal.rolle].icon} ${esc(ROLLE[g.reveal.rolle].tv)}</b>
            <div class="small">${right.map(([tid, ok]) => `${esc(ctx.team(tid)?.name || '')} ${ok ? '✅ +1' : '❌'}`).join(' · ')}
              ${g.reveal.fooled ? ` · ${esc(team?.name || '')} +${g.reveal.fooled} fürs Reinlegen` : ''}</div>
          </div>
          ${roundOver ? '' : `<button class="btn btn-lg btn-block btn-green" data-action="nextTeller" ${dis}>▶ Nächste Geschichte: ${esc(ctx.player(g.tellers[g.tellerIdx + 1])?.name || '?')}</button>`}`;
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
