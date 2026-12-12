/* =====================================================================
   Wild Xmas – Baustein für LIVE-SPIELE (laufen im Raum, nicht am TV)
   ---------------------------------------------------------------------
   Für Spiele wie „Doppelpack“: Die Moderation erklärt live und vergibt
   Punkte. Der TV zeigt die Animation des Spiels plus Uhr, die Handys
   sagen „Hände frei“.

   Uhr (game.timer): { running, startAt, elapsed, limit }
     limit = 0      → Stoppuhr (zählt hoch)
     limit = 60000  → Countdown 1:00 (läuft auf 0, dann Gong)
   Punkte: game.roundScores über ctx.addRoundPoints; game.lastPoint für
   das kurze Einblenden auf dem TV.

   Ein Spielmodul nutzt das so:
     index.js  → noContent: true, setup: liveSetup
     host.js   → export default (el, ctx) => mountLiveHost(el, ctx)
     tv.js     → mountLiveTv(el, ctx, { stage: '<svg …>', caption: '…' })
     player.js → mountLivePlayer(el, ctx, { icon: '🤝' })
   Aussehen: css/live-game.css
   ===================================================================== */

export const liveSetup = () => ({ public: { timer: { running: false, startAt: 0, elapsed: 0, limit: 0 } }, hostOnly: {} });
/** Wie liveSetup, aber mit voreingestelltem Countdown (ms). */
export const liveSetupWith = (limit) => () => ({ public: { timer: { running: false, startAt: 0, elapsed: 0, limit } }, hostOnly: {} });

/** Gelaufene Zeit in ms (beim Countdown höchstens limit). */
export function elapsed(timer, now) {
  if (!timer) return 0;
  const e = (timer.elapsed || 0) + (timer.running ? Math.max(0, now - (timer.startAt || now)) : 0);
  return timer.limit ? Math.min(e, timer.limit) : e;
}
/** Was die Uhr anzeigt: Stoppuhr hoch, Countdown runter. */
export const shown = (timer, now) => (timer?.limit ? timer.limit - elapsed(timer, now) : elapsed(timer, now));

/** 83 450 ms → „1:23,4“ */
export function fmt(ms) {
  const t = Math.max(0, Math.ceil(ms / 100 - 1e-9));
  const m = Math.floor(t / 600);
  const s = Math.floor((t % 600) / 10);
  return `${m}:${String(s).padStart(2, '0')},${t % 10}`;
}

const PRESETS = [
  { label: '⏱ Stoppuhr', limit: 0 },
  { label: '⏳ 0:30', limit: 30000 },
  { label: '⏳ 1:00', limit: 60000 },
  { label: '⏳ 1:30', limit: 90000 },
  { label: '⏳ 2:00', limit: 120000 },
];

/* ---------------------------------------------------------------------
   Moderation: Uhr + Punkte pro Team
   --------------------------------------------------------------------- */
/**
 * opts.intro  Hinweistext oben
 * opts.count  z. B. 'Smarties' → pro Team ein Zahlenfeld: die gezählte Menge
 *             wird direkt der Spielstand (wer am meisten hat, gewinnt)
 */
