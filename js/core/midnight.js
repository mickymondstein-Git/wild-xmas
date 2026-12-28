/* =====================================================================
   Wild Xmas – Mitternacht (nur TV, nur wenn THEME.midnight)
   ---------------------------------------------------------------------
   Am 31.12.: kleine Uhr auf der Hauptseite („Noch 2 Std. 14 Min. …“).
   Ab 23:59 legt sich ein großer Countdown über alles, die letzten zehn
   Sekunden ticken. Um 0:00 Feuerwerk und „Frohes neues Jahr“, danach
   verschwindet die Einblendung und der Abend läuft weiter.

   rooms/{id}/meta/midnightOff   true = Countdown aus (die Uhr bleibt)
   rooms/{id}/meta/midnightTest  Zeitstempel: Probelauf (15 Sekunden)
   ===================================================================== */

export const LEAD_MS = 60000;       // so lange vor Mitternacht erscheint der Countdown
export const PARTY_MS = 30000;      // so lange bleibt „Frohes neues Jahr“ stehen
export const TEST_MS = 15000;       // Probelauf: Start bis „Mitternacht“

/** Nächster Jahreswechsel – kurz danach noch der gerade vergangene (Ortszeit des TV). */
export function newYearFor(now) {
  const y = new Date(now).getFullYear();
  const cur = new Date(y, 0, 1).getTime();
  return now - cur < PARTY_MS ? { at: cur, year: y } : { at: new Date(y + 1, 0, 1).getTime(), year: y + 1 };
}

/** Was ist gerade zu zeigen? → { mode: 'aus'|'countdown'|'party', sec, year, at, clock } */
export function midnightState(now, meta = {}) {
  const ny = newYearFor(now);
  const rest = ny.at - now;
  const clock = rest > 0 && rest <= 24 * 3600e3 ? clockText(rest) : '';
  let at = meta.midnightOff ? null : ny.at;
  const test = Number(meta.midnightTest) || 0;
  if (test && now - test < TEST_MS + PARTY_MS && now - test > -5000) at = test + TEST_MS;
  const left = at === null ? Infinity : at - now;
  if (left > 0 && left <= LEAD_MS) return { mode: 'countdown', sec: Math.ceil(left / 1000), year: ny.year, at, clock };
  if (left <= 0 && left > -PARTY_MS) return { mode: 'party', sec: 0, year: ny.year, at, clock };
  return { mode: 'aus', sec: 0, year: ny.year, at, clock };
}

export function clockText(ms) {
  const min = Math.ceil(ms / 60000);
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `Noch ${h ? `${h} Std.` : ''}${h && m ? ' ' : ''}${m || !h ? `${m} Min.` : ''} bis Mitternacht`;
}

/**
 * opts: { now(), meta(), clockEl(), play(name), finale(ms) }
 * Läuft bis zum Neuladen; stört den Rest des TV nicht.
 */
export function startMidnight(stage, opts) {
  const box = document.createElement('div');
  box.className = 'mn';
  box.hidden = true;
  stage.append(box);
  let shown = '';
  let partyAt = 0;

  function tick() {
    const st = midnightState(opts.now(), opts.meta() || {});
    const c = opts.clockEl();
    if (c) {
      const txt = st.clock ? `🕛 ${st.clock}` : '';
      if (c.textContent !== txt) c.textContent = txt;
      c.hidden = !txt;
    }
    const key = st.mode === 'countdown' ? `c${st.sec}` : st.mode;
    if (key === shown) return;
    const first = !shown;
    shown = key;
    box.hidden = st.mode === 'aus';
    if (st.mode === 'countdown') {
      box.className = `mn ${st.sec <= 10 ? 'is-last' : ''}`;
      box.innerHTML = `<div class="mn-kicker label">Gleich ist es so weit</div>
        <div class="mn-num script gold-text">${st.sec}</div>
        <div class="mn-foot label">${st.sec <= 10 ? 'Alle zusammen!' : 'Gläser füllen! 🥂'}</div>`;
      if (st.sec <= 10) opts.play('tick');
    } else if (st.mode === 'party') {
      box.className = 'mn is-party';
      box.innerHTML = `<div class="mn-kicker label">Prosit!</div>
        <div class="mn-title script gold-text">Frohes neues Jahr</div>
        <div class="mn-year script gold-text">${st.year}</div>`;
      if (partyAt !== st.at) {
        partyAt = st.at;
        const rest = Math.max(3000, st.at + PARTY_MS - opts.now() - 3000);
        opts.finale(rest);
        if (!first) { opts.play('impact'); opts.play('fanfare'); }
      }
    } else box.innerHTML = '';
  }
  setInterval(tick, 100);
  tick();
}
