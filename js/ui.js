/* UI rendering & interaction */
(function () {
  const U = S26.U, G = S26.G, AI = S26.AI;
  const { $, $$, esc } = U;
  const UI = { selected: null, cat: 'diplomacy', chronFilter: 'all', ngPick: null, ngPace: 'quarterly', provTab: 'gemini' };
  const MAX_ORDERS = 6;

  // ---------- generic ----------
  UI.openModal = (id) => $('#' + id).classList.add('on');
  UI.closeModal = (id) => $('#' + id).classList.remove('on');
  UI.tab = (t) => {
    $$('#right-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === t));
    $$('.tab-panel').forEach((p) => p.classList.toggle('on', p.id === 'tab-' + t));
  };

  UI.renderAll = () => {
    if (!G.state) return;
    UI.renderTopbar();
    UI.renderCommand();
    UI.renderDossier();
    UI.renderWorld();
    UI.renderChronicle();
    UI.renderTicker();
    S26.Map.refresh();
    $('#btn-undo').disabled = !G.hasUndo();
  };

  UI.renderAIPill = () => {
    const p = $('#ai-pill');
    p.textContent = 'AI: ' + AI.label();
    p.classList.toggle('off', !AI.isConfigured() || AI.settings.provider === 'offline');
  };

  // ---------- top bar ----------
  UI.renderTopbar = () => {
    const st = G.state, P = st.playerCode, n = st.nations[P];
    const eff = G.effective(P);
    $('#tb-date .val').textContent = `${G.dateLabel(st)} · T${st.turn}`;
    $('#tb-player').innerHTML = `${U.flagHTML(n)}<div><div class="nm">${esc(n.name)}</div><div class="ld">${esc(st.meta.title)} ${esc(st.meta.leaderName)}</div></div>`;
    const last = st.chronicle[st.chronicle.length - 1]?.playerDelta || {};
    const d = (v, digits = 0, money) => {
      if (!v || Math.abs(v) < (money ? 0.5 : 0.5)) return '';
      return `<span class="d ${v > 0 ? 'up' : 'down'}">${v > 0 ? '▲' : '▼'}${money ? U.money(Math.abs(v)).replace('$', '') : Math.abs(v).toFixed(digits)}</span>`;
    };
    const stat = (lbl, val, delta, color) => `<div class="stat"><div class="lbl">${lbl}</div><div class="val"${color ? ` style="color:${color}"` : ''}>${val}${delta || ''}</div></div>`;
    $('#tb-stats').innerHTML =
      stat('GDP', U.money(eff.gdp), d(last.gdp, 0, true)) +
      stat('Growth', (n.growth >= 0 ? '+' : '') + n.growth.toFixed(1) + '%') +
      stat('Military', Math.round(eff.mil), d(last.mil)) +
      stat('Stability', Math.round(n.stab) + '%', d(last.stab), U.stabColor(n.stab)) +
      stat('Approval', Math.round(st.player.approval) + '%', d(last.approval)) +
      stat('Influence', Math.round(st.player.influence), d(last.influence));
  };

  // ---------- command console ----------
  UI.targetName = () => {
    const st = G.state;
    if (UI.selected && UI.selected !== st.playerCode && st.nations[UI.selected]) return st.nations[G.ownerOf(UI.selected)].name;
    return null;
  };
  UI.fillTemplate = (tpl) => {
    const st = G.state;
    const target = UI.targetName() || '[target nation]';
    const tc = UI.selected && UI.selected !== st.playerCode ? G.ownerOf(UI.selected) : null;
    const bloc = tc ? (G.blocsOf(tc).find((b) => !G.blocsOf(st.playerCode).includes(b))?.name || '[bloc]') : '[bloc]';
    return tpl.text.replace(/\{target\}/g, target).replace(/\{bloc\}/g, bloc);
  };
  UI.addOrder = (cat, text) => {
    const st = G.state;
    st.draftOrders = st.draftOrders || [];
    text = String(text || '').trim();
    if (!text) { U.toast('Write an order first.', 'err'); return false; }
    if (st.draftOrders.length >= MAX_ORDERS) { U.toast(`You can issue at most ${MAX_ORDERS} orders per turn.`, 'err'); return false; }
    st.draftOrders.push({ id: U.uid(), cat, text: text.slice(0, 1200) });
    G.save();
    UI.renderCommand();
    return true;
  };

  UI.renderCommand = () => {
    const st = G.state;
    const orders = st.draftOrders || [];
    const cat = S26.ORDER_CATEGORIES.find((c) => c.id === UI.cat);
    const target = UI.targetName();
    const draft = $('#order-text')?.value || '';
    const nextDate = (() => { const c = { ...st.date }; if (st.meta.pace === 'yearly') c.year++; else { c.q++; if (c.q > 4) { c.q = 1; c.year++; } } return G.dateLabel(st, c); })();
    const advisor = st.advisor ? `<div class="section"><div class="advisor"><b>Chief of Staff Briefing</b>${esc(st.advisor)}</div></div>` : '';
    const gameOver = st.gameOver ? `<div class="section"><div class="advisor" style="border-color:var(--bad)"><b style="color:var(--bad)">Sovereignty Lost</b>Your nation is no longer independent. You may continue as a government-in-exile, undo the last turn, or start a new campaign.</div></div>` : '';
    $('#tab-command').innerHTML = `
      ${gameOver}${advisor}
      <div class="section">
        <div class="section-title">Draft Executive Order</div>
        <div class="cat-tabs">${S26.ORDER_CATEGORIES.map((c) => `<button data-cat="${c.id}" class="${c.id === UI.cat ? 'on' : ''}" title="${esc(c.name)}">${c.short}</button>`).join('')}</div>
        <div class="cat-name">${esc(cat.name)}</div>
        <textarea id="order-text" class="input" rows="4" maxlength="1200" placeholder="Write a free-form directive, e.g. “Open secret talks with Turkey on a Black Sea security pact; offer energy transit rights in exchange.”">${esc(draft)}</textarea>
        <div class="templates">${S26.TEMPLATES.filter((t) => t.cat === UI.cat).map((t, i) => `<button class="chip" data-tpl="${S26.TEMPLATES.indexOf(t)}">${esc(t.label)}</button>`).join('')}</div>
        <div class="order-actions">
          <div class="target-hint">${target ? `Target: <b>${esc(target)}</b>` : 'Click a nation on the map to set a target'}</div>
          <button class="btn small" id="btn-add-order">Add Order</button>
        </div>
      </div>
      <div class="section">
        <div class="section-title"><span>Orders This Turn</span><span>${orders.length}/${MAX_ORDERS}</span></div>
        <div class="orders">${orders.length ? orders.map((o) => `
          <div class="order" data-cat="${o.cat}"><span class="tag">${S26.ORDER_CATEGORIES.find((c) => c.id === o.cat)?.short || ''}</span><div class="tx">${esc(o.text)}</div><button class="rm" data-rm="${o.id}" title="Remove">×</button></div>`).join('')
        : '<div class="empty">No orders queued. You can also end the turn without orders and hold course.</div>'}</div>
      </div>
      <div class="exec-bar"><button class="btn gold" id="btn-exec">Execute Turn → ${esc(nextDate)}</button></div>`;

    $$('#tab-command .cat-tabs button').forEach((b) => b.onclick = () => { UI.cat = b.dataset.cat; UI.renderCommand(); });
    $$('#tab-command [data-tpl]').forEach((b) => b.onclick = () => {
      const ta = $('#order-text');
      ta.value = UI.fillTemplate(S26.TEMPLATES[+b.dataset.tpl]);
      ta.focus();
    });
    $('#btn-add-order').onclick = () => { if (UI.addOrder(UI.cat, $('#order-text').value)) { $('#order-text').value = ''; } };
    $('#order-text').onkeydown = (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('#btn-add-order').click(); };
    $$('#tab-command [data-rm]').forEach((b) => b.onclick = () => { st.draftOrders = orders.filter((o) => o.id !== b.dataset.rm); G.save(); UI.renderCommand(); });
    $('#btn-exec').onclick = UI.executeTurn;
  };

  // ---------- turn execution ----------
  UI.executeTurn = async () => {
    const st = G.state;
    const pending = $('#order-text')?.value.trim();
    if (pending && (st.draftOrders || []).length < MAX_ORDERS) {
      if (confirm('You have an unsaved order in the text box. Add it to this turn?')) UI.addOrder(UI.cat, pending);
    }
    if (!AI.isConfigured()) {
      U.toast('Configure an AI model in Settings first (or choose Offline mode).', 'err');
      UI.openSettings();
      return;
    }
    const orders = [...(st.draftOrders || [])];
    const busy = $('#busy'), logEl = $('#busy-log');
    logEl.innerHTML = '';
    $('#busy-title').textContent = `Simulating ${G.dateLabel(st)} — world response…`;
    const log = (m) => { logEl.innerHTML += `<div>› ${esc(m)}</div>`; logEl.scrollTop = logEl.scrollHeight; };
    busy.classList.add('on');
    const t0 = performance.now();
    const tick = setInterval(() => { $('#busy-title').textContent = `Simulating ${G.dateLabel(st)} — ${Math.round((performance.now() - t0) / 1000)}s`; }, 1000);
    try {
      const entry = await S26.Engine.runTurn(orders, log);
      G.state.draftOrders = [];
      G.save();
      busy.classList.remove('on');
      UI.renderAll();
      UI.showReport(entry);
    } catch (e) {
      busy.classList.remove('on');
      console.error(e);
      U.toast('Turn failed: ' + e.message, 'err');
      if (!/Cancelled/.test(e.message)) setTimeout(() => alert('The AI turn failed:\n\n' + e.message + '\n\nYour orders were kept. Check Settings → Test Connection, try another model, or enable the offline fallback.'), 50);
    } finally { clearInterval(tick); }
  };

  UI.showReport = (entry) => {
    const st = G.state;
    $('#rep-eyebrow').textContent = `Situation Report · ${entry.engine}`;
    $('#rep-title').textContent = `${entry.dateLabel} — Turn ${entry.turn} Results`;
    const pd = entry.playerDelta;
    const chip = (label, v, digits = 0, money) => {
      if (!v || Math.abs(v) < 0.05) return '';
      return `<span class="delta ${v > 0 ? 'up' : 'down'}">${v > 0 ? '+' : '−'}${money ? U.money(Math.abs(v)) : Math.abs(v).toFixed(digits)} ${label}</span>`;
    };
    const special = [...entry.terrEvents, ...entry.blocEvents].map((t) => `<span class="delta event">${esc(t)}</span>`).join('');
    $('#rep-body').innerHTML = `
      <div class="rep-grid">
        <div>
          <h4>Historical Summary</h4>
          <div class="rep-summary">${U.paragraphs(entry.summary)}</div>
          <h4 style="margin-top:14px">Your Nation</h4>
          <div class="deltas">${chip('GDP', pd.gdp, 0, true)}${chip('Stability', pd.stab)}${chip('Military', pd.mil)}${chip('Approval', pd.approval)}${chip('Influence', pd.influence)}${special}</div>
          ${st.advisor ? `<h4 style="margin-top:14px">Chief of Staff</h4><div class="advisor">${esc(st.advisor)}</div>` : ''}
        </div>
        <div>
          <h4>Order Outcomes</h4>
          ${entry.outcomes.length ? entry.outcomes.map(UI.outcomeHTML).join('') : '<div class="empty">No orders were issued.</div>'}
          <h4 style="margin-top:14px">Headlines</h4>
          ${entry.headlines.slice(0, 6).map(UI.newsHTML).join('')}
        </div>
      </div>`;
    UI.openModal('modal-report');
  };

  UI.outcomeHTML = (o) => `<div class="outcome ${o.outcome}"><span class="orz">${esc(o.outcome)}</span> <span class="ot">${esc(o.order)}</span><div class="oe">${esc(o.explanation)}</div></div>`;
  UI.newsHTML = (h) => `<div class="news ${h.type === 'cable' ? 'cable' : ''}"><div class="nt"><span class="ntype ${h.type}">${h.type.toUpperCase()}</span>${esc(h.title)}</div>${h.body ? `<div class="nb">${esc(h.body)}</div>` : ''}</div>`;

  // ---------- dossier ----------
  UI.selectNation = (id) => {
    if (!G.state || !G.state.nations[id]) return;
    UI.selected = id;
    S26.Map.select(id);
    UI.renderDossier();
    UI.tab('dossier');
    if ($('#tab-command .target-hint')) $('#tab-command .target-hint').innerHTML = UI.targetName() ? `Target: <b>${esc(UI.targetName())}</b>` : 'Click a nation on the map to set a target';
  };

  UI.renderDossier = () => {
    const st = G.state;
    const id = UI.selected || st.playerCode;
    const n = st.nations[id];
    const P = st.playerCode;
    const owner = G.ownerOf(id);
    const isPlayer = owner === P && id === P;
    const ownedByPlayer = owner === P && id !== P;
    const rel = G.relLabel(st.nations[owner].rel);
    const realm = G.realm(id);
    const eff = G.effective(id);
    const blocs = G.blocsOf(owner === id ? id : owner);
    const ownBlocs = owner !== id ? G.blocsOf(id).filter((b) => !blocs.includes(b)) : [];
    const badges = [];
    if (isPlayer) badges.push(`<span class="badge" style="color:var(--gold);border-color:rgba(232,184,74,.5)">YOUR NATION</span>`);
    else if (ownedByPlayer) badges.push(`<span class="badge" style="color:var(--gold);border-color:rgba(232,184,74,.5)">YOUR TERRITORY</span>`);
    else badges.push(`<span class="badge" style="color:${rel.color};border-color:${rel.color}80">${rel.label.toUpperCase()} · ${st.nations[owner].rel > 0 ? '+' : ''}${Math.round(st.nations[owner].rel)}</span>`);
    if (owner !== id) badges.push(`<span class="badge" style="color:var(--text-2);border-color:var(--line-2)">UNDER ${esc(st.nations[owner].name.toUpperCase())}</span>`);
    if (n.originalName) badges.push(`<span class="badge" style="color:var(--accent);border-color:rgba(76,194,255,.4)">UNIFIED STATE</span>`);

    const meter = (label, val, max, color, txt) => `<div class="meter"><div class="ml">${label}</div><div class="mv" style="color:${color}">${txt ?? Math.round(val)}</div><div class="bar"><i style="width:${U.clamp(val / max * 100, 0, 100)}%;background:${color}"></i></div></div>`;
    const relVal = st.nations[owner].rel;
    const meters = isPlayer
      ? meter('Military Power', eff.mil, 100, 'var(--accent)') + meter('Stability', n.stab, 100, U.stabColor(n.stab), Math.round(n.stab) + '%') +
        meter('Approval', st.player.approval, 100, 'var(--gold)', Math.round(st.player.approval) + '%') + meter('Global Influence', st.player.influence, 100, '#a78bfa')
      : meter('Military Power', realm.length > 1 ? eff.mil : n.mil, 100, 'var(--accent)') + meter('Stability', n.stab, 100, U.stabColor(n.stab), Math.round(n.stab) + '%') +
        `<div class="meter" style="grid-column:span 2"><div class="ml">Diplomatic stance toward ${esc(st.nations[P].name)}</div><div class="mv" style="color:${ownedByPlayer ? 'var(--gold)' : rel.color}">${ownedByPlayer ? 'Administered by you' : rel.label + ' (' + (relVal > 0 ? '+' : '') + Math.round(relVal) + ')'}</div><div class="bar" style="position:relative"><i style="width:${(relVal + 100) / 2}%;background:${rel.color}"></i></div></div>`;

    const evs = n.events.length ? n.events.map((e) => `<li><span>${esc(e.date)}</span>${esc(e.text)}</li>`).join('')
      : `<li class="muted">No notable events recorded since January 2026.</li>`;
    const tens = st.tensions.filter((t) => t.parties.includes(id)).map((t) => `<li><span>Tension · severity ${t.severity}</span>${esc(t.title)}: ${esc(t.desc)}</li>`).join('');

    const actions = (!isPlayer && !ownedByPlayer && id !== 'ATA') ? `
      <div class="section"><div class="section-title">Quick Directives</div>
        <div class="dossier-actions">
          <button class="btn small" data-qa="0">Propose Union</button>
          <button class="btn small" data-qa="1">Diplomatic Summit</button>
          <button class="btn small" data-qa="5">Trade Agreement</button>
          <button class="btn small" data-qa="6">Impose Sanctions</button>
          <button class="btn small" data-qa="9">Covert Operation</button>
          <button class="btn small" data-qa="3">Unification Vote</button>
        </div></div>` : '';

    $('#tab-dossier').innerHTML = `
      <div class="dossier-head">${U.flagHTML(n)}<div><h3>${esc(n.name)}</h3><div class="formal">${esc(n.originalName ? 'formerly ' + n.originalName : (n.formal || n.subregion || ''))}</div><div>${badges.join('')}</div></div></div>
      <div class="kv">
        <div class="k">Head of State</div><div class="v">${esc(n.hos)}</div>
        ${n.hog ? `<div class="k">Head of Gov.</div><div class="v">${esc(n.hog)}</div>` : ''}
        <div class="k">Government</div><div class="v">${esc(n.gov)}</div>
        <div class="k">GDP (nominal)</div><div class="v mono">${U.money(n.gdp)}${realm.length > 1 ? ` <span class="muted">· realm ${U.money(eff.gdp)}</span>` : ''}</div>
        <div class="k">Growth</div><div class="v mono">${n.growth >= 0 ? '+' : ''}${n.growth.toFixed(1)}% / yr</div>
        <div class="k">Population</div><div class="v mono">${U.pop(realm.length > 1 ? eff.pop : n.pop)}</div>
        <div class="k">Region</div><div class="v">${esc(n.subregion || n.continent || '—')}</div>
      </div>
      <div class="meters">${meters}</div>
      <div class="section"><div class="section-title">Alliances &amp; Blocs</div>
        <div class="bloc-tags">${[...blocs, ...ownBlocs].map((b) => `<span class="bloc-tag" title="${esc(b.name)} — ${esc(b.type)}"><i style="background:${b.color}"></i>${esc(b.short)}</span>`).join('') || '<span class="muted small">Unaligned</span>'}</div>
      </div>
      ${realm.length > 1 ? `<div class="section"><div class="section-title">Realm &amp; Territories (${realm.length - 1})</div><div class="bloc-tags">${realm.filter((c) => c !== id).map((c) => `<span class="bloc-tag" style="cursor:pointer" data-goto="${c}">${esc(st.nations[c].name)}</span>`).join('')}</div></div>` : ''}
      ${actions}
      <div class="section"><div class="section-title">Recent Events</div><ul class="events">${tens}${evs}</ul></div>`;

    $$('#tab-dossier [data-qa]').forEach((b) => b.onclick = () => {
      const tpl = S26.TEMPLATES[+b.dataset.qa];
      if (UI.addOrder(tpl.cat, UI.fillTemplate(tpl))) { U.toast(`Order queued: ${tpl.label} → ${UI.targetName()}`, 'ok'); }
    });
    $$('#tab-dossier [data-goto]').forEach((b) => b.onclick = () => { UI.selectNation(b.dataset.goto); S26.Map.flyTo(b.dataset.goto); });
  };

  // ---------- world tab ----------
  UI.renderWorld = () => {
    const st = G.state;
    const sovereign = Object.values(st.nations).filter((n) => G.ownerOf(n.id) === n.id && n.id !== 'ATA');
    const byGdp = sovereign.map((n) => ({ n, v: G.effective(n.id).gdp })).sort((a, b) => b.v - a.v).slice(0, 10);
    const byMil = sovereign.map((n) => ({ n, v: G.effective(n.id).mil })).sort((a, b) => b.v - a.v).slice(0, 10);
    const rank = (list, fmt) => list.map((x, i) => `<div class="rank-row" data-goto="${x.n.id}"><span class="n">${i + 1}</span><span style="${x.n.id === st.playerCode ? 'color:var(--gold)' : ''}">${esc(x.n.name)}</span><span class="v">${fmt(x.v)}</span></div>`).join('');
    const custom = st.blocs.filter((b) => b.custom);
    const blocRow = (b) => `<div class="bloc-row ${b.custom ? 'custom' : ''}"><div class="bh"><i style="background:${b.color}"></i>${esc(b.name)}<small>${b.members.length} members${b.custom ? ' · est. ' + esc(b.founded) : ''}</small></div><div class="bm">${esc(b.type)} — ${b.members.map((c) => esc(st.nations[c]?.name || c)).join(', ')}</div></div>`;
    $('#tab-world').innerHTML = `
      <div class="section"><div class="section-title">Active Tensions</div>
        ${st.tensions.map((t) => `<div class="tension"><div class="th"><span>${esc(t.title)}</span><span class="sev" style="color:${U.stabColor(100 - t.severity)}">${t.severity}${t.status && t.status !== 'ongoing' ? ' · ' + esc(t.status) : ''}</span></div><div class="td">${esc(t.desc)}</div><div class="bar"><i style="width:${t.severity}%;background:${U.stabColor(100 - t.severity)}"></i></div></div>`).join('') || '<div class="empty">The world is at peace. Suspiciously.</div>'}
      </div>
      ${custom.length ? `<div class="section"><div class="section-title">New Unions &amp; Alliances</div>${custom.map(blocRow).join('')}</div>` : ''}
      <div class="section"><div class="section-title">Established Blocs</div>${st.blocs.filter((b) => !b.custom).map(blocRow).join('')}</div>
      <div class="section"><div class="section-title">Largest Economies</div>${rank(byGdp, U.money)}</div>
      <div class="section"><div class="section-title">Military Power Index</div>${rank(byMil, (v) => Math.round(v))}</div>`;
    $$('#tab-world [data-goto]').forEach((b) => b.onclick = () => { UI.selectNation(b.dataset.goto); S26.Map.flyTo(b.dataset.goto); });
  };

  // ---------- chronicle ----------
  UI.renderChronicle = () => {
    const st = G.state;
    const f = UI.chronFilter;
    const el = $('#chronicle');
    if (!st.chronicle.length) {
      el.innerHTML = `<div class="turn-block"><div class="turn-head"><b>JANUARY 2026</b><span>Campaign start</span></div>
        <div class="summary"><p>${esc(st.meta.title)} ${esc(st.meta.leaderName)} takes office in ${esc(st.nations[st.playerCode].name)}. ${esc(st.meta.vision || '')}</p></div>
        ${st.tensions.slice(0, 6).map((t) => UI.newsHTML({ type: t.severity >= 75 ? 'breaking' : 'world', title: t.title, body: t.desc })).join('')}</div>`;
      return;
    }
    el.innerHTML = st.chronicle.slice().reverse().map((c) => {
      const heads = c.headlines.filter((h) => f === 'all' || (f === 'cable' ? h.type === 'cable' : f === 'headline' ? h.type !== 'cable' : false));
      const parts = [];
      if (f === 'all') {
        parts.push(`<div class="summary">${U.paragraphs(c.summary)}</div>`);
        const special = [...(c.terrEvents || []), ...(c.blocEvents || [])].map((t) => `<span class="delta event">${esc(t)}</span>`).join('');
        const dup = /^(Territory →|Joined |Left |Alliance Formed|Union Formed|.* Dissolved)/;
        const pd = (c.deltas || []).filter((d) => d.code === st.playerCode && d.dir !== 'event').map((d) => `<span class="delta ${d.dir}">${esc(d.label)}</span>`).join('');
        const others = (c.deltas || []).filter((d) => d.dir === 'event' && !dup.test(d.label)).slice(0, 6).map((d) => `<span class="delta event">${esc(st.nations[d.code]?.name || d.code)}: ${esc(d.label)}</span>`).join('');
        if (special || pd || others) parts.push(`<div class="deltas">${special}${pd}${others}</div>`);
      }
      if (f === 'all' || f === 'outcome') parts.push(c.outcomes.map(UI.outcomeHTML).join(''));
      if (f !== 'outcome') parts.push(heads.map(UI.newsHTML).join(''));
      return `<div class="turn-block"><div class="turn-head"><b>${esc(c.dateLabel)}</b><span>Turn ${c.turn} · ${esc(c.engine || '')}</span></div>${parts.join('')}</div>`;
    }).join('');
  };

  UI.renderTicker = () => {
    const st = G.state;
    const last = st.chronicle[st.chronicle.length - 1];
    const items = last ? last.headlines.filter((h) => h.type !== 'cable').map((h) => [h.type.toUpperCase(), h.title])
      : st.tensions.map((t) => [t.severity >= 75 ? 'BREAKING' : 'WORLD', t.title + ': ' + t.desc]);
    $('#ticker-track').innerHTML = items.map(([t, h]) => `<span><b>${esc(t)}</b>${esc(h)}</span>`).join('');
  };

  // ---------- new game ----------
  UI.openNewGame = () => {
    const list = Object.values(window.WORLD_GEOJSON.features).map((f) => f.properties).filter((p) => p.playable);
    UI.ngNations = list.map((p) => ({ ...p, base: S26.BASE[p.id] })).sort((a, b) => a.name.localeCompare(b.name));
    $('#ng-continue').hidden = !G.hasSave();
    $('#titles-list').innerHTML = S26.TITLES.map((t) => `<option value="${esc(t)}">`).join('');
    $('#ng-visions').innerHTML = S26.VISIONS.map((v, i) => `<span class="chip" data-v="${i}">${esc(v.name)}</span>`).join('');
    $$('#ng-visions .chip').forEach((c) => c.onclick = () => {
      $$('#ng-visions .chip').forEach((x) => x.classList.remove('on'));
      c.classList.add('on');
      $('#ng-vision').value = S26.VISIONS[+c.dataset.v].name + ': ' + S26.VISIONS[+c.dataset.v].text;
    });
    UI.renderNGList();
    UI.renderNGPreview();
    UI.openModal('modal-newgame');
    setTimeout(() => $('#ng-search').focus(), 50);
  };
  UI.renderNGList = () => {
    const q = $('#ng-search').value.trim().toLowerCase();
    const items = UI.ngNations.filter((n) => !q || n.name.toLowerCase().includes(q) || n.id.toLowerCase() === q);
    const groups = {};
    items.forEach((n) => { (groups[n.continent] = groups[n.continent] || []).push(n); });
    const order = ['Europe', 'Asia', 'North America', 'South America', 'Africa', 'Oceania', 'Seven seas (open ocean)'];
    $('#ng-list').innerHTML = Object.keys(groups).sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((g) =>
      `<div class="ng-group">${esc(g)}</div>` + groups[g].map((n) => `<div class="ng-item ${UI.ngPick === n.id ? 'on' : ''}" data-id="${n.id}">${U.flagHTML({ id: n.id, iso2: n.iso2 })}<span>${esc(n.name)}</span><span class="gdp">${U.money(n.base ? n.base.gdp : n.gdp * 1.25)}</span></div>`).join('')
    ).join('') || '<div class="empty" style="margin:10px">No nation matches.</div>';
    $$('#ng-list .ng-item').forEach((el) => el.onclick = () => { UI.ngPick = el.dataset.id; UI.renderNGList(); UI.renderNGPreview(); });
  };
  UI.renderNGPreview = () => {
    const el = $('#ng-preview');
    const p = UI.ngNations.find((n) => n.id === UI.ngPick);
    $('#ng-start').disabled = !p;
    if (!p) { el.innerHTML = '<div class="muted" style="padding:30px 0;text-align:center">Select a nation from the list.<br><span class="small">You can play any of the world\'s 200+ states and territories, from superpowers to microstates.</span></div>'; return; }
    const b = p.base || {};
    const blocs = S26.BLOCS.filter((x) => x.members.includes(p.id)).map((x) => `<span class="bloc-tag"><i style="background:${x.color}"></i>${esc(x.short)}</span>`).join('') || '<span class="muted small">Unaligned</span>';
    const gdp = b.gdp || p.gdp * 1.25;
    const mil = b.mil ?? '≈' + Math.round(3 + 5 * Math.log10(gdp + 1) + 2.5 * Math.log10(p.pop / 1e6 + 1));
    const stab = b.stab ?? '≈';
    const tension = S26.TENSIONS.filter((t) => t.parties.includes(p.id)).map((t) => t.title);
    el.innerHTML = `
      <div class="dossier-head" style="margin-bottom:6px">${U.flagHTML({ id: p.id, iso2: p.iso2 })}<div><h3>${esc(p.name)}</h3><div class="formal">${esc(b.gov || p.formal || p.subregion)}</div></div></div>
      <div class="small muted">${esc(b.hos || '')}${b.hog ? ' · ' + esc(b.hog) : ''}</div>
      <div class="meters">
        <div class="meter"><div class="ml">GDP</div><div class="mv">${U.money(gdp)}</div></div>
        <div class="meter"><div class="ml">Population</div><div class="mv">${U.pop(p.pop)}</div></div>
        <div class="meter"><div class="ml">Military</div><div class="mv">${mil}</div></div>
        <div class="meter"><div class="ml">Stability</div><div class="mv" style="color:${typeof stab === 'number' ? U.stabColor(stab) : 'inherit'}">${stab}${typeof stab === 'number' ? '%' : ''}</div></div>
      </div>
      <div class="bloc-tags" style="margin-top:10px">${blocs}</div>
      ${tension.length ? `<div class="small" style="margin-top:8px;color:var(--warn)">Involved in: ${esc(tension.join(' · '))}</div>` : ''}`;
    if (!$('#ng-title').value) $('#ng-title').placeholder = /PM|Prime/.test(b.hog || '') ? 'Prime Minister' : /King|Emir|Sultan/.test(b.hos || '') ? (b.hos.split(' ')[0]) : 'President';
  };
  UI.startNewGame = () => {
    if (!UI.ngPick) return;
    if (G.state && G.state.turn > 1 && !confirm('Start a new campaign? Your current autosave will be replaced. Export it first if you want to keep it.')) return;
    G.newCampaign({
      player: UI.ngPick,
      leaderName: $('#ng-leader').value.trim() || 'The Leader',
      title: $('#ng-title').value.trim() || $('#ng-title').placeholder || 'President',
      vision: $('#ng-vision').value.trim(),
      pace: UI.ngPace,
    });
    localStorage.removeItem('s26.prev');
    G.save();
    UI.selected = G.state.playerCode;
    UI.closeModal('modal-newgame');
    UI.renderAll();
    S26.Map.select(G.state.playerCode);
    S26.Map.flyTo(G.state.playerCode);
    UI.tab('command');
    U.toast(`Campaign started: ${G.state.nations[G.state.playerCode].name}, ${G.longDate()}.`, 'ok');
    if (!AI.isConfigured() || (AI.settings.provider !== 'offline' && !localStorage.getItem('s26.settings'))) setTimeout(() => { U.toast('Set up your free AI model in Settings before ending your first turn.'); }, 900);
  };

  // ---------- settings ----------
  UI.openSettings = () => {
    const s = AI.settings;
    UI.provTab = s.provider;
    $('#s-gem-key').value = s.gemini.key; $('#s-gem-model').value = s.gemini.model;
    $('#s-or-key').value = s.openrouter.key; $('#s-or-model').value = s.openrouter.model;
    $('#s-ol-endpoint').value = s.ollama.endpoint; $('#s-ol-model').value = s.ollama.model;
    $('#s-temp').value = s.temperature; $('#s-temp-val').textContent = s.temperature;
    $('#s-timeout').value = s.timeoutSec; $('#s-json').checked = s.jsonMode; $('#s-fallback').checked = s.fallback;
    $('#s-test-result').textContent = ''; $('#s-test-result').className = 'test-result';
    UI.renderProvTabs();
    UI.openModal('modal-settings');
  };
  UI.renderProvTabs = () => {
    $$('#prov-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.p === UI.provTab));
    $$('.prov-panel').forEach((p) => p.classList.toggle('on', p.dataset.p === UI.provTab));
  };
  UI.readSettings = () => ({
    provider: UI.provTab,
    gemini: { key: $('#s-gem-key').value.trim(), model: $('#s-gem-model').value.trim() || 'gemini-2.5-flash' },
    openrouter: { key: $('#s-or-key').value.trim(), model: $('#s-or-model').value.trim() || 'deepseek/deepseek-r1:free' },
    ollama: { endpoint: $('#s-ol-endpoint').value.trim() || 'http://localhost:11434', model: $('#s-ol-model').value.trim() || 'qwen2.5:14b' },
    temperature: +$('#s-temp').value,
    timeoutSec: U.clamp(+$('#s-timeout').value || 240, 20, 900),
    jsonMode: $('#s-json').checked,
    fallback: $('#s-fallback').checked,
  });

  // ---------- wiring ----------
  UI.bind = () => {
    $$('[data-close]').forEach((b) => b.onclick = () => b.closest('.modal-backdrop').classList.remove('on'));
    $$('.modal-backdrop').forEach((m) => m.addEventListener('mousedown', (e) => { if (e.target === m && m.id !== 'modal-newgame') m.classList.remove('on'); }));
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      ['modal-report', 'modal-settings'].forEach(UI.closeModal);
      if (G.state) UI.closeModal('modal-newgame');
    });
    $$('#right-tabs button').forEach((b) => b.onclick = () => UI.tab(b.dataset.t));
    $$('#overlay-switch button').forEach((b) => b.onclick = () => {
      $$('#overlay-switch button').forEach((x) => x.classList.toggle('on', x === b));
      S26.Map.setOverlay(b.dataset.o);
    });
    $$('#chron-filter button').forEach((b) => b.onclick = () => {
      $$('#chron-filter button').forEach((x) => x.classList.toggle('on', x === b));
      UI.chronFilter = b.dataset.f; UI.renderChronicle();
    });
    $('#tb-player').onclick = () => { UI.selectNation(G.state.playerCode); S26.Map.flyTo(G.state.playerCode); };
    $('#btn-settings').onclick = UI.openSettings;
    $('#ai-pill').onclick = UI.openSettings;
    $('#btn-new').onclick = UI.openNewGame;
    $('#btn-export').onclick = () => { if (G.state) { G.exportJSON(); U.toast('Campaign exported.', 'ok'); } };
    const importClick = () => $('#file-import').click();
    $('#btn-import').onclick = importClick;
    $('#ng-import').onclick = importClick;
    $('#file-import').onchange = async (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        G.importJSON(await file.text());
        UI.selected = G.state.playerCode;
        UI.closeModal('modal-newgame');
        UI.renderAll();
        S26.Map.flyTo(G.state.playerCode);
        U.toast(`Timeline imported: ${G.state.nations[G.state.playerCode].name}, ${G.dateLabel()}. It is a new branch.`, 'ok');
      } catch (err) { U.toast('Import failed: ' + err.message, 'err'); }
    };
    $('#btn-undo').onclick = () => {
      if (!confirm('Revert to the state before the last turn? (Only one level of undo is kept.)')) return;
      if (G.undo()) { UI.renderAll(); U.toast('Last turn reverted.', 'ok'); }
    };
    // new game
    $('#ng-search').oninput = UI.renderNGList;
    $$('#ng-pace button').forEach((b) => b.onclick = () => { UI.ngPace = b.dataset.p; $$('#ng-pace button').forEach((x) => x.classList.toggle('on', x === b)); });
    $('#ng-start').onclick = UI.startNewGame;
    $('#ng-continue').onclick = () => {
      if (G.loadSave()) { UI.selected = G.state.playerCode; UI.closeModal('modal-newgame'); UI.renderAll(); S26.Map.flyTo(G.state.playerCode); }
    };
    // settings
    $$('#prov-tabs button').forEach((b) => b.onclick = () => { UI.provTab = b.dataset.p; UI.renderProvTabs(); });
    $('#s-temp').oninput = () => { $('#s-temp-val').textContent = $('#s-temp').value; };
    $('#s-save').onclick = () => { AI.save(UI.readSettings()); UI.renderAIPill(); UI.closeModal('modal-settings'); U.toast('Settings saved: ' + AI.label(), 'ok'); };
    $('#s-test').onclick = async () => {
      const r = $('#s-test-result');
      const s = UI.readSettings();
      if (!AI.isConfigured(s)) { r.className = 'test-result err'; r.textContent = 'Enter an API key and a model first.'; return; }
      r.className = 'test-result'; r.textContent = 'Testing ' + AI.label(s) + '…';
      $('#s-test').disabled = true;
      try { r.textContent = await AI.test(s); r.className = 'test-result ok'; }
      catch (e) { r.textContent = e.message; r.className = 'test-result err'; }
      finally { $('#s-test').disabled = false; }
    };
    $('#busy-cancel').onclick = () => S26.Engine.cancel();
  };

  S26.UI = UI;
})();
