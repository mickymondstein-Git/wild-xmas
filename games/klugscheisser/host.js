/* =====================================================================
   Klugscheißer – Moderation
   ▶ Wort zeigen → ein Team schreibt, jede Person eine falsche Erklärung
   (Uhr 2:00, schließt nicht von selbst); beim kleineren Team schreibt die
   Moderation eine dazu → ⏹ Eingabe schließen → gegenlesen und ausbessern
   (der TV zeigt noch nichts) → 📺 Alle Erklärungen zeigen → das andere Team
   tippt → 👀 Tipp zeigen → 🎬 Auflösen → nächstes Wort, Teams getauscht.
   Notfälle: anderes Wort, andere Person tippt, fehlende Erklärungen und
   den Tipp kannst du auch selbst eintragen.
   ===================================================================== */

import { WRITE_MS, MAX_LEN, LETTERS, caps, buildOptions, points, nextWriteTeam } from './index.js';
import { elapsed } from '../../js/core/live-game.js';

export default function mount(el, ctx) {
  const { esc, patch, onAction, toast } = ctx.ui;
  // Drei getrennte Teile: Während du im eigenen Feld tippst, laufen Uhr und Knöpfe weiter
  el.innerHTML = `<div class="ks-host"><div class="panel h-card">
    <div class="ks-h-main"></div><div class="ks-h-mod"></div><div class="ks-h-foot"></div></div></div>`;
  const box = el.firstElementChild;
  const [main, modBox, foot] = ['main', 'mod', 'foot'].map((x) => box.querySelector(`.ks-h-${x}`));
  let busy = false;
  let drafts = {};            // ausgebesserte Texte beim Gegenlesen { uid | 'mod': text }
  let draftQ = null;
  let modKey = '';            // Stand des eigenen Eingabefelds

  const hg = () => ctx.hostGame();
  const cur = () => (hg().words || [])[hg().qIdx ?? -1] || null;
  const activeTeams = () => {
    const tb = ctx.game().tiebreakTeams;
    return ctx.teams().filter((t) => (!tb || tb[t.id]) && ctx.players(t.id).length);
  };
  const writers = (g) => (g.writeTeam ? ctx.players(g.writeTeam) : []);
  const guessTeams = (g) => activeTeams().filter((t) => t.id !== g.writeTeam);
  const inputOf = (g, uid) => { const a = g.inputs?.[uid]; return a && a.q === g.qNo ? a : null; };
  const textOf = (g, who) => String((who === 'mod' ? hg().modText : inputOf(g, who)?.text) || '');
  const voteOf = (g, teamId) => { const v = inputOf(g, g.voters?.[teamId])?.vote; return Number.isInteger(v) ? v : null; };
  const draftOf = (g, who) => (draftQ === g.qNo && who in drafts ? drafts[who] : textOf(g, who));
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
    const teams = activeTeams();
    if (!swap && teams.length < 2) { toast('Es müssen mindestens zwei Teams Mitspieler haben.', 'bad'); return; }
    const writeTeam = swap ? g.writeTeam : nextWriteTeam(teams.map((t) => t.id), g.wrote || {});
    const wrote = swap ? g.wrote : { ...(g.wrote || {}), [writeTeam]: (g.wrote?.[writeTeam] || 0) + 1 };
    const round = wrote[writeTeam] - 1;
    const voters = swap ? g.voters : Object.fromEntries(teams.filter((t) => t.id !== writeTeam).map((t) => {
      const ps = ctx.players(t.id);
      return [t.id, ps[round % ps.length].uid];
    }));
    // Schreibt das kleinere Team, hilft die Moderation mit einer Erklärung aus
    const size = (id) => ctx.players(id).length;
    const extra = swap ? !!g.extra : teams.some((t) => size(t.id) > size(writeTeam));
    drafts = {};
    draftQ = null;
    modKey = '';
    await ctx.updateHostGame({ qIdx, by: null, modText: null });
    await ctx.updateGame({
      step: 'write', qNo, word: w.wort, writeTeam, wrote, voters, extra, inputs: null, opts: null, by: null, votes: null, award: null,
      inputsOpen: true, timer: { running: true, startAt: ctx.api.now(), elapsed: 0, limit: WRITE_MS },
    });
  }

  const setDraft = (who, text) => {
    const g = ctx.game();
    if (draftQ !== g.qNo) { drafts = {}; draftQ = g.qNo; }
    drafts[who] = text;
  };
  const saveMod = () => ctx.updateHostGame({ modText: draftOf(ctx.game(), 'mod') || null });

  onAction(box, {
    ask: () => once(() => ask(false)),
    swap: () => once(() => ask(true)),
    // andere Person gibt den Tipp ab (Handy leer, gerade nicht im Raum …)
    voter: (d) => once(async () => {
      const g = ctx.game();
      if (g.step !== 'vote') return;
      const ps = ctx.players(d.team);
      const i = ps.findIndex((p) => p.uid === g.voters?.[d.team]);
      const next = ps[(i + 1) % ps.length];
      if (next) await ctx.updateGame({ [`voters/${d.team}`]: next.uid });
    }),
    extra: () => once(async () => {
      const g = ctx.game();
      if (['write', 'check'].includes(g.step)) await ctx.updateGame({ extra: !g.extra });
    }),
    hint: () => once(async () => {
      setDraft('mod', cur()?.falsch || '');
      modKey = '';
      await saveMod();
      draw();
    }),
    close: () => once(async () => {
      if (ctx.game().step !== 'write') return;
      await ctx.updateGame({ step: 'check', inputsOpen: false });
    }),
    show: () => once(async () => {
      const g = ctx.game();
      if (g.step !== 'check') return;
      // Steht der Cursor noch in einem Feld (iPad!), würde die Ansicht sonst nicht wechseln
      if (box.contains(document.activeElement)) document.activeElement.blur();
      const texts = {};
      for (const who of [...writers(g).map((p) => p.uid), ...(g.extra ? ['mod'] : [])]) {
        const txt = caps(draftOf(g, who));
        if (txt) texts[who] = txt;
      }
      if (!Object.keys(texts).length) { toast('Es fehlt noch mindestens eine falsche Erklärung.', 'bad'); return; }
      const opts = buildOptions(cur(), texts);
      if (opts.length > LETTERS.length) { toast(`Höchstens ${LETTERS.length} Erklärungen passen auf den TV – bitte ein Feld leeren.`, 'bad'); return; }
      if (new Set(opts.map((o) => o.text)).size < opts.length) {
        toast('Zwei Erklärungen sind gleich – bitte eine etwas umformulieren.', 'bad');
        return;
      }
      await ctx.updateHostGame({ by: opts.map((o) => o.by) });
      await ctx.updateGame({ step: 'vote', opts: opts.map((o) => o.text), inputs: null, inputsOpen: true });
    }),
    // Tipp eines Teams von Hand eintragen
    vote: (d) => once(async () => {
      const g = ctx.game();
      if (g.step !== 'vote') return;
      await ctx.updateGame({ [`inputs/${g.voters[d.team]}`]: { q: g.qNo, vote: Number(d.i) } });
    }),
    votes: () => once(async () => {
      if (ctx.game().step !== 'vote') return;
      await ctx.updateGame({ inputsOpen: false });
      const g = ctx.game();
      const votes = {};
      for (const t of guessTeams(g)) { const v = voteOf(g, t.id); if (v != null) votes[t.id] = v; }
      await ctx.updateGame({ step: 'votes', votes });
    }),
    reveal: () => once(async () => {
      const g = ctx.game();
      if (g.step !== 'votes') return;
      const by = hg().by || [];
      const award = points(by, g.votes, g.writeTeam);
      await ctx.updateGame({ step: 'reveal', by, award });
      for (const [id, n] of Object.entries(award)) await ctx.addRoundPoints(id, n);
    }),
  });

  box.addEventListener('input', (e) => {
    const t = e.target.closest('.ks-h-edit');
    if (!t) return;
    setDraft(t.dataset.who, t.value);
    const p = t.parentElement.querySelector('.ks-h-prev');
    if (p) p.textContent = preview(t.value);
  });
  box.addEventListener('change', (e) => { if (e.target.closest('.ks-h-edit')?.dataset.who === 'mod') saveMod().catch(() => {}); });

  const preview = (text) => caps(text) || '– leer, kommt nicht vor –';
  const editor = (g, who, ph) => `
    <textarea class="field ks-h-edit" rows="2" maxlength="${MAX_LEN}" spellcheck="true" lang="de" data-who="${esc(who)}" placeholder="${ph}">${esc(draftOf(g, who))}</textarea>
    <div class="ks-h-prev">${esc(preview(draftOf(g, who)))}</div>`;

  /** Eigenes Feld der Moderation – wird nur neu gebaut, wenn sich wirklich etwas ändert. */
  function drawMod(g, dis) {
    const on = g.step === 'write' || g.step === 'check';
    const key = on ? `${g.qNo}/${hg().qIdx}/${!!g.extra}/${dis}` : 'aus';
    if (key === modKey) return;
    modKey = key;
    const n = writers(g).length;
    modBox.innerHTML = !on ? '' : g.extra ? `
      <b>🎩 Deine falsche Erklärung</b>
      ${editor(g, 'mod', 'Schreib hier eine für das Team mit')}
      <div class="h-actions">
        <button class="btn btn-dark btn-sm" data-action="hint" ${dis}>💡 Vorschlag übernehmen</button>
        <button class="btn btn-dark btn-sm" data-action="extra" ${dis}>Ohne mich</button>
      </div>` : `
      <div class="small muted">Das Team hat ${n} ${n === 1 ? 'Person' : 'Personen'}, du musst nichts schreiben.</div>
      <button class="btn btn-dark btn-sm" data-action="extra" ${dis}>＋ Trotzdem eine dazuschreiben</button>`;
  }

  function draw() {
    const g = ctx.game();
    if (!g.id) return;
    const dis = g.phase === 'result' ? 'disabled' : '';
    const leftW = (hg().words || []).length - ((hg().qIdx ?? -1) + 1);
    const wt = g.writeTeam ? { ...ctx.team(g.writeTeam), id: g.writeTeam } : null;
    const guess = guessTeams(g);
    const nextId = nextWriteTeam(activeTeams().map((t) => t.id), g.wrote || {});
    const nextBtn = `<button class="btn btn-lg btn-block btn-green" data-action="ask" ${dis || (leftW ? '' : 'disabled')}>
      ▶ ${g.step === 'idle' ? 'Erstes Wort zeigen' : 'Nächstes Wort'}</button>
      <p class="muted small">Es ${g.step === 'idle' ? 'schreibt' : 'schreibt dann'}: <b>${esc(ctx.team(nextId)?.name || '–')}</b>. Noch ${leftW} ${leftW === 1 ? 'Wort' : 'Wörter'}${g.contentSource === 'beispiel' ? ' (Beispiele)' : ''}.</p>`;
    drawMod(g, dis);

    if (g.step === 'idle') {
      patch(main, `<p>Der TV zeigt ein kaum bekanntes Wort. <b>Ein Team schreibt</b>, jede Person eine eigene falsche Erklärung.
        Beim kleineren Team schreibst du eine mit. <b>Das andere Team rät</b>: 2 Punkte für die echte Erklärung,
        sonst 1 Punkt fürs schreibende Team. Danach wird gewechselt.</p>`);
      patch(foot, nextBtn);
      return;
    }

    const w = cur();
    const head = `<div class="label muted">Wort ${g.qNo}</div><div class="ks-h-word">${esc(g.word || '')}</div>`;
    const real = `<div class="ks-h-lex"><div><b>✅ Echt:</b> ${esc(w?.echt || '')}</div></div>`;
    const card = (t, inner) => `<div class="ks-h-team" style="--team:${ctx.teamColor(t.id)}">${inner}</div>`;
    const row = (name, extra = '') => `<div class="ks-h-teamhead"><b><span class="ks-dot"></span>${esc(name)}</b>${extra}</div>`;

    if (g.step === 'write') {
      const ms = Math.max(0, left(g));
      const ws = writers(g);
      const all = ws.every((p) => textOf(g, p.uid));
      patch(main, `${head}
        <div class="ks-h-clock ${ms <= 15000 ? 'is-last' : ''}">⏱ ${ms > 0 ? `${Math.ceil(ms / 1000)} s` : 'Zeit um'}</div>
        <div class="ks-h-teams">${card(wt, `<div class="label muted">✍️ ${esc(wt?.name || '')} schreiben</div>
          ${ws.map((p) => row(p.name, `<span class="h-pill ${textOf(g, p.uid) ? 'ok' : ''}">${textOf(g, p.uid) ? '✔ da' : '… schreibt'}</span>`)).join('')}`)}</div>
        ${real}`);
      patch(foot, `<button class="btn btn-lg btn-block ${all ? 'btn-green' : 'btn-dark'}" data-action="close" ${dis}>⏹ Eingabe schließen &amp; gegenlesen</button>
        <p class="muted small">Die Uhr schließt nicht von selbst – du entscheidest.</p>
        <button class="btn btn-dark btn-block" data-action="swap" ${dis || (leftW ? '' : 'disabled')}>🔄 Anderes Wort (jemand kennt es)</button>`);
      return;
    }

    if (g.step === 'check') {
      patch(main, `${head}${real}
        <p class="small">Gegenlesen: Bessere Tippfehler direkt im Feld aus. Trifft eine die echte Bedeutung, formuliere sie um oder leere das Feld. <b>Noch sieht es niemand.</b></p>
        <div class="ks-h-teams">${writers(g).map((p) => card(wt, `${row(p.name)}${editor(g, p.uid, 'Keine Erklärung – du kannst hier eine eintragen')}`)).join('')}</div>`);
      patch(foot, `<button class="btn btn-lg btn-block btn-green" data-action="show" ${dis}>📺 Alle Erklärungen zeigen</button>`);
      return;
    }

    const by = hg().by || [];
    const label = (a) => (a === 'echt' ? '✅ echt' : `🤥 ${a === 'mod' ? 'von dir' : esc(ctx.player(a)?.name || '?')}`);
    const optList = `<div class="ks-h-opts">${(g.opts || []).map((t, i) => `
      <div class="ks-h-opt ${by[i] === 'echt' ? 'is-true' : ''}"><b>${LETTERS[i]}</b><span>${esc(t)} <small>${label(by[i])}</small></span></div>`).join('')}</div>`;

    if (g.step === 'vote') {
      const all = guess.every((t) => voteOf(g, t.id) != null);
      patch(main, `${head}
        <p class="small">Lies alle Erklärungen laut vor. Von wem welche ist, siehst nur du.</p>${optList}
        <div class="ks-h-teams">${guess.map((t) => {
          const v = voteOf(g, t.id);
          return card(t, `${row(t.name, `<span class="h-pill ${v != null ? 'ok' : ''}">${v != null ? '✔ getippt' : '… berät'}</span>`)}
            <div class="small muted ks-h-writer">📱 ${esc(ctx.player(g.voters?.[t.id])?.name || '–')} tippt
              ${ctx.players(t.id).length > 1 ? `<button class="btn btn-dark btn-sm" data-action="voter" data-team="${esc(t.id)}" ${dis}>🔄 andere Person</button>` : ''}</div>
            <div class="small">Oder hier eintragen:</div>
            <div class="ks-h-votes">${(g.opts || []).map((_, i) => `<button class="btn btn-sm ${v === i ? 'btn-green' : 'btn-dark'}" data-action="vote" data-team="${esc(t.id)}" data-i="${i}" ${dis}>${LETTERS[i]}</button>`).join('')}</div>`);
        }).join('')}</div>`);
      patch(foot, `<button class="btn btn-lg btn-block ${all ? 'btn-green' : 'btn-dark'}" data-action="votes" ${dis}>👀 Schließen &amp; Tipp zeigen</button>`);
      return;
    }

    const pts = (id) => (g.step === 'reveal' ? `<span class="ks-h-pts">+${Number(g.award?.[id]) || 0}</span>` : '');
    patch(main, `${head}${optList}
      <div class="ks-h-teams">${guess.map((t) => card(t, `${row(t.name, pts(t.id))}
        <div class="small">${g.votes?.[t.id] == null ? 'Kein Tipp' : `Tipp: <b>${LETTERS[g.votes[t.id]]}</b>`}</div>`)).join('')}
      ${wt ? card(wt, `${row(wt.name, pts(wt.id))}<div class="small">haben geschrieben</div>`) : ''}</div>`);
    patch(foot, g.step === 'votes' ? `<button class="btn btn-lg btn-block btn-green" data-action="reveal" ${dis}>🎬 Auflösen</button>` : nextBtn);
  }

  const unsub = ctx.subscribe(draw);
  const iv = setInterval(() => { if (ctx.game().step === 'write') draw(); }, 500);
  draw();
  return () => { unsub(); clearInterval(iv); };
}
