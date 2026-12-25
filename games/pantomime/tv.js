/* =====================================================================
   Funkstille – TV
   Modus der Runde (🍾 Korken / 🤫 Pantomime), welches Team ist dran, Themengebiet, große Uhr (2:00 abwärts),
   erratene Begriffe als Chips. Zu Beginn jeder Runde groß „Runde 1: Pantomime“ …
   Beim Personenwechsel: Korken → große Einblendung „Spielerwechsel!“ (nach 3 Begriffen),
   Pantomime → kleines „Spielerwechsel!“ im ✓-Blitz (nach jedem Treffer).
   Der aktuelle Begriff erscheint NIE auf dem TV.
   ===================================================================== */

import { TURN_MS, NEANDERTAL, kat, modus } from './index.js';
import { elapsed, fmt } from '../../js/core/live-game.js';

export default function mount(el, ctx) {
  const { esc, patch } = ctx.ui;
  const { play } = ctx.sound;
  el.innerHTML = `
    <div class="pm-tv">
      <div class="pm-top label"></div>
      <div class="pm-stage"></div>
      <div class="pm-clock" hidden></div>
      <div class="pm-chips"></div>
      <div class="pm-flash"></div>
      <div class="pm-switch"></div>
      <div class="pm-round"></div>
    </div>`;
  const $ = (s) => el.querySelector(s);
  const clock = $('.pm-clock');
  const flash = $('.pm-flash');
  let prev = null;
  let lastSec = null;
  let flashTimer = 0;
  let switchTimer = 0;
  let roundTimer = 0;
  let roundShown = null;        // für welche Runde die Einblendung schon lief

  const showSwitch = () => {
    clearTimeout(switchTimer);
    $('.pm-switch').innerHTML = `<div class="pm-switch-card">🔄 Spielerwechsel!<small>${modus(ctx.game()?.round).switchHint}</small></div>`;
    switchTimer = setTimeout(() => { $('.pm-switch').innerHTML = ''; }, 3000);
  };
  const showRound = (round) => {
    const m = modus(round);
    roundShown = round;
    clearTimeout(roundTimer);
    $('.pm-round').innerHTML = `<div class="pm-round-card">
      <div class="pm-round-kicker">Runde ${round + 1}</div>
      <div class="pm-round-title">${m.icon} ${m.title}</div>
      <div class="pm-round-rule">${m.tvRule}</div>
    </div>`;
    play('fanfare');
    roundTimer = setTimeout(() => { $('.pm-round').innerHTML = ''; }, 5000);
  };

  const showFlash = (html, cls) => {
    clearTimeout(flashTimer);
    flash.innerHTML = `<span class="pm-flash-in ${cls}">${html}</span>`;
    flashTimer = setTimeout(() => { flash.innerHTML = ''; }, 2200);
  };

  const tick = () => {
    const g = ctx.game();
    const t = g.timer || {};
    const show = ['ready', 'play', 'over'].includes(g.step);
    clock.hidden = !show;
    if (!show) return;
    const ms = Math.max(0, (t.limit || TURN_MS) - elapsed(t, ctx.api.now()));
    const over = g.step === 'over' || ms <= 0;
    clock.textContent = over ? 'ZEIT!' : fmt(ms);
    clock.classList.toggle('is-running', !!t.running);
    clock.classList.toggle('is-last', !over && t.running && ms <= 10000);
    clock.classList.toggle('is-over', over);
    if (t.running) {
      const sec = Math.ceil(ms / 1000);
      if (sec !== lastSec && sec <= 5 && sec > 0) play('tick');
      lastSec = sec;
    }
  };

  const unsub = ctx.subscribe((s) => {
    const g = s.game;
    if (!g) return;
    const mod = ctx.moderator;
    const color = ctx.teamColor(g.team);
    const team = ctx.team(g.team);

    if (prev) {
      if (g.step === 'ready' && (prev.step !== 'ready' || prev.turn !== g.turn)) { mod?.release(); mod?.react('ansage', 2600); }
      if (g.step === 'play' && g.timer?.running && !prev.running) { play('reveal'); mod?.hold('spannung'); }
      const bigSwitch = (modus(g.round).perPerson || 1) > 1;
      if (g.hit && g.hit.at !== prev.hitAt) {
        play('correct'); mod?.react('richtig', 1800);
        showFlash(`✓ +1${g.hit.next && !bigSwitch ? '<small>Spielerwechsel!</small>' : ''}`, 'is-hit');
        if (g.hit.next && bigSwitch) setTimeout(showSwitch, 700);
      }
      if (g.skip && g.skip.at !== prev.skipAt) {
        play(g.skip.foul ? 'wrong' : 'pop');
        if (g.skip.foul) mod?.react('falsch', 1800);
        showFlash(g.skip.foul ? '❌<small>Regelverstoß – mehr als eine Silbe!</small>' : `⏭${g.skip.next && !bigSwitch ? '<small>Spielerwechsel!</small>' : ''}`, g.skip.foul ? 'is-skip is-foul' : 'is-skip');
        if (g.skip.next && bigSwitch) setTimeout(showSwitch, 700);
      }
      if (g.step === 'ready' && prev.step !== 'ready' && roundShown !== (g.round || 0)) showRound(g.round || 0);
      if (g.step === 'over' && prev.step === 'play') { mod?.release(); play('zeit'); mod?.react('jubel', 3000); }
    }
    prev = { step: g.step, turn: g.turn, running: !!g.timer?.running, hitAt: g.hit?.at, skipAt: g.skip?.at };

    const tbTeams = ctx.teams().filter((t) => (!g.tiebreakTeams || g.tiebreakTeams[t.id]) && ctx.players(t.id).length);
    const total = (g.rounds || 3) * tbTeams.length;
    const m = modus(g.round);
    patch($('.pm-top'), g.step === 'idle' ? '' : `${m.icon} ${m.label} · Zug ${(g.turn || 0) + 1} / ${total}`);

    let stage;
    if (g.step === 'idle') {
      stage = `<div class="pm-idle">🤫🍾${NEANDERTAL ? '🦴' : ''}</div><div class="pm-idle-text">Runde 1: Pantomime – ohne Worte. Runde 2: Korken – nur Worte.${NEANDERTAL ? ' Runde 3: Neandertal – nur Wörter mit einer Silbe.' : ''}</div>`;
    } else {
      const per = m.perPerson || 1;
      const label = g.step === 'ready' ? `gleich am Zug … ${m.ready}`
        : g.step === 'play' ? `am Zug – ${m.tv}${per > 1 ? ` · Begriff ${(g.personCount || 0) + 1} von ${per}` : ''}` : `${(g.guessed || []).length} erraten`;
      stage = `<div class="pm-actor" style="--team:${color}" key="${g.turn}">
        <span class="pm-face">${m.icon}</span>
        <div><div class="pm-name">${esc(team?.name || '')}</div>
          <div class="pm-team"><span class="pm-label">${esc(label)}</span></div></div>
        ${g.step === 'play' && m.id === 'pantomime' ? '<span class="pm-shh">🤐</span>' : ''}
      </div>
      ${g.step === 'play' && kat(g.kategorie) ? `<div class="pm-kat" key="${esc(g.kategorie)}">${kat(g.kategorie).icon} ${esc(kat(g.kategorie).label)}</div>` : ''}`;
    }
    patch($('.pm-stage'), stage);
    patch($('.pm-chips'), (g.guessed || []).map((x) => `<span class="pm-chip" style="--team:${color}">✓ ${esc(x)}</span>`).join(''));
    tick();
  });
  const iv = setInterval(tick, 100);
  return () => { unsub(); clearInterval(iv); clearTimeout(flashTimer); clearTimeout(switchTimer); clearTimeout(roundTimer); ctx.moderator?.release(); };
}
