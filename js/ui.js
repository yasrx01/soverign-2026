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

  // ---------- floating panels ----------
  const UI_KEY = 's26.ui';
  UI.panels = { left: true, right: true };
  UI.setPanel = (side, open, persist = true) => {
    UI.panels[side] = open;
    $('#' + side).classList.toggle('collapsed', !open);
    document.body.classList.toggle(side + '-open', open);
    if (persist) { try { localStorage.setItem(UI_KEY, JSON.stringify(UI.panels)); } catch (e) { /* ignore */ } }
  };
  UI.initPanels = () => {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(UI_KEY) || 'null'); } catch (e) { saved = null; }
    const wide = window.innerWidth >= 1500;
    UI.setPanel('left', saved ? !!saved.left : wide, false);
    UI.setPanel('right', saved ? !!saved.right : true, false);
  };

  UI.renderAll = () => {
    if (!G.state) return;
    UI.renderTopbar();
    UI.renderCommand();
    UI.renderDossier();
    UI.renderUnion();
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
    $('#tb-date .val').textContent = `${G.clockLabel(st)} · T${st.turn}`;
    const pu = G.playerUnion();
    const uf = pu ? `<span class="tb-uflag" title="${esc(pu.name)}">${S26.Flags.svg(pu.flag, 33, 22)}</span>` : '';
    $('#tb-player').innerHTML = `${pu && pu.stage === 'federation' ? '' : U.flagHTML(n)}${uf}<div><div class="nm">${esc(n.name)}</div><div class="ld">${esc(st.meta.title)} ${esc(st.meta.leaderName)}</div></div>`;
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
  UI.addOrder = (cat, text, extra) => {
    const st = G.state;
    st.draftOrders = st.draftOrders || [];
    text = String(text || '').trim();
    if (!text) { U.toast('Write an order first.', 'err'); return false; }
    if (st.draftOrders.length >= MAX_ORDERS) { U.toast(`You can issue at most ${MAX_ORDERS} orders per turn.`, 'err'); return false; }
    st.draftOrders.push({ id: U.uid(), cat, text: text.slice(0, 1200), ...(extra || {}) });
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
      ${gameOver}${UI.crisisCard()}${advisor}${UI.factionsCompact()}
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
          <div class="order" data-cat="${o.cat}"><span class="tag">${S26.ORDER_CATEGORIES.find((c) => c.id === o.cat)?.short || ''}</span><div class="tx">${esc(o.text)}${o.cost ? `<span class="cost">−${o.cost} Influence${o.op === 'covert' ? ' · high risk' : ''}</span>` : ''}${o.tag && !o.cost ? `<span class="cost tagc">${esc(o.tag)}</span>` : ''}</div><button class="rm" data-rm="${o.id}" title="Remove">×</button></div>`).join('')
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
    $$('#tab-command [data-rm]').forEach((b) => b.onclick = () => {
      const gone = orders.find((o) => o.id === b.dataset.rm);
      if (gone && gone.cost) { st.player.influence = Math.min(100, st.player.influence + gone.cost); U.toast(`Order removed. ${gone.cost} Influence refunded.`, 'ok'); UI.renderTopbar(); }
      st.draftOrders = orders.filter((o) => o.id !== b.dataset.rm); G.save(); UI.renderCommand();
    });
    const oc = $('#btn-open-crisis'); if (oc) oc.onclick = () => UI.openCrisis(false);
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
    if (!orders.length && !confirm('Advance to next ' + (G.yearsPerTurn(st) === 1 ? 'year' : 'quarter') + ' with 0 executive orders? The world will continue evolving.')) return;
    UI.runTurnFlow(orders);
  };

  UI.runTurnFlow = async (orders) => {
    const busy = $('#busy'), logEl = $('#busy-log');
    const st = G.state;
    logEl.innerHTML = '';
    busy.classList.remove('failed'); $('#busy-err').hidden = true; $('#be-pick').hidden = true;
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
      await UI.rollCalendar(entry.clockFrom, entry.clockTo, entry.headlines);
      UI.renderAll();
      const sn = G.state;
      UI.queue = [];
      if (sn.pendingCharter) { UI.queue.push(() => UI.openCharter(true)); sn.pendingCharter = null; G.save(); }
      if (sn.crisis && !sn.crisis.resolved) UI.queue.push(() => UI.openCrisis(true));
      UI.showReport(entry);
      UI.waitFor = 'modal-report';
    } catch (e) {
      console.error(e);
      if (/Cancelled/.test(e.message)) { busy.classList.remove('on'); U.toast('Turn cancelled. Your orders were kept.', 'ok'); }
      else UI.showTurnError(e, orders);
    } finally { clearInterval(tick); }
  };

  UI.showTurnError = (e, orders) => {
    const busy = $('#busy'), s = AI.settings;
    busy.classList.add('failed');
    $('#busy-title').textContent = 'Turn failed';
    $('#be-msg').textContent = e.message + ' Your orders were kept, and nothing was simulated.';
    $('#busy-err').hidden = false; $('#be-pick').hidden = true;
    $('#be-retry').onclick = () => UI.runTurnFlow(orders);
    $('#be-close').onclick = () => busy.classList.remove('on');
    $('#be-switch').onclick = () => {
      if (s.provider !== 'gemini') { busy.classList.remove('on'); UI.openSettings(); return; }
      $('#be-model').innerHTML = AI.GEMINI_MODELS.map((m) => `<option value="${m.id}" ${m.id === s.gemini.model ? 'selected' : ''}>${esc(m.label)}</option>`).join('');
      $('#be-pick').hidden = false;
    };
    $('#be-apply').onclick = () => {
      AI.save({ ...s, gemini: { ...s.gemini, model: $('#be-model').value } });
      UI.renderAIPill();
      UI.runTurnFlow(orders);
    };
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
    const special = [...entry.terrEvents, ...entry.blocEvents, ...(entry.unionEvents || []), ...(entry.chokeEvents || [])].map((t) => `<span class="delta event">${esc(t)}</span>`).join('');
    $('#rep-body').innerHTML = `
      <div class="rep-grid">
        <div>
          <h4>Historical Summary</h4>
          <div class="rep-summary">${U.paragraphs(entry.summary)}</div>
          <h4 style="margin-top:14px">Your Nation</h4>
          <div class="deltas">${chip('GDP', pd.gdp, 0, true)}${chip('Stability', pd.stab)}${chip('Military', pd.mil)}${chip('Approval', pd.approval)}${chip('Influence', pd.influence)}${special}${(entry.ledgerEvents || []).map((t) => `<span class="delta event">${esc(t)}</span>`).join('')}</div>
          ${UI.factionChips(entry.playerFactions)}
          ${st.advisor ? `<h4 style="margin-top:14px">Chief of Staff</h4><div class="advisor">${esc(st.advisor)}</div>` : ''}
        </div>
        <div>
          <h4>Order Outcomes</h4>
          ${entry.outcomes.length ? entry.outcomes.map(UI.outcomeHTML).join('') : '<div class="empty">No orders were issued.</div>'}
          ${(entry.worldMoves || []).length ? `<h4 style="margin-top:14px">Rivals &amp; World Moves</h4>${UI.movesHTML(entry.worldMoves)}` : ''}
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
    UI.setPanel('right', true, false);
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
    const un = G.unionOf(id);
    if (un) badges.push(`<span class="badge" style="color:${un.color};border-color:${un.color}80">${esc(un.name.toUpperCase())} · ${G.STAGE_LABEL[un.stage].toUpperCase()}</span>`);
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

    const figs = !isPlayer && !ownedByPlayer && id !== 'ATA' ? S26.Chat.figures(id) : null;
    const talk = figs ? `
      <div class="section"><div class="section-title">Diplomatic Channel</div>
        <button class="btn gold" style="width:100%" data-chat="hos">Speak with Leader${figs.list[0].name ? ': ' + esc(figs.list[0].name) : ''}</button>
        <div class="figure-list">${figs.list.slice(1).map((f) => `<button class="figure" data-chat="${f.id}"><span>${esc(f.name || f.role)}</span><small>${esc(f.name ? f.role : 'Minister / official')}</small></button>`).join('')}</div>
        <button class="btn" style="width:100%;margin-top:8px" data-summit="1">Convene Regional Summit</button>
        ${owner !== id ? `<div class="muted small" style="margin-top:6px">${esc(n.name)} is administered by ${esc(st.nations[owner].name)}, so talks are held with its government.</div>` : ''}
      </div>` : '';
    const ops = figs ? UI.opsSection(id, owner) : '';
    const history = !isPlayer && !ownedByPlayer ? UI.historySection(owner) : '';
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
      ${UI.factionsSection(id, isPlayer)}
      <div class="section"><div class="section-title">Alliances &amp; Blocs</div>
        <div class="bloc-tags">${[...blocs, ...ownBlocs].map((b) => `<span class="bloc-tag" title="${esc(b.name)} — ${esc(b.type)}"><i style="background:${b.color}"></i>${esc(b.short)}</span>`).join('') || '<span class="muted small">Unaligned</span>'}</div>
      </div>
      ${realm.length > 1 ? `<div class="section"><div class="section-title">Realm &amp; Territories (${realm.length - 1})</div><div class="bloc-tags">${realm.filter((c) => c !== id).map((c) => `<span class="bloc-tag" style="cursor:pointer" data-goto="${c}">${esc(st.nations[c].name)}</span>`).join('')}</div></div>` : ''}
      ${talk}
      ${ops}
      ${history}
      ${actions}
      <div class="section"><div class="section-title">Recent Events</div><ul class="events">${tens}${evs}</ul></div>`;

    $$('#tab-dossier [data-qa]').forEach((b) => b.onclick = () => {
      const tpl = S26.TEMPLATES[+b.dataset.qa];
      if (UI.addOrder(tpl.cat, UI.fillTemplate(tpl))) { U.toast(`Order queued: ${tpl.label} → ${UI.targetName()}`, 'ok'); }
    });
    if (figs) UI.bindOps(id, owner);
    $$('#tab-dossier [data-summit]').forEach((b) => b.onclick = () => S26.Summit.openSetup(id));
    $$('#tab-dossier [data-chat]').forEach((b) => b.onclick = () => S26.Chat.openWith(id, b.dataset.chat));
    $$('#tab-dossier [data-goto]').forEach((b) => b.onclick = () => { UI.selectNation(b.dataset.goto); S26.Map.flyTo(b.dataset.goto); });
  };

  // ---------- union tab ----------
  UI.renderUnion = () => {
    const st = G.state, P = st.playerCode;
    const u = G.playerUnion();
    const nm = (c) => st.nations[c]?.name || c;
    const others = (st.unions || []).filter((x) => x !== u);
    const otherHTML = others.length ? others.map((o) => `<div class="union-row" data-goto="${o.leaderCountry}" style="cursor:pointer"><i style="background:${o.color}"></i><span>${esc(o.name)}<br><small>${G.STAGE_LABEL[o.stage]} · led by ${esc(nm(o.leaderCountry))} · ${o.members.length} members</small></span><small>${Math.round(o.integration)}%</small></div>`).join('') : '<div class="empty">No other unions exist yet.</div>';
    if (!u) {
      $('#tab-union').innerHTML = `
        <div class="section"><div class="section-title">Your Union</div>
          <div class="empty" style="text-align:left;padding:14px">${esc(nm(P))} is not part of a union. Deep integration moves through three stages: <b>Bloc</b> (trade and defense coordination), <b>Confederation</b> (shared institutions) and <b>Federation</b> (a single state). Select a friendly nation on the map, then propose a union.</div>
        </div>
        <div class="section"><div class="union-actions">
          <button class="btn" data-ua="convene">Convene Regional Summit</button>
          <button class="btn" data-ua="found">Propose a union with ${esc(UI.targetName() || 'the selected nation')}</button>
        </div></div>
        <div class="section"><div class="section-title">Unions in the World</div>${otherHTML}</div>`;
    } else {
      const stages = G.STAGES;
      const si = stages.indexOf(u.stage);
      const stageHTML = stages.map((k, i) => `<div class="st ${i < si ? 'done' : ''} ${i === si ? 'now' : ''}" ${i === si ? `style="background:${u.color}"` : ''}>${G.STAGE_LABEL[k]}</div>`).join('');
      const nextStage = stages[si + 1];
      const hint = nextStage ? `${G.STAGE_LABEL[nextStage]} needs ${G.STAGE_MIN[nextStage]}% integration.` : 'Fully integrated: a single constitutional state.';
      const memberOwners = new Set(u.members.map((c) => G.ownerOf(c)));
      const actors = [];
      Object.values(st.nations).forEach((n) => {
        if (n.id === 'ATA' || G.ownerOf(n.id) !== n.id || memberOwners.has(n.id) || G.unionOf(n.id)) return;
        const e = G.effective(n.id);
        actors.push({ gdp: e.gdp, mil: e.mil, pop: e.pop });
      });
      (st.unions || []).forEach((x) => actors.push({ gdp: x.combinedGDP, mil: x.combinedMilitary, pop: x.combinedPop || 0 }));
      const rk = (key, v) => 1 + actors.filter((a) => a[key] > v + 1e-9).length;
      const total = u.members.reduce((a, c) => a + (st.nations[c]?.gdp || 0), 0) || 1;
      const memberRows = u.members.map((c) => `<div class="union-row" data-goto="${c}" style="cursor:pointer"><i style="background:${u.color}"></i><span>${esc(nm(c))}${c === u.leaderCountry ? ' <span class="rank-pill">leader</span>' : ''}</span><small>${Math.round((st.nations[c]?.gdp || 0) / total * 100)}% GDP</small></div>`).join('');
      const inviteTarget = UI.selected && !memberOwners.has(G.ownerOf(UI.selected)) && UI.targetName() ? UI.targetName() : 'Neighbor';
      $('#tab-union').innerHTML = `
        <div class="union-head"><div class="union-flag">${S26.Flags.svg(u.flag, 72, 48)}</div><div><h3>${esc(u.name)}</h3>${u.motto ? `<div class="motto">“${esc(u.motto)}”</div>` : ''}<div class="muted small">Led by ${esc(nm(u.leaderCountry))}${u.founded ? ' · est. ' + esc(u.founded) : ''}</div></div></div>
        <div class="section"><div class="bloc-tags">${(u.pillars || []).map((p) => `<span class="bloc-tag"><i style="background:${u.color}"></i>${esc(p)}</span>`).join('') || '<span class="muted small">No charter pillars chosen yet.</span>'}</div><button class="btn small" id="btn-edit-charter" style="margin-top:10px">Edit Flag &amp; Charter</button></div>
        <div class="stage-track">${stageHTML}</div>
        <div class="section"><div class="section-title"><span>Integration</span><span class="mono">${Math.round(u.integration)}%</span></div>
          <div class="integ"><i style="width:${U.clamp(u.integration, 0, 100)}%;background:${u.color}"></i><b style="left:${G.STAGE_MIN.confederation}%"></b><b style="left:${G.STAGE_MIN.federation}%"></b></div>
          <div class="integ-lbl"><span>0</span><span>Confederation ${G.STAGE_MIN.confederation}</span><span>Federation ${G.STAGE_MIN.federation}</span></div>
          <div class="muted small" style="margin-top:6px">${esc(hint)}</div>
        </div>
        <div class="meters">
          <div class="meter"><div class="ml">Combined GDP <span class="rank-pill">#${rk('gdp', u.combinedGDP)}</span></div><div class="mv">${U.money(u.combinedGDP)}</div></div>
          <div class="meter"><div class="ml">Combined Military <span class="rank-pill">#${rk('mil', u.combinedMilitary)}</span></div><div class="mv">${Math.round(u.combinedMilitary)}</div></div>
          <div class="meter" style="grid-column:span 2"><div class="ml">Population <span class="rank-pill">#${rk('pop', u.combinedPop || 0)}</span></div><div class="mv">${U.pop(u.combinedPop || 0)}</div></div>
        </div>
        ${u.desc ? `<div class="section muted small">${esc(u.desc)}</div>` : ''}
        <div class="section"><div class="section-title">Diplomatic Actions</div><div class="union-actions">
          <button class="btn" data-ua="convene">Convene Regional Summit</button>
          <button class="btn" data-ua="summit">Host Integration Summit</button>
          <button class="btn" data-ua="invite">Invite ${esc(inviteTarget)} to Bloc</button>
          <button class="btn" data-ua="federate" ${u.stage === 'federation' ? 'disabled' : ''}>Propose Constitutional Federation</button>
        </div></div>
        <div class="section"><div class="section-title">Members (${u.members.length})</div>${memberRows}</div>
        ${others.length ? `<div class="section"><div class="section-title">Other Unions</div>${otherHTML}</div>` : ''}`;
    }
    const ec = $('#btn-edit-charter'); if (ec) ec.onclick = () => UI.openCharter(false);
    $$('#tab-union [data-goto]').forEach((b) => b.onclick = () => { UI.selectNation(b.dataset.goto); S26.Map.flyTo(b.dataset.goto); });
    $$('#tab-union [data-ua]').forEach((b) => b.onclick = () => {
      const k = b.dataset.ua;
      if (k === 'convene') { S26.Summit.openSetup(); return; }
      const tgt = UI.targetName();
      let text;
      if (k === 'found') {
        if (!tgt) { U.toast('Click a nation on the map to choose a partner first.', 'err'); return; }
        text = UI.fillTemplate(S26.TEMPLATES[0]);
      } else if (k === 'summit') {
        text = `Host an Integration Summit for the ${u.name} (currently a ${u.stage}), bringing all member leaders together to harmonise trade, defense and legal frameworks and deepen integration.`;
      } else if (k === 'invite') {
        const inside = UI.selected && u.members.map((c) => G.ownerOf(c)).includes(G.ownerOf(UI.selected));
        if (!tgt || inside) { U.toast('Click a nation outside the union on the map first.', 'err'); return; }
        text = `Invite ${tgt} to join the ${u.name} as a full member, launching an accession process and negotiating terms with existing members.`;
      } else {
        text = `Propose a Constitutional Federation for the ${u.name}: convene a constitutional convention to merge the member states into a single federal state with shared institutions, subject to ratification.`;
      }
      if (UI.addOrder('diplomacy', text)) U.toast('Order queued in Diplomacy. Open the Command tab to execute the turn.', 'ok');
    });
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
      ${UI.chokeSection()}
      ${UI.ledgerSection()}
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
        const special = [...(c.terrEvents || []), ...(c.blocEvents || []), ...(c.unionEvents || []), ...(c.chokeEvents || [])].map((t) => `<span class="delta event">${esc(t)}</span>`).join('');
        const dup = /^(Territory →|Joined |Left |Alliance Formed|Union |.* Dissolved)/;
        const pd = (c.deltas || []).filter((d) => d.code === st.playerCode && d.dir !== 'event').map((d) => `<span class="delta ${d.dir}">${esc(d.label)}</span>`).join('');
        const others = (c.deltas || []).filter((d) => d.dir === 'event' && !dup.test(d.label)).slice(0, 6).map((d) => `<span class="delta event">${esc(st.nations[d.code]?.name || d.code)}: ${esc(d.label)}</span>`).join('');
        const led = (c.ledgerEvents || []).map((t) => `<span class="delta event">${esc(t)}</span>`).join('');
        if (special || pd || others || led) parts.push(`<div class="deltas">${special}${led}${pd}${others}</div>`);
        if ((c.worldMoves || []).length) parts.push(`<div class="moves-wrap"><div class="mw-t">Rivals &amp; world moves</div>${UI.movesHTML(c.worldMoves)}</div>`);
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
    const inc = G.incumbent(p.id);
    const blocs = S26.BLOCS.filter((x) => x.members.includes(p.id)).map((x) => `<span class="bloc-tag"><i style="background:${x.color}"></i>${esc(x.short)}</span>`).join('') || '<span class="muted small">Unaligned</span>';
    const gdp = b.gdp || p.gdp * 1.25;
    const mil = b.mil ?? '≈' + Math.round(3 + 5 * Math.log10(gdp + 1) + 2.5 * Math.log10(p.pop / 1e6 + 1));
    const stab = b.stab ?? '≈';
    const tension = S26.TENSIONS.filter((t) => t.parties.includes(p.id)).map((t) => t.title);
    el.innerHTML = `
      <div class="dossier-head" style="margin-bottom:6px">${U.flagHTML({ id: p.id, iso2: p.iso2 })}<div><h3>${esc(p.name)}</h3><div class="formal">${esc(b.gov || p.formal || p.subregion)}</div></div></div>
      <div class="small muted">${esc(b.hos || '')}${b.hog ? ' · ' + esc(b.hog) : ''}</div>
      ${inc.name ? `<div class="chips" style="margin:8px 0 0"><span class="chip" id="ng-incumbent" title="Fill in the real leader">Play as the incumbent: ${esc(inc.title ? inc.title + ' ' : '')}${esc(inc.name)}</span></div>` : ''}
      <div class="meters">
        <div class="meter"><div class="ml">GDP</div><div class="mv">${U.money(gdp)}</div></div>
        <div class="meter"><div class="ml">Population</div><div class="mv">${U.pop(p.pop)}</div></div>
        <div class="meter"><div class="ml">Military</div><div class="mv">${mil}</div></div>
        <div class="meter"><div class="ml">Stability</div><div class="mv" style="color:${typeof stab === 'number' ? U.stabColor(stab) : 'inherit'}">${stab}${typeof stab === 'number' ? '%' : ''}</div></div>
      </div>
      <div class="bloc-tags" style="margin-top:10px">${blocs}</div>
      ${tension.length ? `<div class="small" style="margin-top:8px;color:var(--warn)">Involved in: ${esc(tension.join(' · '))}</div>` : ''}`;
    // auto-fill the real head of state; stays editable (we only overwrite values we filled ourselves)
    const ld = $('#ng-leader'), tt = $('#ng-title');
    if (inc.name && (!ld.value.trim() || ld.value === UI.ngAutoName)) { ld.value = inc.name; UI.ngAutoName = inc.name; }
    if (inc.title && (!tt.value.trim() || tt.value === UI.ngAutoTitle)) { tt.value = inc.title; UI.ngAutoTitle = inc.title; }
    const incBtn = $('#ng-incumbent');
    if (incBtn) incBtn.onclick = () => { $('#ng-leader').value = inc.name; $('#ng-title').value = inc.title || 'President'; };
    if (!$('#ng-title').value) $('#ng-title').placeholder = /PM|Prime/.test(b.hog || '') ? 'Prime Minister' : /King|Emir|Sultan/.test(b.hos || '') ? (b.hos.split(' ')[0]) : 'President';
  };
  UI.startNewGame = () => {
    if (!UI.ngPick) return;
    if (G.state && G.state.turn > 1 && !confirm('Start a new campaign? Your current autosave will be replaced. Export it first if you want to keep it.')) return;
    G.newCampaign({
      player: UI.ngPick,
      leaderName: $('#ng-leader').value.trim() || G.incumbent(UI.ngPick).name || 'The Leader',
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
    $('#s-gem-key').value = s.gemini.key;
    $('#s-gem-model').innerHTML = AI.GEMINI_MODELS.map((m) => `<option value="${m.id}">${esc(m.label)}</option>`).join('');
    $('#s-gem-model').value = AI.migrateModel(s.gemini.model);
    $('#s-or-key').value = s.openrouter.key; $('#s-or-model').value = s.openrouter.model;
    $('#s-ol-endpoint').value = s.ollama.endpoint; $('#s-ol-model').value = s.ollama.model;
    $('#s-temp').value = s.temperature; $('#s-temp-val').textContent = s.temperature;
    $('#s-timeout').value = s.timeoutSec; $('#s-json').checked = s.jsonMode;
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
    gemini: { key: $('#s-gem-key').value.trim(), model: AI.migrateModel($('#s-gem-model').value) },
    openrouter: { key: $('#s-or-key').value.trim(), model: $('#s-or-model').value.trim() || 'deepseek/deepseek-r1:free' },
    ollama: { endpoint: $('#s-ol-endpoint').value.trim() || 'http://localhost:11434', model: $('#s-ol-model').value.trim() || 'qwen2.5:14b' },
    temperature: +$('#s-temp').value,
    timeoutSec: U.clamp(+$('#s-timeout').value || 240, 20, 900),
    jsonMode: $('#s-json').checked,
  });

  // ---------- wiring ----------
  UI.bind = () => {
    $$('[data-close]').forEach((b) => b.onclick = () => b.closest('.modal-backdrop').classList.remove('on'));
    $$('.modal-backdrop').forEach((m) => m.addEventListener('mousedown', (e) => { if (e.target === m && m.id !== 'modal-newgame') m.classList.remove('on'); }));
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      ['modal-report', 'modal-settings'].forEach(UI.closeModal);
      if (S26.Chat) S26.Chat.close();
      if (G.state) UI.closeModal('modal-newgame');
    });
    $$('#right-tabs button').forEach((b) => b.onclick = () => UI.tab(b.dataset.t));
    $('#toggle-left').onclick = () => UI.setPanel('left', !UI.panels.left);
    $('#toggle-right').onclick = () => UI.setPanel('right', !UI.panels.right);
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
