/* =====================================================================
   Wild Xmas – animierter Moderator (nur TV)
   ---------------------------------------------------------------------
   Freigestellte Posen liegen in Media/Pictures/Moderator/
   (moderator-<pose>.png). Fehlt eine Datei, bleibt einfach die
   vorige Pose stehen – nichts bricht.

   Modi
     off    unsichtbar (Lobby: dort ist er schon im Startbild)
     stand  steht dauerhaft auf der Bühne (Hauptseite), wippt leicht,
            winkt ab und zu ins Publikum
     side   steht im Spiel rechts in einer eigenen Spalte und reagiert
     cameo  versteckt; springt bei Ereignissen von unten rechts ins Bild,
            sagt seinen Teil und verschwindet wieder (derzeit ungenutzt)

   API
     setMode(mode)
     react(pose, ms)   Pose kurz zeigen, danach zurück
     hold(pose)        Pose halten, bis release()
     release()
   ===================================================================== */

export const POSES = ['stehen', 'winken', 'rad', 'ansage', 'spannung', 'richtig', 'falsch', 'punkte', 'jubel'];
const DIR = 'Media/Pictures/Moderator/';
const src = (p) => `${DIR}moderator-${p}.png`;

export function createModerator(stage) {
  const el = document.createElement('div');
  el.className = 'moderator is-off';
  el.innerHTML = `<div class="mod-bob"><img class="mod-img" alt=""><img class="mod-img" alt=""></div>`;
  stage.append(el);
  const imgs = [...el.querySelectorAll('.mod-img')];
  let front = 0;

  // Posen vorladen; fehlende merken
  const ok = new Set();
  for (const p of POSES) {
    const i = new Image();
    i.onload = () => ok.add(p);
    i.src = src(p);
  }

  let mode = 'off';
  let current = null;
  let held = null;           // gehaltene Pose (bleibt bis release)
  let backTimer = 0;
  let waveTimer = 0;

  function show(pose) {
    if (pose === current) return;
    if (current && !ok.has(pose)) return;          // Datei fehlt → alte Pose bleibt
    current = pose;
    const next = imgs[1 - front];
    next.src = src(pose);
    next.classList.remove('is-front');
    void next.offsetWidth;                         // Animation neu starten
    next.classList.add('is-front');
    imgs[front].classList.remove('is-front');
    front = 1 - front;
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }

  const visible = (v) => {
    el.classList.toggle('is-hidden', !v);
  };

  function base() {
    if (held) { show(held); visible(true); return; }
    if (mode === 'stand' || mode === 'side') { show('stehen'); visible(true); }
    else if (mode === 'cameo') visible(false);
  }

  function scheduleWave() {
    clearTimeout(waveTimer);
    if (mode !== 'stand' && mode !== 'side') return;
    waveTimer = setTimeout(() => {
      if ((mode === 'stand' || mode === 'side') && !held && current === 'stehen') api.react('winken', 2600);
      scheduleWave();
    }, 30000 + Math.random() * 25000);
  }

  let lastCall = 0;          // Zeitpunkt der letzten Spiel-Reaktion
  let suggestTimer = 0;

  const api = {
    /**
     * Schwache Reaktion (z. B. „Punkte geändert“): wird nur gezeigt, wenn
     * kein Spiel im selben Moment eine eigene Reaktion auslöst.
     */
    suggest(pose, ms = 2800) {
      const t0 = performance.now();
      clearTimeout(suggestTimer);
      suggestTimer = setTimeout(() => {
        if (lastCall < t0 && !held) api.react(pose, ms, true);
      }, 300);
    },
    setMode(m) {
      if (m === mode) return;
      mode = m;
      el.classList.toggle('is-off', m === 'off');
      el.classList.toggle('is-stand', m === 'stand');
      el.classList.toggle('is-cameo', m === 'cameo');
      el.classList.toggle('is-side', m === 'side');
      clearTimeout(backTimer);
      held = null;
      if (m === 'stand' || m === 'side') { show('stehen'); visible(true); }
      if (m === 'cameo') visible(false);
      scheduleWave();
    },
    react(pose, ms = 3200, weak = false) {
      if (mode === 'off') return;
      if (!weak) lastCall = performance.now();
      clearTimeout(backTimer);
      show(pose);
      visible(true);
      backTimer = setTimeout(base, ms);
    },
    hold(pose) {
      if (mode === 'off') return;
      lastCall = performance.now();
      clearTimeout(backTimer);
      held = pose;
      show(pose);
      visible(true);
    },
    release() {
      if (!held) return;
      held = null;
      clearTimeout(backTimer);
      base();
    },
    get pose() { return current; },
    get mode() { return mode; },
  };
  return api;
}
