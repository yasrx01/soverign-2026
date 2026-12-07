/* Strategic chokepoints & corridors: status, passive bonuses, supply shocks, map overlay */
(function () {
  const U = S26.U, G = S26.G, M = S26.Map, UI = S26.UI;
  const { $, esc } = U;
  const C = { layer: null, markers: {}, open: null };

  C.STATUS = {
    open: { label: 'Open', color: '#6fb48e' },
    contested: { label: 'Contested', color: '#d4a94e' },
    blockaded: { label: 'Blockaded', color: '#d9766f' },
  };
  C.list = S26.CHOKEPOINTS;
  C.get = (id) => C.list.find((c) => c.id === id);

  C.init = (state) => {
    state.chokepoints = {};
    C.list.forEach((c) => { state.chokepoints[c.id] = { status: c.start || 'open', since: 0, baseline: true, note: '' }; });
  };

  // how strongly the player is tied to the holders (and patrons) of a chokepoint: 0..1
  C.access = (state, cp) => {
    const P = state.playerCode;
    const w = (code, scale) => {
      if (!state.nations[code]) return 0;
      const owner = G.ownerOf(code, state);
      if (owner === P) return 1 * scale;
      const un = G.unionOf(P, state);
      if (un && (un.members.includes(owner) || un.members.includes(code))) return 1 * scale;
      const rel = state.nations[owner].rel;
      return (rel >= 60 ? 0.6 : rel >= 20 ? 0.25 : 0) * scale;
    };
    const parts = [];
    let sum = 0;
    cp.holders.forEach((h) => { const v = w(h, 1); sum += v; if (v) parts.push({ code: h, v, role: 'holder' }); });
    (cp.patrons || []).forEach((h) => { const v = w(h, 0.5); sum += v; if (v) parts.push({ code: h, v, role: 'patron' }); });
    return { score: U.clamp((sum / cp.holders.length) * 1.2, 0, 1), parts };
  };

  C.perTurn = (state, cp, f) => {
    const st = state.chokepoints[cp.id];
    const a = C.access(state, cp);
    const mult = st.status === 'open' ? 1 : st.status === 'contested' ? 0.4 : 0;
    const inf = a.score * (0.4 + cp.share / 40) * mult * (f === 1 ? 1 : 3);
    const gdp = a.score * (cp.share / 100) * 0.8 * mult * (f === 1 ? 1 : 4);
    const shock = st.status === 'blockaded' ? cp.share * 0.05 * (f === 1 ? 1 : 3) : st.status === 'contested' ? cp.share * 0.012 * (f === 1 ? 1 : 3) : 0;
    return { score: a.score, inf, gdp, shock };
  };

  // intake AI updates, then apply passive bonuses and global shocks for this turn
  C.applyTurn = (state, ctx) => {
    const P = state.playerCode, years = G.yearsPerTurn(state), f = years === 1 ? 3 : 1;
    const changes = [];
    (ctx.updates || []).forEach((u) => {
      const cp = u && C.get(String(u.id || '').toLowerCase());
      if (!cp) return;
      const status = String(u.status || '').toLowerCase();
      if (!C.STATUS[status]) return;
      const st = state.chokepoints[cp.id];
      if (st.status !== status) {
        changes.push(`${cp.name}: ${C.STATUS[st.status].label} → ${C.STATUS[status].label}`);
        st.status = status; st.since = state.turn; st.baseline = false;
      }
      if (u.note) st.note = String(u.note).slice(0, 200);
      st.touched = state.turn;
    });
    // events fade if nobody keeps them alive
    C.list.forEach((cp) => {
      const st = state.chokepoints[cp.id];
      if (st.baseline || st.touched === state.turn) return;
      if (st.status === 'blockaded' && state.turn - st.since >= 3) { st.status = 'contested'; st.since = state.turn; changes.push(`${cp.name}: Blockaded → Contested`); }
      else if (st.status === 'contested' && state.turn - st.since >= 4) { st.status = 'open'; st.since = state.turn; changes.push(`${cp.name}: Contested → Open`); }
    });
    let inf = 0, gdp = 0, shock = 0;
    C.list.forEach((cp) => { const e = C.perTurn(state, cp, f); inf += e.inf; gdp += e.gdp; shock += e.shock; });
    shock = Math.min(shock, 7);
    if (inf) state.player.influence = U.clamp(state.player.influence + inf, 0, 100);
    if (gdp) state.nations[P].gdp *= 1 + gdp / 100;
    if (shock) for (const c in state.nations) state.nations[c].gdp = Math.max(0.01, state.nations[c].gdp * (1 - shock / 100));
    if (Math.abs(inf) >= 0.3) ctx.deltas.push({ code: P, label: `+${inf.toFixed(1)} Influence (chokepoints)`, dir: 'up' });
    if (Math.abs(gdp) >= 0.05) ctx.deltas.push({ code: P, label: `+${gdp.toFixed(2)}% GDP (chokepoints)`, dir: 'up' });
    if (shock >= 0.1) ctx.deltas.push({ code: P, label: `−${shock.toFixed(1)}% GDP (supply shock)`, dir: 'down' });
    return { inf, gdp, shock, changes };
  };

  // offline simulator: read orders that mention a chokepoint
  const ALIASES = { hormuz: ['hormuz'], babel: ['bab-el-mandeb', 'bab el-mandeb', 'bab el mandeb', 'red sea'], suez: ['suez'], bosporus: ['bosporus', 'bosphorus', 'turkish straits'], gibraltar: ['gibraltar'], malacca: ['malacca'], panama: ['panama'] };
  C.offlineUpdates = (state, orders) => {
    const out = [];
    orders.forEach((o) => {
      const t = o.text.toLowerCase();
      C.list.forEach((cp) => {
        const hit = ALIASES[cp.id].some((a) => t.includes(a)) || (/blockade|sanction/.test(t) && cp.holders.some((h) => state.nations[h] && t.includes(state.nations[h].name.toLowerCase()) && state.nations[h].name.length > 4 && cp.id !== 'gibraltar' && h !== state.playerCode));
        if (!hit) return;
        if (/blockade|close|mine|seal|shut/.test(t)) out.push({ id: cp.id, status: 'blockaded', note: 'Closed by a naval blockade.' });
        else if (/sanction|embargo|escort|patrol|naval|warship|deploy|toll/.test(t)) out.push({ id: cp.id, status: 'contested', note: 'Disputed after a show of force.' });
      });
    });
    return out;
  };

  C.worstFor = (state, code) => {
    let worst = null;
    C.list.forEach((cp) => {
      if (!cp.holders.includes(code)) return;
      const s = state.chokepoints[cp.id].status;
      if (!worst || ['open', 'contested', 'blockaded'].indexOf(s) > ['open', 'contested', 'blockaded'].indexOf(worst)) worst = s;
    });
    return worst;
  };

  // ---------- map layer ----------
  C.cardHTML = (id) => {
    const st = G.state, cp = C.get(id), s = st.chokepoints[id], a = C.access(st, cp);
    const e = C.perTurn(st, cp, G.yearsPerTurn(st) === 1 ? 3 : 1);
    const holders = cp.holders.concat(cp.patrons || []).filter((c) => st.nations[c]).map((c) => {
      const owner = G.ownerOf(c);
      const rel = owner === st.playerCode ? 'You' : G.relLabel(st.nations[owner].rel).label;
      return `<span class="bloc-tag">${esc(st.nations[c].name)} <small class="muted">${esc(rel)}${(cp.patrons || []).includes(c) ? ' · patron' : ''}</small></span>`;
    }).join('');
    const bonus = e.score > 0
      ? `Your access ${Math.round(a.score * 100)}%: ${s.status === 'blockaded' ? 'no bonus while closed' : `≈ +${e.inf.toFixed(1)} Influence and +${e.gdp.toFixed(2)}% GDP per turn`}.`
      : 'You have no meaningful influence here, so no passive bonus.';
    return `<div class="cp-head"><span class="cp-dot-lg" style="background:${C.STATUS[s.status].color}"></span><div><b>${esc(cp.name)}</b><small>${esc(cp.between)}</small></div><button class="btn icon close" id="cp-close" aria-label="Close">&times;</button></div>
      <div class="cp-row"><span class="cp-status" style="color:${C.STATUS[s.status].color}">${C.STATUS[s.status].label}</span><span class="muted small">≈ ${cp.share}% of world trade · ${esc(cp.note)}</span></div>
      ${s.note ? `<div class="cp-note">${esc(s.note)}</div>` : ''}
      <div class="section-title" style="margin:10px 0 5px">Controls / influences</div><div class="bloc-tags">${holders}</div>
      <div class="cp-bonus">${esc(bonus)}</div>
      <div class="cp-actions">
        <button class="btn small" data-cpa="access">Negotiate secure transit</button>
        <button class="btn small" data-cpa="escort">Naval escorts</button>
        <button class="btn small danger" data-cpa="blockade">Blockade</button>
      </div>`;
  };

  C.openCard = (id) => {
    const el = $('#cp-card');
    if (!el || !M.map) return;
    C.open = id;
    el.innerHTML = C.cardHTML(id);
    el.classList.add('on');
    $('#cp-close').onclick = C.closeCard;
    const cp = C.get(id);
    el.querySelectorAll('[data-cpa]').forEach((b) => b.onclick = () => {
      const k = b.dataset.cpa, holders = cp.holders.filter((c) => G.state.nations[c]).map((c) => G.state.nations[c].name).join(', ');
      const text = k === 'access' ? `Negotiate guaranteed secure transit and preferential access through the ${cp.name} with ${holders}, offering investment and security cooperation in return.`
        : k === 'escort' ? `Deploy naval escorts and patrols to protect shipping through the ${cp.name} and deter anyone from disrupting it.`
          : `Impose a naval blockade of the ${cp.name} to cut off shipping and force a political concession.`;
      if (UI.addOrder(k === 'access' ? 'diplomacy' : 'military', text)) U.toast(`Order queued: ${k === 'access' ? 'secure transit' : k === 'escort' ? 'naval escorts' : 'blockade'} at the ${cp.name}.`, 'ok');
    });
  };
  C.closeCard = () => { C.open = null; const el = $('#cp-card'); if (el) el.classList.remove('on'); };

  C.refreshMarkers = () => {
    if (!C.layer || !G.state || !G.state.chokepoints) return;
    C.list.forEach((cp) => {
      const m = C.markers[cp.id];
      const s = G.state.chokepoints[cp.id];
      const el = m && m.getElement();
      if (!el) return;
      const dot = el.querySelector('.cp-dot');
      dot.className = 'cp-dot ' + s.status;
      dot.querySelector('b').textContent = cp.short;
    });
    if (C.open) $('#cp-card').innerHTML = C.cardHTML(C.open), $('#cp-close').onclick = C.closeCard;
  };

  C.initMap = () => {
    if (!M.map || C.layer) return;
    C.layer = L.layerGroup();
    C.list.forEach((cp) => {
      const icon = L.divIcon({ className: '', html: `<div class="cp-dot open"><i></i><b>${esc(cp.short)}</b></div>`, iconSize: [0, 0] });
      const m = L.marker([cp.lat, cp.lng], { icon, keyboard: false, zIndexOffset: 900 });
      m.on('click', (e) => { L.DomEvent.stopPropagation(e); C.openCard(cp.id); });
      C.markers[cp.id] = m;
      C.layer.addLayer(m);
    });
    M.map.on('click', C.closeCard);
    C.onOverlay(M.overlay);
  };

  C.onOverlay = (o) => {
    if (!C.layer) return;
    if (o === 'chokepoints') { C.layer.addTo(M.map); setTimeout(C.refreshMarkers, 30); }
    else { M.map.removeLayer(C.layer); C.closeCard(); }
  };

  // World-tab summary
  UI.chokeSection = () => {
    const st = G.state;
    return `<div class="section"><div class="section-title"><span>Chokepoints</span><button class="btn ghost small" id="btn-cp-map">Show on map</button></div>${C.list.map((cp) => {
      const s = st.chokepoints[cp.id], a = C.access(st, cp);
      return `<div class="cp-line"><i style="background:${C.STATUS[s.status].color}"></i><span>${esc(cp.name)}</span><small>${C.STATUS[s.status].label} · access ${Math.round(a.score * 100)}%</small></div>`;
    }).join('')}</div>`;
  };

  document.addEventListener('click', (e) => { if (e.target && e.target.id === 'btn-cp-map') { const b = document.querySelector('#overlay-switch [data-o="chokepoints"]'); if (b) b.click(); } });

  S26.Choke = C;
})();