export function mountLiveHost(el, ctx, { intro = 'Läuft im Raum: Du erklärst die Regeln und vergibst die Punkte.', count = '' } = {}) {
  const { esc, patch, onAction, toast } = ctx.ui;
  el.innerHTML = '<div class="lg-host"></div>';
  const box = el.firstElementChild;
  let busy = false;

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
  const teams = () => {
    const tb = ctx.game().tiebreakTeams;
    return ctx.teams().filter((t) => !tb || tb[t.id]);
  };
  const stopFields = (t) => ({ timer: { ...t, running: false, startAt: 0, elapsed: elapsed(t, ctx.api.now()) } });

  onAction(box, {
    mode: (d) => once(() => ctx.updateGame({ timer: { running: false, startAt: 0, elapsed: 0, limit: Number(d.limit) || 0 } })),
    start: () => once(async () => {
      const t = ctx.game().timer || {};
      if (t.running) return;
      const done = t.limit && (t.elapsed || 0) >= t.limit;
      await ctx.updateGame({ timer: { ...t, running: true, startAt: ctx.api.now(), elapsed: done ? 0 : (t.elapsed || 0) } });
    }),
    stop: () => once(async () => {
      const t = ctx.game().timer || {};
      if (t.running) await ctx.updateGame(stopFields(t));
    }),
    reset: () => once(async () => {
      const t = ctx.game().timer || {};
      await ctx.updateGame({ timer: { running: false, startAt: 0, elapsed: 0, limit: t.limit || 0 } });
    }),
    point: (d) => once(async () => {
      const delta = Number(d.delta);
      if ((ctx.game().roundScores?.[d.team] || 0) + delta < 0) return;
      await ctx.addRoundPoints(d.team, delta);
      await ctx.updateGame({ lastPoint: { teamId: d.team, delta, at: ctx.api.TS } });
    }),
  });

  const draw = () => {
    const g = ctx.game();
    if (!g.id) return;
    const dis = g.phase === 'result' ? 'disabled' : '';
    const t = g.timer || {};
    const now = ctx.api.now();
    const over = t.limit && elapsed(t, now) >= t.limit;
    patch(box, `
      <div class="panel h-card">
        <p class="lg-h-intro">${esc(intro)}</p>
        <div class="lg-h-modes">
          ${PRESETS.map((p) => `<button class="btn btn-sm ${(t.limit || 0) === p.limit ? 'btn-green' : 'btn-dark'}"
            data-action="mode" data-limit="${p.limit}" ${dis || (t.running ? 'disabled' : '')}>${p.label}</button>`).join('')}
        </div>
        <div class="lg-h-timer">
          <span class="lg-h-clock ${t.running ? 'is-running' : ''} ${over ? 'is-over' : ''}">${fmt(shown(t, now))}</span>
          ${t.running
            ? `<button class="btn btn-red" data-action="stop" ${dis}>⏸ Anhalten</button>`
            : `<button class="btn btn-green" data-action="start" ${dis}>▶ ${t.elapsed && !over ? 'Weiter' : 'Start'}</button>`}
          ${!t.running && t.elapsed ? `<button class="btn btn-dark" data-action="reset" ${dis}>↺ Zurück</button>` : ''}
        </div>
        <p class="muted small">Die Uhr ist freiwillig – sie erscheint groß auf dem TV, sobald du sie startest.</p>
        <div class="label muted">${count ? `${esc(count)} pro Team – eintippen, dann Enter (mit −/+ korrigieren)` : 'Punkte'}</div>
        <div class="lg-h-teams">
          ${teams().map((tm) => `
            <div class="lg-h-team ${count ? 'has-count' : ''}" style="--team:${ctx.teamColor(tm.id)}">
              <span class="lg-h-name"><span class="lg-dot"></span>${esc(tm.name)}</span>
              ${count ? `<input class="field lg-h-count" type="number" inputmode="numeric" min="0" max="9999" data-team="${tm.id}"
                value="${g.roundScores?.[tm.id] || 0}" aria-label="${esc(count)} ${esc(tm.name)}" ${dis}>` : ''}
              <button class="btn btn-dark lg-h-btn" data-action="point" data-team="${tm.id}" data-delta="-1" ${dis || ((g.roundScores?.[tm.id] || 0) > 0 ? '' : 'disabled')}>−</button>
              <b class="lg-h-score">${g.roundScores?.[tm.id] || 0}</b>
              <button class="btn btn-green lg-h-btn" data-action="point" data-team="${tm.id}" data-delta="1" ${dis}>+</button>
            </div>`).join('')}
        </div>
      </div>`);
  };

  // Gezählte Menge eintragen (Enter oder Feld verlassen)
  box.addEventListener('change', (e) => {
    const inp = e.target.closest('.lg-h-count');
    if (!inp) return;
    const team = inp.dataset.team;
    const val = Math.max(0, Math.min(9999, Math.round(Number(inp.value) || 0)));
    once(async () => {
      const cur = ctx.game().roundScores?.[team] || 0;
      if (val === cur) return;
      await ctx.addRoundPoints(team, val - cur);
      await ctx.updateGame({ lastPoint: { teamId: team, delta: val - cur, total: val, at: ctx.api.TS } });
    });
  });
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.closest('.lg-h-count')) e.target.blur(); });

  const unsub = ctx.subscribe(draw);
  const iv = setInterval(() => {
    const t = ctx.game().timer;
    if (!t?.running) return;
    // Countdown abgelaufen → Uhr anhalten (der TV spielt den Gong)
    if (t.limit && elapsed(t, ctx.api.now()) >= t.limit && !busy) {
      once(() => ctx.updateGame({ timer: { ...t, running: false, startAt: 0, elapsed: t.limit } }));
    }
    draw();
  }, 150);
  return () => { unsub(); clearInterval(iv); };
}

