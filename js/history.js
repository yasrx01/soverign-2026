/* Living history: yearly chapters from the campaign timeline, plus an AI-written retrospective */
(function () {
  const U = S26.U, G = S26.G, AI = S26.AI, UI = S26.UI;
  const { $, $$, esc } = U;
  const H = { cur: null, busy: false };

  H.SYSTEM = `You are a historian writing an encyclopedia article in the style of Wikipedia about an alternate-history campaign set in the real world from January 2026. The article covers the rise, rivals, wars, treaties, unions, domestic politics and legacy of a nation under the leader the user names.
Rules:
- Neutral, encyclopedic tone, past tense, third person. Never address the reader or mention a game, simulation, player or AI.
- Use ONLY the facts in the record provided. You may connect them with cause and effect and measured interpretation, but do not invent specific events, dates, casualty figures or statistics that are not given. Do not invent quotations.
- Structure with markdown headings: start with a short lead paragraph (no heading), then sections using "## " headings, for example: Background, Rise to power and early policy, Foreign policy and rivalries, Unions and treaties, Domestic politics, Economy and strategic position, Legacy so far. Use "### " for subsections if useful. Write 700-1200 words.
- Plain markdown only: paragraphs, headings, optional bullet lists, **bold** for key terms. No tables, no code, no links.`;

  const kindLabel = { conflict: 'Conflict', treaty: 'Treaty', union: 'Union', regime: 'Regime', territory: 'Territory', crisis: 'Crisis', domestic: 'Domestic', chokepoint: 'Chokepoint', move: 'Rival move', player: 'Decision', event: 'Event' };

  H.years = () => { const out = []; for (let y = 2026; y <= G.state.date.year; y++) out.push(y); return out; };

  const firstSentences = (text, max) => {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    if (t.length <= max) return t;
    const cut = t.slice(0, max);
    const i = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('; '));
    return (i > max * 0.5 ? cut.slice(0, i + 1) : cut.replace(/\s+\S*$/, '') + '…');
  };

  H.chapter = (year) => {
    const st = G.state;
    const entries = st.chronicle.filter((c) => String(c.dateLabel).includes(String(year)));
    const tl = (st.timeline || []).filter((t) => t.year === year);
    const of = (...ks) => tl.filter((t) => ks.includes(t.kind));
    const groups = [
      ['Wars & conflicts', of('conflict')],
      ['Treaties, blocs & unions', of('treaty', 'union')],
      ['Regime & leadership changes', of('regime')],
      ['Borders & territory', of('territory')],
      ['Crises & chokepoints', of('crisis', 'domestic', 'chokepoint')],
      ['Rival maneuvers', of('move')],
      ['Your decisions', of('player')],
    ].filter((g) => g[1].length);
    const n = (k) => tl.filter((t) => t.kind === k).length;
    const turmoil = n('conflict') + n('crisis') + n('domestic');
    const accord = n('treaty') + n('union');
    const theme = n('regime') + n('territory') >= Math.max(turmoil, accord, 2) ? 'Upheaval' : turmoil >= accord && turmoil >= 2 ? 'Turmoil' : accord >= 2 ? 'Alliances' : 'Consolidation';
    const first = entries[0] && entries[0].snapshot, last = entries.length && entries[entries.length - 1].snapshot;
    const prior = st.chronicle.filter((c) => c.snapshot && !String(c.dateLabel).includes(String(year)) && +String(c.dateLabel).slice(-4) < year).slice(-1)[0];
    const from = prior ? prior.snapshot : st.startStats;
    return { year, entries, tl, groups, theme, complete: st.date.year > year, from, to: last || null, hasData: entries.length || tl.length };
  };

  H.chapterHTML = (year) => {
    const st = G.state, ch = H.chapter(year);
    const pn = st.nations[st.playerCode];
    if (!ch.hasData) return `<h3>${year}</h3><div class="empty">Nothing has happened in ${year} yet.</div>`;
    const stat = (label, a, b, fmt) => (a != null && b != null ? `<span class="delta ${b >= a ? 'up' : 'down'}">${label} ${fmt(a)} → ${fmt(b)}</span>` : '');
    const statsRow = ch.to && ch.from
      ? `<div class="deltas">${stat('GDP', ch.from.gdp, ch.to.gdp, (v) => U.money(v))}${stat('Military', ch.from.mil, ch.to.mil, (v) => Math.round(v))}${stat('Stability', ch.from.stab, ch.to.stab, (v) => Math.round(v) + '%')}${stat('Approval', ch.from.approval, ch.to.approval, (v) => Math.round(v) + '%')}${stat('Influence', ch.from.influence, ch.to.influence, (v) => Math.round(v))}</div>` : '';
    const lede = `${ch.complete ? 'In' : 'So far in'} ${year}, ${esc(st.meta.title)} ${esc(st.meta.leaderName)} led ${esc(pn.name)} through a year of <b>${ch.theme.toLowerCase()}</b>${ch.tl.length ? `, with ${ch.tl.length} notable developments recorded` : ''}.`;
    const paras = ch.entries.map((c) => `<p><span class="hq">${esc(c.dateLabel)}</span> ${esc(firstSentences(c.summary, 260))}</p>`).join('');
    const groups = ch.groups.map(([title, items]) => `<div class="hg"><div class="section-title">${esc(title)}</div><ul>${items.slice(0, 7).map((t) => `<li><small>${esc(G.clockLabel(st, t.date))}</small> ${esc(t.text)}</li>`).join('')}${items.length > 7 ? `<li class="muted">…and ${items.length - 7} more</li>` : ''}</ul></div>`).join('');
    return `<div class="hist-eyebrow">${ch.complete ? 'Completed year' : 'In progress'} · ${ch.entries.length} turn${ch.entries.length === 1 ? '' : 's'}</div>
      <h3>${year}: The Year of ${ch.theme}</h3><p class="hist-lede">${lede}</p>${statsRow}
      <div class="hist-sec">${paras}</div>${groups}`;
  };

  // minimal markdown for the retrospective
  H.md = (text) => {
    const blocks = esc(String(text || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^```(?:markdown|md)?\s*|```\s*$/g, '').trim()).split(/\n{2,}/);
    const inline = (s) => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*(?!\s)([^*]+?)\*(?!\*)/g, '$1<i>$2</i>');
    return blocks.map((b) => {
      b = b.trim();
      if (!b) return '';
      if (/^###\s/.test(b)) return `<h5>${inline(b.replace(/^###\s*/, ''))}</h5>`;
      if (/^##\s/.test(b)) return `<h4>${inline(b.replace(/^##\s*/, ''))}</h4>`;
      if (/^#\s/.test(b)) return `<h3>${inline(b.replace(/^#\s*/, ''))}</h3>`;
      if (/^[-*]\s/.test(b)) return `<ul>${b.split(/\n/).map((l) => `<li>${inline(l.replace(/^[-*]\s*/, ''))}</li>`).join('')}</ul>`;
      return `<p>${inline(b.replace(/\n/g, ' '))}</p>`;
    }).join('');
  };

  // ---------- retrospective ----------
  H.buildPrompt = (state) => {
    const P = state.playerCode, pn = state.nations[P], e = G.effective(P), s0 = state.startStats || {};
    let tl = state.timeline.slice();
    if (tl.length > 140) tl = tl.filter((t) => !['player', 'move'].includes(t.kind)).slice(-140);
    const lines = tl.map((t) => `[${G.clockLabel(state, t.date)}] ${kindLabel[t.kind] || t.kind}: ${t.text}`).join('\n') || '(no major events recorded yet)';
    const summaries = state.chronicle.map((c) => `${c.dateLabel}: ${firstSentences(c.summary, 330)}`).join('\n');
    const un = state.unions.map((u) => `${u.name} (${u.stage}, integration ${Math.round(u.integration)}%, leader ${state.nations[u.leaderCountry]?.name}; members ${u.members.map((c) => state.nations[c]?.name).join(', ')}${(u.pillars || []).length ? '; pillars ' + u.pillars.join(', ') : ''}${u.motto ? '; motto "' + u.motto + '"' : ''})`).join('\n') || '(none)';
    const ledger = G.ledgerBlock(state, [P], 2600) || '(empty)';
    const rivals = Object.values(state.nations).filter((n) => G.ownerOf(n.id) === n.id && n.id !== P && n.playable).sort((a, b) => a.rel - b.rel).slice(0, 4).map((n) => `${n.name} (${G.relLabel(n.rel).label})`).join(', ');
    const allies = Object.values(state.nations).filter((n) => G.ownerOf(n.id) === n.id && n.id !== P && n.playable).sort((a, b) => b.rel - a.rel).slice(0, 4).map((n) => `${n.name} (${G.relLabel(n.rel).label})`).join(', ');
    const fp = state.factions && state.factions[P];
    return `SUBJECT: ${pn.name}, under ${state.meta.title} ${state.meta.leaderName}. Administration vision: ${state.meta.vision || 'unspecified'}.
RECORD COVERS: ${G.clockLabel(state, '2026-01-01')} to ${G.clockLabel(state)} (${state.turn - 1} turns played; pace ${state.meta.pace}).
POSITION THEN → NOW: GDP $${Math.round(s0.gdp || 0)}bn → $${Math.round(e.gdp)}bn; military index ${Math.round(s0.mil || 0)} → ${Math.round(e.mil)}; stability ${Math.round(s0.stab || 0)} → ${Math.round(pn.stab)}; approval ${Math.round(s0.approval || 0)} → ${Math.round(state.player.approval)}; global influence ${Math.round(s0.influence || 0)} → ${Math.round(state.player.influence)}.
TERRITORIES ADMINISTERED: ${G.realm(P).filter((c) => c !== P).map((c) => state.nations[c].name).join(', ') || 'none'}
UNIONS IN THE WORLD:\n${un}
CLOSEST PARTNERS: ${allies}
HARSHEST RIVALS: ${rivals}
DOMESTIC FACTIONS NOW: ${fp ? S26.FACTIONS.map((f) => f.short + ' ' + Math.round(fp[f.id]) + '%').join(', ') : 'n/a'}
TREATIES, PROMISES, FAVORS AND GRUDGES:\n${ledger}

TURN-BY-TURN SUMMARIES:\n${summaries || '(none)'}

TIMELINE OF EVENTS:\n${lines}

Write the encyclopedia article now.`;
  };

  H.offlineArticle = () => {
    const st = G.state, pn = st.nations[st.playerCode], e = G.effective(st.playerCode), s0 = st.startStats || {};
    const parts = [`${pn.name} under ${st.meta.title} ${st.meta.leaderName} is the subject of this campaign record, covering ${G.clockLabel(st, '2026-01-01')} to ${G.clockLabel(st)}. Over that period GDP moved from about ${U.money(s0.gdp || 0)} to ${U.money(e.gdp)}, and global influence from ${Math.round(s0.influence || 0)} to ${Math.round(st.player.influence)}.`];
    H.years().forEach((y) => {
      const ch = H.chapter(y);
      if (!ch.hasData) return;
      parts.push(`## ${y}: ${ch.theme}`);
      parts.push(ch.entries.map((c) => firstSentences(c.summary, 240)).join(' '));
      ch.groups.slice(0, 4).forEach(([t, items]) => parts.push(`**${t}.** ${items.slice(0, 4).map((x) => x.text).join('; ')}.`));
    });
    parts.push('## Legacy so far\nThe offline archive lists events but does not interpret them. Configure an AI model in Settings to have a historian write a full retrospective.');
    return parts.join('\n\n');
  };

  H.generate = async () => {
    const st = G.state;
    if (H.busy) return;
    if (!AI.isConfigured()) { U.toast('Configure an AI model in Settings first (or choose Offline).', 'err'); return; }
    if (!st.chronicle.length) { U.toast('Play at least one turn before asking for a retrospective.', 'err'); return; }
    H.busy = true; H.render();
    try {
      let text;
      if (AI.settings.provider === 'offline') text = H.offlineArticle();
      else {
        text = await AI.call(H.SYSTEM, H.buildPrompt(st), { json: false, maxTokens: 8192 });
        text = String(text).replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
        if (text.length < 200) throw new Error('The historian returned too little text.');
      }
      st.retrospective = { text, date: G.clockLabel(st), turn: st.turn, engine: AI.settings.provider === 'offline' ? 'Offline archive' : (AI.lastModelUsed ? 'Gemini · ' + AI.lastModelUsed : AI.label()) };
      G.save();
      U.toast('Historical retrospective written.', 'ok');
    } catch (e) {
      U.toast('The retrospective failed: ' + e.message, 'err');
    } finally { H.busy = false; H.render(); }
  };

  // ---------- modal ----------
  H.render = () => {
    const st = G.state;
    if (!st) return;
    const years = H.years();
    if (!H.cur) { const withData = years.filter((y) => H.chapter(y).hasData); H.cur = 'y' + (withData.length ? withData[withData.length - 1] : years[years.length - 1]); }
    $('#hist-nav').innerHTML = years.map((y) => `<button data-h="y${y}" class="${H.cur === 'y' + y ? 'on' : ''}"><b>${y}</b><small>${y === st.date.year ? 'in progress' : 'completed'}</small></button>`).join('')
      + `<button data-h="retro" class="${H.cur === 'retro' ? 'on' : ''}"><b>Retrospective</b><small>${st.retrospective ? 'written ' + esc(st.retrospective.date) : 'not yet written'}</small></button>`;
    $$('#hist-nav [data-h]').forEach((b) => b.onclick = () => { H.cur = b.dataset.h; H.render(); });
    const body = $('#hist-body');
    if (H.cur === 'retro') {
      const r = st.retrospective;
      body.innerHTML = `<div class="hist-eyebrow">Wikipedia-style retrospective</div>
        <div class="hist-actions"><button class="btn gold" id="hist-gen" ${H.busy ? 'disabled' : ''}>${H.busy ? 'The historian is writing…' : 'Generate Full Historical Retrospective'}</button>${r ? `<span class="muted small">Last written ${esc(r.date)} (turn ${r.turn}) · ${esc(r.engine)}</span>` : ''}</div>
        ${r ? `<div class="wiki">${H.md(r.text)}</div>` : '<div class="empty" style="margin-top:14px">No retrospective yet. It summarises your rise, rivals, unions, wars and legacy so far, using everything recorded in the archive.</div>'}`;
      const g = $('#hist-gen'); if (g) g.onclick = H.generate;
    } else {
      body.innerHTML = H.chapterHTML(+H.cur.slice(1));
    }
    body.scrollTop = 0;
  };

  UI.openHistory = () => {
    if (!G.state) { U.toast('Start a campaign first.', 'err'); return; }
    H.cur = null;
    H.render();
    UI.openModal('modal-history');
  };
  $('#btn-history').onclick = UI.openHistory;

  S26.History = H;
})();
