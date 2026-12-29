/* =====================================================================
   Klugscheißer – Moderation
   ▶ Wort zeigen → Teams denken sich etwas aus (Uhr 2:00, schließt nicht
   von selbst) → ⏹ Eingabe schließen → gegenlesen und ausbessern (der TV
   zeigt noch nichts) → 📺 Alle Erklärungen zeigen → Teams tippen geheim →
   👀 Tipps zeigen → 🎬 Auflösen → nächstes Wort.
   Notfälle: anderes Wort, andere Person tippt, Erklärung und Tipp kannst
   du auch selbst eintragen.
   ===================================================================== */

import { WRITE_MS, MAX_LEN, LETTERS, caps, buildOptions, points } from './index.js';
import { elapsed } from '../../js/core/live-game.js';

export default function mount(el, ctx) {
  const { esc, patch, onAction, toast } = ctx.ui;
  el.innerHTML = '<div class="ks-host"></div>';
  const box = el.firstElementChild;
  let busy = false;
  let drafts = {};            // ausgebesserte Texte beim Gegenlesen { teamId: text }
  let draftQ = null;

  const hg = () => ctx.hostGame();
  const cur = () => (hg().words || [])[hg().qIdx ?? -1] || null;
  const activeTeams = () => {
    const tb = ctx.game().tiebreakTeams;
    return ctx.teams().filter((t) => (!tb || tb[t.id]) && ctx.players(t.id).length);
  };
  const inputOf = (g, teamId) => {
    const a = g.inputs?.[g.writers?.[teamId]];
    return a && a.q === g.qNo ? a : null;
  };
  const textOf = (g, teamId) => String(inputOf(g, teamId)?.text || '');
  const voteOf = (g, teamId) => { const v = inputOf(g, teamId)?.vote; return Number.isInteger(v) ? v : null; };
  const draftOf = (g, teamId) => (draftQ === g.qNo && teamId in drafts ? drafts[teamId] : textOf(g, teamId));
  const left = (g) => (g.timer?.limit || WRITE_MS) - elapsed(g.timer, ctx.api.now());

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

  /** Nächstes Wort zeigen. swap = dasselbe Wort-Nummer behalten (Wort war bekannt o. Ä.). */
  async function ask(swap) {
    const g = ctx.game();
    if (swap ? g.step !== 'write' : !['idle', 'reveal'].includes(g.step)) return;
    const qIdx = (hg().qIdx ?? -1) + 1;
    const w = (hg().words || [])[qIdx];
    if (!w) { toast(swap ? 'Kein weiteres Wort mehr da.' : 'Keine Wörter mehr übrig. Jetzt „Spiel beenden & werten“.', 'bad'); return; }
    const qNo = swap ? g.qNo : (g.qNo || 0) + 1;
    const writers = swap ? g.writers : Object.fromEntries(activeTeams().map((t) => {
      const ps = ctx.players(t.id);
      return [t.id, ps[(qNo - 1) % ps.length].uid];
    }));
    drafts = {};
    draftQ = null;
    await ctx.updateHostGame({ qIdx, by: null, knows: null });
    await ctx.updateGame({
      step: 'write', qNo, word: w.wort, writers, inputs: null, opts: null, by: null, votes: null, knows: null, award: null,
      inputsOpen: true, timer: { running: true, startAt: ctx.api.now(), elapsed: 0, limit: WRITE_MS },
    });
  }

  onAction(box, {
    ask: () => once(() => ask(false)),
    swap: () => once(() => ask(true)),
    // andere Person des Teams tippt (Handy leer, gerade nicht im Raum …)
    writer: (d) => once(async () => {
      const g = ctx.game();
      if (!['write', 'vote'].includes(g.step)) return;
      const ps = ctx.players(d.team);
      const i = ps.findIndex((p) => p.uid === g.writers?.[d.team]);
      const next = ps[(i + 1) % ps.length];
      if (next) await ctx.updateGame({ [`writers/${d.team}`]: next.uid });
    }),
    close: () => once(async () => {
      if (ctx.game().step !== 'write') return;
      await ctx.updateGame({ step: 'check', inputsOpen: false });
    }),
    // Team hat das Wort gewusst: 2 Punkte, Erklärung kommt nicht auf den TV
    knows: (d) => once(() => ctx.updateHostGame({ [`knows/${d.team}`]: hg().knows?.[d.team] ? null : true })),
    show: () => once(async () => {
      const g = ctx.game();
      if (g.step !== 'check') return;
      const knows = hg().knows || {};
      const texts = {};
      for (const t of activeTeams()) {
        const txt = caps(draftOf(g, t.id));
        if (txt && !knows[t.id]) texts[t.id] = txt;
      }
      const opts = buildOptions(cur(), texts);
      if (new Set(opts.map((o) => o.text)).size < opts.length) {
        toast('Zwei Erklärungen sind gleich – bitte eine etwas umformulieren.', 'bad');
        return;
      }
      const by = opts.map((o) => o.by);
      await ctx.updateHostGame({ by });
      // erst jedem Team sagen, welche seine ist, dann öffentlich zeigen
      await Promise.all(activeTeams().flatMap((t) => ctx.players(t.id).map((p) =>
        ctx.setPrivate(p.uid, { ks: { q: g.qNo, own: by.indexOf(t.id) } }))));
      await ctx.updateGame({ step: 'vote', opts: opts.map((o) => o.text), knows: Object.keys(knows).length ? knows : null, inputs: null, inputsOpen: true });
    }),
    // Tipp eines Teams von Hand eintragen
    vote: (d) => once(async () => {
      const g = ctx.game();
      if (g.step !== 'vote') return;
      await ctx.updateGame({ [`inputs/${g.writers[d.team]}`]: { q: g.qNo, vote: Number(d.i) } });
    }),
    votes: () => once(async () => {
      if (ctx.game().step !== 'vote') return;
      await ctx.updateGame({ inputsOpen: false });
      const g = ctx.game();
      const votes = {};
      for (const t of activeTeams()) { const v = voteOf(g, t.id); if (v != null && !g.knows?.[t.id]) votes[t.id] = v; }
      await ctx.updateGame({ step: 'votes', votes });
    }),
    reveal: () => once(async () => {
      const g = ctx.game();
      if (g.step !== 'votes') return;
      const by = hg().by || [];
      const award = points(by, g.votes, g.knows);
      await ctx.updateGame({ step: 'reveal', by, award });
      for (const [id, n] of Object.entries(award)) await ctx.addRoundPoints(id, n);
    }),
  });

  box.addEventListener('input', (e) => {
    const t = e.target.closest('.ks-h-edit');
    if (!t) return;
    const g = ctx.game();
    if (draftQ !== g.qNo) { drafts = {}; draftQ = g.qNo; }
    drafts[t.dataset.team] = t.value;
    const p = t.parentElement.querySelector('.ks-h-prev');
    if (p) p.textContent = caps(t.value) || '– keine Erklärung –';
  });

  const lexikon = (w) => `<div class="ks-h-lex"><div><b>✅ Echt:</b> ${esc(w?.echt || '')}</div><div><b>❌ Unsere falsche:</b> ${esc(w?.falsch || '')}</div></div>`;

  function draw() {
    const g = ctx.game();
    if (!g.id) return;
    const dis = g.phase === 'result' ? 'disabled' : '';
    const words = hg().words || [];
    const leftW = words.length - ((hg().qIdx ?? -1) + 1);
    const teams = activeTeams();
    const nextBtn = `<button class="btn btn-lg btn-block btn-green" data-action="ask" ${dis || (leftW ? '' : 'disabled')}>
      ▶ ${g.step === 'idle' ? 'Erstes Wort zeigen' : 'Nächstes Wort'}</button>
      <p class="muted small">Noch ${leftW} ${leftW === 1 ? 'Wort' : 'Wörter'}${g.contentSource === 'beispiel' ? ' (Beispiele)' : ''}.</p>`;

    if (g.step === 'idle') {
      patch(box, `<div class="panel h-card">
        <p>Der TV zeigt ein kaum bekanntes Wort. Jedes Team erfindet leise eine glaubwürdige Erklärung, eine Person tippt.
          Danach tippen alle Teams, welche Erklärung echt ist: <b>2 Punkte</b> für die echte, <b>1 Punkt</b> fürs Reinlegen.</p>
        ${nextBtn}</div>`);
      return;
    }

    const w = cur();
    const head = `<div class="label muted">Wort ${g.qNo}</div><div class="ks-h-word">${esc(g.word || '')}</div>`;
    const teamHead = (t, extra = '') => `<div class="ks-h-teamhead"><b><span class="ks-dot"></span>${esc(t.name)}</b>${extra}</div>`;
    const writer = (t) => `<div class="small muted ks-h-writer">📱 ${esc(ctx.player(g.writers?.[t.id])?.name || '–')}
      ${ctx.players(t.id).length > 1 ? `<button class="btn btn-dark btn-sm" data-action="writer" data-team="${esc(t.id)}" ${dis}>🔄 andere Person</button>` : ''}</div>`;

    if (g.step === 'write') {
      const ms = Math.max(0, left(g));
      const all = teams.every((t) => textOf(g, t.id));
      patch(box, `<div class="panel h-card">${head}
        <div class="ks-h-clock ${ms <= 15000 ? 'is-last' : ''}">⏱ ${ms > 0 ? `${Math.ceil(ms / 1000)} s` : 'Zeit um'}</div>
        <div class="ks-h-teams">${teams.map((t) => `<div class="ks-h-team" style="--team:${ctx.teamColor(t.id)}">
          ${teamHead(t, `<span class="h-pill ${textOf(g, t.id) ? 'ok' : ''}">${textOf(g, t.id) ? '✔ da' : '… denkt'}</span>`)}
          ${writer(t)}</div>`).join('')}</div>
        <button class="btn btn-lg btn-block ${all ? 'btn-green' : 'btn-dark'}" data-action="close" ${dis}>⏹ Eingabe schließen &amp; gegenlesen</button>
        <p class="muted small">Die Uhr schließt nicht von selbst – du entscheidest.</p>
        <button class="btn btn-dark btn-block" data-action="swap" ${dis || (leftW ? '' : 'disabled')}>🔄 Anderes Wort (jemand kennt es)</button>
        <details class="ks-h-details"><summary class="small">Bedeutung (nur für dich)</summary>${lexikon(w)}</details>
      </div>`);
      return;
    }

    if (g.step === 'check') {
      const knows = hg().knows || {};
      patch(box, `<div class="panel h-card">${head}${lexikon(w)}
        <p class="small">Gegenlesen: Bessere Tippfehler direkt im Feld aus. Auf dem TV steht alles in Großbuchstaben, <b>noch sieht es niemand</b>.</p>
        <div class="ks-h-teams">${teams.map((t) => `<div class="ks-h-team" style="--team:${ctx.teamColor(t.id)}">
          ${teamHead(t)}
          ${knows[t.id] ? '<div class="ks-h-knows">🎓 Hat das Wort gewusst: 2 Punkte, tippt nicht mit.</div>' : `
          <textarea class="field ks-h-edit" rows="2" maxlength="${MAX_LEN}" spellcheck="true" lang="de" data-team="${esc(t.id)}" placeholder="Keine Erklärung – du kannst hier eine eintragen">${esc(draftOf(g, t.id))}</textarea>
          <div class="ks-h-prev">${esc(caps(draftOf(g, t.id))) || '– keine Erklärung –'}</div>`}
          <button class="btn btn-dark btn-sm" data-action="knows" data-team="${esc(t.id)}" ${dis}>${knows[t.id] ? '↩ Doch nicht gewusst' : '🎓 Trifft die echte Bedeutung'}</button>
        </div>`).join('')}</div>
        <button class="btn btn-lg btn-block btn-green" data-action="show" ${dis}>📺 Alle Erklärungen zeigen</button>
      </div>`);
      return;
    }

    const by = hg().by || [];
    const label = (a) => (a === 'echt' ? '✅ echt' : a === 'falsch' ? '❌ unsere falsche' : `🤥 ${esc(ctx.team(a)?.name || '?')}`);
    const optList = `<div class="ks-h-opts">${(g.opts || []).map((t, i) => `
      <div class="ks-h-opt ${by[i] === 'echt' ? 'is-true' : ''}"><b>${LETTERS[i]}</b><span>${esc(t)} <small>${label(by[i])}</small></span></div>`).join('')}</div>`;

    if (g.step === 'vote') {
      const voters = teams.filter((t) => !g.knows?.[t.id]);
      const all = voters.every((t) => voteOf(g, t.id) != null);
      patch(box, `<div class="panel h-card">${head}
        <p class="small">Lies alle Erklärungen laut vor. Wem welche gehört, siehst nur du.</p>${optList}
        <div class="ks-h-teams">${teams.map((t) => {
          if (g.knows?.[t.id]) return `<div class="ks-h-team" style="--team:${ctx.teamColor(t.id)}">${teamHead(t)}<div class="ks-h-knows">🎓 Wort gewusst, tippt nicht mit.</div></div>`;
          const v = voteOf(g, t.id);
          return `<div class="ks-h-team" style="--team:${ctx.teamColor(t.id)}">
            ${teamHead(t, `<span class="h-pill ${v != null ? 'ok' : ''}">${v != null ? '✔ getippt' : '… berät'}</span>`)}${writer(t)}
            <details class="ks-h-details"><summary class="small">Tipp ansehen / selbst eintragen</summary>
            <div class="ks-h-votes">${(g.opts || []).map((_, i) => `<button class="btn btn-sm ${v === i ? 'btn-green' : 'btn-dark'}" data-action="vote" data-team="${esc(t.id)}" data-i="${i}" ${dis || (by[i] === t.id ? 'disabled' : '')}>${LETTERS[i]}</button>`).join('')}</div></details>
          </div>`;
        }).join('')}</div>
        <button class="btn btn-lg btn-block ${all ? 'btn-green' : 'btn-dark'}" data-action="votes" ${dis}>👀 Schließen &amp; Tipps zeigen</button>
      </div>`);
      return;
    }

    const voteText = teams.map((t) => {
      const v = g.votes?.[t.id];
      return `<div class="ks-h-team" style="--team:${ctx.teamColor(t.id)}">${teamHead(t, g.step === 'reveal' ? `<span class="ks-h-pts">+${Number(g.award?.[t.id]) || 0}</span>` : '')}
        <div class="small">${g.knows?.[t.id] ? '🎓 Wort gewusst' : v == null ? 'Kein Tipp' : `Tipp: <b>${LETTERS[v]}</b>`}</div></div>`;
    }).join('');
    patch(box, `<div class="panel h-card">${head}${optList}
      <div class="ks-h-teams">${voteText}</div>
      ${g.step === 'votes' ? `<button class="btn btn-lg btn-block btn-green" data-action="reveal" ${dis}>🎬 Auflösen</button>` : nextBtn}
    </div>`);
  }

  const unsub = ctx.subscribe(draw);
  const iv = setInterval(() => { if (ctx.game().step === 'write') draw(); }, 500);
  draw();
  return () => { unsub(); clearInterval(iv); };
}