/* ---------------------------------------------------------------------
   TV: Animation (stage), Untertitel, Uhr, Punkte-Einblendung
   --------------------------------------------------------------------- */
export function mountLiveTv(el, ctx, { stage = '', caption = '', cls = '' } = {}) {
  const { esc, patch } = ctx.ui;
  const { play } = ctx.sound;
  el.innerHTML = `
    <div class="lg-tv ${cls}">
      <div class="lg-stage">${stage}</div>
      <div class="lg-caption">${esc(caption)}</div>
      <div class="lg-clock" hidden></div>
      <div class="lg-pop"></div>
    </div>`;
  const clock = el.querySelector('.lg-clock');
  const pop = el.querySelector('.lg-pop');
  let prev = null;
  let popTimer = 0;
  let lastSec = null;

  const tick = () => {
    const t = ctx.game().timer || {};
    const now = ctx.api.now();
    const show = t.running || (t.elapsed || 0) > 0;
    clock.hidden = !show;
    if (!show) return;
    const ms = shown(t, now);
    const over = t.limit && elapsed(t, now) >= t.limit;
    clock.classList.toggle('is-running', !!t.running);
    clock.classList.toggle('is-last', !!(t.limit && t.running && ms <= 10000));
    clock.classList.toggle('is-over', !!over);
    clock.textContent = over ? 'ZEIT!' : fmt(ms);
    // die letzten 5 Sekunden ticken
    if (t.limit && t.running) {
      const sec = Math.ceil(ms / 1000);
      if (sec !== lastSec && sec <= 5 && sec > 0) play('tick');
      lastSec = sec;
    }
  };

  const unsub = ctx.subscribe((s) => {
    const g = s.game;
    if (!g) return;
    const t = g.timer || {};
    const mod = ctx.moderator;
    if (prev) {
      if (t.running && !prev.running) { play('reveal'); mod?.hold('spannung'); }
      if (!t.running && prev.running) {
        const over = t.limit && (t.elapsed || 0) >= t.limit;
        play(over ? 'zeit' : 'buzz');
        mod?.release(); mod?.react(over ? 'ansage' : 'jubel', 3000);
      }
      if (g.lastPoint && g.lastPoint.at !== prev.pointAt) {
        const lp = g.lastPoint;
        if (lp.delta > 0) { play('correct'); mod?.react('punkte', 2500); }
        clearTimeout(popTimer);
        patch(pop, `<span class="lg-pop-in" style="--team:${ctx.teamColor(lp.teamId)}">
          ${esc(ctx.team(lp.teamId)?.name || '')} <b>${lp.total != null ? lp.total : `${lp.delta > 0 ? '+' : '−'}${Math.abs(lp.delta)}`}</b></span>`);
        popTimer = setTimeout(() => patch(pop, ''), 2600);
      }
    } else if (t.running) mod?.hold('spannung');
    prev = { running: !!t.running, pointAt: g.lastPoint?.at };
    tick();
  });
  const iv = setInterval(tick, 100);
  return () => { unsub(); clearInterval(iv); clearTimeout(popTimer); ctx.moderator?.release(); };
}

/* ---------------------------------------------------------------------
   Handy: nur ein Hinweis
   --------------------------------------------------------------------- */
export function mountLivePlayer(el, ctx, { icon = '🙌', status = 'Handy weg, Hände frei!', hint = 'Dieses Spiel läuft im Raum. Hör gut zu, was die Moderation erklärt.' } = {}) {
  const { esc, patch } = ctx.ui;
  el.innerHTML = '<div class="lg-player"></div>';
  const box = el.firstElementChild;
  const unsub = ctx.subscribe((s) => {
    const g = s.game;
    if (!g) return;
    patch(box, g.phase === 'result'
      ? '<div class="lg-p-icon">🏁</div><div class="lg-p-status">Spiel vorbei</div><p class="lg-p-hint">Geduld, gleich geht’s weiter!</p>'
      : `<div class="lg-p-icon">${icon}</div><div class="lg-p-status">${esc(status)}</div><p class="lg-p-hint">${esc(hint)}</p>`);
  });
  return () => unsub();
}
