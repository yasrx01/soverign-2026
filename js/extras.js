/* Calendar roll-forward, union charter designer, turn-start crises, intelligence & covert ops */
(function () {
  const U = S26.U, G = S26.G, AI = S26.AI, UI = S26.UI, F = S26.Flags;
  const { $, $$, esc } = U;
  const clamp = U.clamp;

  // ---------- post-turn modal queue ----------
  UI.queue = [];
  UI.waitFor = null;
  UI.next = () => { UI.waitFor = null; const fn = UI.queue.shift(); if (fn) fn(); };
  ['modal-report', 'modal-charter', 'modal-crisis'].forEach((id) => {
    const el = $('#' + id);
    new MutationObserver(() => { if (!el.classList.contains('on') && UI.waitFor === id) UI.next(); }).observe(el, { attributes: true, attributeFilter: ['class'] });
  });

  // ---------- animated calendar ----------
  const fmtUTC = (ms) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  UI.rollCalendar = (fromISO, toISO, heads) => new Promise((resolve) => {
    const ov = $('#timelapse');
    const t0 = Date.parse(fromISO + 'T00:00:00Z'), t1 = Date.parse(toISO + 'T00:00:00Z');
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!ov || !(t1 > t0) || reduce) { resolve(); return; }
    const items = (heads || []).slice(0, 9);
    const dur = Math.min(10500, 3200 + items.length * 800);
    const turnNo = G.state.turn;
    const label = $('#tb-date .val');
    // month ticks along the track
    let ticks = '';
    for (let d = new Date(t0); d.getTime() < t1; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) {
      const x = ((d.getTime() - t0) / (t1 - t0)) * 100;
      if (x > 1 && x < 99) ticks += `<b style="left:${x.toFixed(2)}%"></b>`;
    }
    ov.innerHTML = `<div class="tl-card"><div class="tl-eyebrow">Time advances</div><div class="tl-date mono">${fmtUTC(t0)}</div>
      <div class="tl-track"><i class="tl-fill"></i>${ticks}</div>
      <div class="tl-ends"><span>${fmtUTC(t0)}</span><span>${fmtUTC(t1)}</span></div>
      <div class="tl-head"><span class="tl-type"></span><span class="tl-title"></span></div>
      <div class="tl-skip">Click anywhere to skip</div></div>`;
    ov.classList.add('on');
    const dateEl = $('.tl-date', ov), fill = $('.tl-fill', ov), head = $('.tl-head', ov), typeEl = $('.tl-type', ov), titleEl = $('.tl-title', ov);
    let start = null, shown = -1, raf = 0, done = false;
    const setDate = (ms) => { const t = fmtUTC(ms); dateEl.textContent = t; if (label) label.textContent = `${t} · T${turnNo}`; };
    const finish = () => {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      ov.onclick = null;
      setDate(t1);
      ov.classList.remove('on');
      resolve();
    };
    ov.onclick = finish;
    const step = (ts) => {
      if (start === null) start = ts;
      const p = Math.min(1, (ts - start) / dur);
      const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      setDate(t0 + (t1 - t0) * e);
      fill.style.width = (e * 100).toFixed(2) + '%';
      if (items.length) {
        const k = Math.min(items.length - 1, Math.floor(clamp((e - 0.04) / 0.92, 0, 0.999) * items.length));
        if (e > 0.04 && k !== shown) {
          shown = k;
          head.classList.remove('in');
          void head.offsetWidth;
          typeEl.textContent = String(items[k].type || 'world').toUpperCase();
          typeEl.className = 'tl-type ntype ' + (items[k].type || 'world');
          titleEl.textContent = items[k].title;
          head.classList.add('in');
        }
      }
      if (p < 1) raf = requestAnimationFrame(step); else setTimeout(finish, 700);
    };
    raf = requestAnimationFrame(step);
  });

  // ---------- union flag & charter designer ----------
  const NAME_PAT = F.PATTERNS, NAME_EMB = F.EMBLEMS;
  UI.unionFlagHTML = (u, w = 60, h = 40) => F.svg(u.flag, w, h);

  UI.openCharter = (auto) => {
    const st = G.state;
    const u = G.playerUnion();
    if (!u) { U.toast('Your nation is not part of a union yet.', 'err'); return; }
    if (auto) st.pendingCharter = null;
    UI.charter = { name: u.name, motto: u.motto || '', flag: { ...u.flag }, color: u.color, pillars: [...(u.pillars || [])], auto: !!auto, id: u.id };
    const c = UI.charter;
    $('#charter-eyebrow').textContent = auto ? `${G.STAGE_LABEL[u.stage]} stage reached` : 'Union identity';
    $('#charter-lead').textContent = auto
      ? `Your union has just become a ${u.stage}. Give it a name, a flag and a charter. The pillars you choose shape how members and rivals react.`
      : 'Edit the name, motto, flag and charter pillars of your union.';
    $('#charter-body').innerHTML = `
      <div class="charter-grid">
        <div class="charter-form">
          <label class="field-label" for="ch-name">Union Name</label>
          <input id="ch-name" class="input" maxlength="60" />
          <label class="field-label" for="ch-motto">Motto</label>
          <input id="ch-motto" class="input" maxlength="90" placeholder="e.g. Stronger together" />
          <label class="field-label">Flag Layout</label>
          <div class="chips" id="ch-patterns">${NAME_PAT.map(([k, n]) => `<span class="chip" data-v="${k}">${esc(n)}</span>`).join('')}</div>
          <label class="field-label">Emblem</label>
          <div class="chips" id="ch-emblems">${NAME_EMB.map(([k, n]) => `<span class="chip" data-v="${k}">${esc(n)}</span>`).join('')}</div>
          <div class="row2 colors">
            <div><label class="field-label" for="ch-c1">Primary Color</label><input id="ch-c1" type="color" class="colorpick" /></div>
            <div><label class="field-label" for="ch-c2">Secondary Color</label><input id="ch-c2" type="color" class="colorpick" /></div>
          </div>
          <label class="field-label" for="ch-map">Map Bloc Color</label>
          <input id="ch-map" type="color" class="colorpick" />
        </div>
        <div class="charter-side">
          <div class="flag-preview" id="ch-preview"></div>
          <div class="muted small" id="ch-preview-name"></div>
          <label class="field-label">Charter Pillars <span id="ch-count" class="muted"></span></label>
          <div class="chips" id="ch-pillars">${F.PILLARS.map((p) => `<span class="chip" data-v="${esc(p)}">${esc(p)}</span>`).join('')}</div>
          <div class="muted small">Pick 2 or 3. They are passed to the AI each turn as the union's constitutional commitments.</div>
        </div>
      </div>`;
    $('#ch-name').value = c.name; $('#ch-motto').value = c.motto;
    $('#ch-c1').value = c.flag.c1; $('#ch-c2').value = c.flag.c2; $('#ch-map').value = c.color;
    const sync = () => {
      $$('#ch-patterns .chip').forEach((x) => x.classList.toggle('on', x.dataset.v === c.flag.pattern));
      $$('#ch-emblems .chip').forEach((x) => x.classList.toggle('on', x.dataset.v === c.flag.emblem));
      $$('#ch-pillars .chip').forEach((x) => x.classList.toggle('on', c.pillars.includes(x.dataset.v)));
      $('#ch-preview').innerHTML = F.svg(c.flag, 300, 200);
      $('#ch-preview-name').textContent = (c.name || 'Union') + (c.motto ? ' · “' + c.motto + '”' : '');
      $('#ch-count').textContent = `(${c.pillars.length}/3)`;
      $('#charter-save').disabled = !(c.name.trim() && c.pillars.length >= 2 && c.pillars.length <= 3);
    };
    $('#ch-name').oninput = (e) => { c.name = e.target.value; sync(); };
    $('#ch-motto').oninput = (e) => { c.motto = e.target.value; sync(); };
    $('#ch-c1').oninput = (e) => { c.flag.c1 = e.target.value; sync(); };
    $('#ch-c2').oninput = (e) => { c.flag.c2 = e.target.value; sync(); };
    $('#ch-map').oninput = (e) => { c.color = e.target.value; };
    $$('#ch-patterns .chip').forEach((x) => x.onclick = () => { c.flag.pattern = x.dataset.v; sync(); });
    $$('#ch-emblems .chip').forEach((x) => x.onclick = () => { c.flag.emblem = x.dataset.v; sync(); });
    $$('#ch-pillars .chip').forEach((x) => x.onclick = () => {
      const v = x.dataset.v;
      if (c.pillars.includes(v)) c.pillars = c.pillars.filter((p) => p !== v);
      else if (c.pillars.length < 3) c.pillars.push(v);
      else U.toast('A charter has at most 3 pillars. Remove one first.', 'err');
      sync();
    });
    sync();
    UI.waitFor = auto ? 'modal-charter' : null;
    UI.openModal('modal-charter');
  };

  UI.saveCharter = () => {
    const st = G.state, c = UI.charter;
    const u = (st.unions || []).find((x) => x.id === c.id);
    if (!u) { UI.closeModal('modal-charter'); return; }
    const oldName = u.name;
    u.name = c.name.trim().slice(0, 60);
    u.motto = c.motto.trim().slice(0, 90);
    u.flag = { ...c.flag };
    u.color = c.color;
    u.pillars = [...c.pillars];
    const lead = st.nations[u.leaderCountry];
    if (u.stage === 'federation' && lead && lead.customFlag && lead.name === oldName) { lead.name = u.name; lead.formal = u.name; }
    st.pendingCharter = null;
    G.refreshUnions(st);
    G.save();
    UI.closeModal('modal-charter');
    UI.renderAll();
    U.toast(`${u.name}: charter and flag saved.`, 'ok');
  };

  // ---------- turn-start crises & summits ----------
  const EFFECT_LABEL = { stability: 'Stability', gdpPct: 'GDP', military: 'Military', approval: 'Approval', influence: 'Influence' };
  const effectChips = (ef) => Object.keys(EFFECT_LABEL).filter((k) => ef[k]).map((k) => `<span class="delta ${ef[k] > 0 ? 'up' : 'down'}">${ef[k] > 0 ? '+' : '−'}${Math.abs(ef[k])}${k === 'gdpPct' ? '%' : ''} ${EFFECT_LABEL[k]}</span>`).join('');

  UI.crisisCard = () => {
    const c = G.state.crisis;
    if (!c || c.resolved) return '';
    return `<div class="section"><div class="crisis-banner"><div><div class="cb-k">${c.kind === 'summit' ? 'Emergency summit' : 'Global crisis'}</div><div class="cb-t">${esc(c.title)}</div></div><button class="btn gold small" id="btn-open-crisis">Respond</button></div></div>`;
  };

  UI.openCrisis = (auto) => {
    const st = G.state, c = st.crisis;
    if (!c || c.resolved) return;
    $('#crisis-eyebrow').textContent = `${c.kind === 'summit' ? 'Emergency Summit' : 'Global Crisis'} · ${G.clockLabel(st)}`;
    $('#crisis-title').textContent = c.title;
    const nat = c.nations.map((code) => `<span class="bloc-tag crisis-nat" data-goto="${code}">${U.flagHTML(st.nations[code])}${esc(st.nations[code].name)}</span>`).join('');
    $('#crisis-body').innerHTML = `
      <p class="crisis-ctx">${esc(c.context)}</p>
      ${c.stakes ? `<p class="crisis-stakes"><b>At stake:</b> ${esc(c.stakes)}</p>` : ''}
      ${nat ? `<div class="section-title" style="margin-top:14px">Involved nations</div><div class="bloc-tags">${nat}</div>` : ''}
      ${c.nations.length ? `<div style="margin-top:12px"><button class="btn" id="crisis-msg">Message Involved Leaders</button> <span class="muted small">Negotiate first, then decide. Your response is locked in when you choose.</span></div>` : ''}
      <div class="section-title" style="margin-top:18px">Your response</div>
      <div class="crisis-choices">${c.choices.map((ch, i) => `
        <div class="choice"><div class="choice-h">${esc(ch.label)}</div><div class="choice-d">${esc(ch.description)}</div>
          <div class="deltas">${effectChips(ch.effects)}</div>
          <button class="btn primary small" data-choice="${i}">Choose this response</button></div>`).join('')}</div>`;
    $$('#crisis-body [data-choice]').forEach((b) => b.onclick = () => UI.chooseCrisis(+b.dataset.choice));
    $$('#crisis-body [data-goto]').forEach((b) => b.onclick = () => UI.crisisMessage(b.dataset.goto));
    const m = $('#crisis-msg'); if (m) m.onclick = () => UI.crisisMessage(c.nations[0]);
    UI.waitFor = auto ? 'modal-crisis' : null;
    UI.openModal('modal-crisis');
  };

  // close the card (crisis stays pending) and open the diplomatic channel
  UI.crisisMessage = (code) => {
    UI.waitFor = null;
    UI.closeModal('modal-crisis');
    UI.selectNation(code);
    S26.Chat.openWith(code, 'hos');
  };

  UI.chooseCrisis = (i) => {
    const st = G.state, c = st.crisis;
    const ch = c && c.choices[i];
    if (!ch) return;
    const P = st.playerCode, pn = st.nations[P], ef = ch.effects;
    pn.stab = clamp(pn.stab + (ef.stability || 0), 0, 100);
    pn.gdp = Math.max(0.01, pn.gdp * (1 + (ef.gdpPct || 0) / 100));
    pn.mil = clamp(pn.mil + (ef.military || 0), 0, 100);
    st.player.approval = clamp(st.player.approval + (ef.approval || 0), 0, 100);
    st.player.influence = clamp(st.player.influence + (ef.influence || 0), 0, 100);
    st.draftOrders = st.draftOrders || [];
    st.draftOrders.push({ id: U.uid(), cat: ch.category, text: ch.orderText, tag: 'CRISIS RESPONSE: ' + c.title });
    c.resolved = true;
    c.chosen = i;
    G.save();
    UI.closeModal('modal-crisis');
    UI.renderAll();
    U.toast(`Response locked in: ${ch.label}. It was added to this turn's orders.`, 'ok');
  };

  // ---------- intelligence & covert ops ----------
  const OPS = {
    intel: { cost: 10, name: 'Gather Leader Intel', desc: 'Reveals their hidden red lines, secret vulnerabilities and desired concessions in the chat header.' },
    influence: { cost: 15, name: 'Information & Influence Op', desc: 'Shifts public opinion or weakens their alignment with a rival bloc next turn.' },
    covert: { cost: 25, name: 'Covert Sabotage / Support Opposition', desc: 'High-risk action. Real blowback if exposed.' },
  };
  UI.OPS = OPS;

  UI.opsSection = (id, owner) => {
    const st = G.state, inf = Math.round(st.player.influence);
    const iv = st.intel[owner];
    const row = (k, extra = '') => `<button class="op" data-op="${k}" ${inf < OPS[k].cost ? 'disabled title="Not enough Influence"' : ''}><span><b>${esc(k === 'intel' && iv ? 'Refresh Leader Intel' : OPS[k].name)}</b><small>${esc(OPS[k].desc)}${extra}</small></span><em>${OPS[k].cost}</em></button>`;
    const picking = UI.covertPick === owner;
    const covert = picking
      ? `<div class="op-pick"><div class="muted small">Choose the operation (25 Influence). Exposure risks serious blowback.</div><div class="op-pick-btns"><button class="btn small" data-cv="sabotage">Sabotage</button><button class="btn small" data-cv="opposition">Support Opposition</button><button class="btn ghost small" data-cv="cancel">Cancel</button></div></div>`
      : row('covert');
    return `<div class="section"><div class="section-title"><span>Intelligence &amp; Covert Ops</span><span class="mono">Influence ${inf}</span></div>
      <div class="ops">${row('intel', iv ? ` Intel on file (turn ${iv.turn}).` : '')}${row('influence')}${covert}</div>
      ${iv ? `<button class="btn ghost small" id="op-view-intel" style="margin-top:6px">View intel file in chat</button>` : ''}</div>`;
  };

  UI.bindOps = (id, owner) => {
    $$('#tab-dossier [data-op]').forEach((b) => b.onclick = () => {
      const k = b.dataset.op;
      if (k === 'intel') UI.gatherIntel(owner, b);
      else if (k === 'influence') UI.queueOp('influence', owner);
      else { UI.covertPick = owner; UI.renderDossier(); }
    });
    $$('#tab-dossier [data-cv]').forEach((b) => b.onclick = () => {
      UI.covertPick = null;
      if (b.dataset.cv !== 'cancel') UI.queueOp('covert', owner, b.dataset.cv);
      else UI.renderDossier();
    });
    const v = $('#op-view-intel'); if (v) v.onclick = () => S26.Chat.openWith(owner, 'hos');
  };

  UI.queueOp = (kind, owner, variant) => {
    const st = G.state, n = st.nations[owner], cost = OPS[kind].cost;
    if (st.player.influence < cost) { U.toast(`You need ${cost} Influence for this operation.`, 'err'); UI.renderDossier(); return; }
    const mine = new Set(G.blocsOf(st.playerCode).map((b) => b.id));
    const rival = G.blocsOf(owner).filter(G.isTerritorialBloc).find((b) => !mine.has(b.id));
    let text;
    if (kind === 'influence') text = `Run an information and influence operation in ${n.name}: shape domestic public opinion in our favour and erode the government's alignment with ${rival ? rival.name : 'rival powers'} over the coming period.`;
    else if (variant === 'sabotage') text = `Authorize a covert sabotage operation against ${n.name}: disrupt critical infrastructure and military-industrial capacity while keeping our hand hidden.`;
    else text = `Covertly support opposition groups in ${n.name}: fund and advise the government's political opponents to weaken its position, keeping our involvement deniable.`;
    if (UI.addOrder('intel', text, { cost, op: kind, tag: 'INTELLIGENCE OP' })) {
      st.player.influence = Math.max(0, st.player.influence - cost);
      G.save();
      UI.renderAll();
      U.toast(`${OPS[kind].name} queued against ${n.name} (−${cost} Influence).`, 'ok');
    } else UI.renderDossier();
  };

  UI.gatherIntel = async (owner, btn) => {
    const st = G.state, cost = OPS.intel.cost;
    if (UI.intelBusy) return;
    if (st.player.influence < cost) { U.toast(`You need ${cost} Influence to gather intel.`, 'err'); return; }
    if (!AI.isConfigured()) { U.toast('Configure an AI model in Settings first (or choose Offline).', 'err'); return; }
    UI.intelBusy = true;
    if (btn) { btn.disabled = true; btn.querySelector('small').textContent = 'Analysts are compiling the file…'; }
    U.toast(`Analysts are compiling a profile of ${st.nations[owner].name}'s leadership…`, '', 3500);
    try {
      const j = await AI.intel(st, owner);
      st.intel[owner] = { ...j, turn: st.turn };
      st.player.influence = Math.max(0, st.player.influence - cost);
      G.save();
      U.toast(`Intel on ${st.nations[owner].name} is on file (−${cost} Influence). It now appears in the diplomatic chat header.`, 'ok', 6000);
    } catch (e) {
      U.toast('Intel gathering failed: ' + e.message + ' You were not charged.', 'err');
    } finally {
      UI.intelBusy = false;
      UI.renderTopbar();
      UI.renderDossier();
      if (S26.Chat.cur) S26.Chat.render();
    }
  };

  // ---------- wiring ----------
  UI.bindExtras = () => {
    $('#charter-save').onclick = UI.saveCharter;
    $('#charter-cancel').onclick = () => { const st = G.state; if (UI.charter && UI.charter.auto) st.pendingCharter = null; UI.closeModal('modal-charter'); };
    $('#crisis-later').onclick = () => UI.closeModal('modal-crisis');
  };
  UI.bindExtras();
})();
