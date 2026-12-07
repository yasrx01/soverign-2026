/* Game state: campaign creation, derived values, persistence */
(function () {
  const U = S26.U;
  const SAVE_KEY = 's26.save';
  const PREV_KEY = 's26.prev';
  const VERSION = 1;
  const CUSTOM_COLORS = ['#e86f4a', '#2fc6b0', '#c46be0', '#f2d24b', '#5fd068', '#ff6fa5', '#56a8ff', '#ff9b3d', '#9ad04f', '#b48cff'];

  const G = { state: null };

  // ---------- creation ----------
  function defaultsFor(p) {
    const inc = String(p.income || '');
    const tier = Number(inc.charAt(0)) || 4;
    const stab = { 1: 76, 2: 70, 3: 58, 4: 50, 5: 40 }[tier] || 50;
    const growth = { 1: 1.6, 2: 2.4, 3: 3.2, 4: 4.0, 5: 4.4 }[tier] || 3;
    const gdp = Math.max(0.05, p.gdp * 1.25);
    const mil = U.clamp(Math.round(3 + 5 * Math.log10(gdp + 1) + 2.5 * Math.log10(p.pop / 1e6 + 1)), 1, 35);
    return { stab, growth, gdp, mil };
  }

  function camp(code, blocIds) {
    if (blocIds.includes('NATO') || blocIds.includes('EU') || S26.SPHERES['US-aligned'].members.includes(code)) return 'west';
    if (blocIds.includes('CSTO') || ['BLR', 'PRK', 'NIC', 'VEN', 'CUB', 'MLI', 'BFA', 'NER'].includes(code)) return 'russia';
    if (code === 'CHN' || S26.SPHERES['China-aligned'].members.includes(code)) return 'china';
    if (code === 'IRN') return 'axis';
    return 'none';
  }
  const CAMP_CLASH = { 'west-russia': -35, 'west-china': -20, 'west-axis': -40, 'russia-west': -35, 'china-west': -20, 'axis-west': -40 };

  function initialRelation(state, p, x) {
    if (p === x) return 100;
    const pb = blocIds(state, p), xb = blocIds(state, x);
    const shared = pb.filter((b) => xb.includes(b));
    let bonus = 0;
    shared.forEach((b) => { bonus += ['AU', 'OIC', 'ARAB'].includes(b) ? 6 : 13; });
    bonus = Math.min(bonus, 45);
    const preset = S26.RELPAIRS[p + '-' + x];
    let rel;
    if (preset !== undefined) rel = preset + bonus * 0.25;
    else {
      rel = 5 + bonus + (CAMP_CLASH[camp(p, pb) + '-' + camp(x, xb)] || 0);
      const np = state.nations[p], nx = state.nations[x];
      if (np && nx && np.subregion === nx.subregion) rel += 8;
      rel += U.rand(-4, 4);
    }
    return Math.round(U.clamp(rel, -100, 100));
  }

  // real incumbent leader of a nation at the 1 Jan 2026 start
  G.incumbent = (code) => {
    const b = S26.BASE[code];
    if (!b) return { name: '', title: '', raw: '' };
    const royal = /King|Queen|Emperor|Emir|Sultan|Prince|Grand Duke|Pope|Co-Prince|Captains Regent|Head of State|Governor/.test(b.hos);
    const parl = /parliamentary/i.test(b.gov) && !/semi-presidential|presidential/i.test(b.gov);
    const useHog = b.hog && (royal || parl);
    const raw = useHog ? b.hog : b.hos;
    const m = /^(Prime Minister|PM|Chancellor|President of the Council|Head of Government|Minister of State|Premier|President|King|Queen|Emperor|Emir|Sultan|Prince|Pope|Supreme Leader|Col\.|Gen\.)\s+(.*)$/.exec(raw);
    const title = m ? ({ PM: 'Prime Minister' }[m[1]] || m[1]) : '';
    const name = (m ? m[2] : raw).replace(/\s*\(.*\)\s*$/, '');
    return { name, title, raw };
  };

  G.newCampaign = function ({ player, leaderName, title, vision, pace }) {
    const state = {
      version: VERSION,
      id: U.uid(),
      created: new Date().toISOString(),
      meta: { leaderName: leaderName || G.incumbent(player).name || 'The Leader', title: title || 'President', vision: vision || '', pace: pace === 'yearly' ? 'yearly' : 'quarterly' },
      playerCode: player,
      player: { approval: 55, influence: 40 },
      date: { year: 2026, q: 1 },
      turn: 1,
      nations: {},
      blocs: U.deep(S26.BLOCS),
      unions: [],
      chats: {},
      intel: {},
      factions: {},
      worldLedger: [],
      chokepoints: {},
      timeline: [],
      summit: null,
      summits: [],
      retrospective: null,
      lastDomesticTurn: 0,
      crisis: null,
      pendingCharter: null,
      lastCrisisTurn: 0,
      clock: '2026-01-01',
      tensions: U.deep(S26.TENSIONS).map((t) => ({ ...t, status: 'ongoing' })),
      chronicle: [],
      advisor: '',
      gameOver: false,
    };
    for (const f of window.WORLD_GEOJSON.features) {
      const p = f.properties;
      const d = defaultsFor(p);
      const b = S26.BASE[p.id];
      const n = {
        id: p.id, name: p.name, formal: p.formal, iso2: p.iso2, owner: p.owner, playable: p.playable,
        pop: p.pop, continent: p.continent, subregion: p.subregion,
        gdp: b ? b.gdp : +d.gdp.toFixed(2),
        growth: b ? b.growth : d.growth,
        mil: b ? b.mil : d.mil,
        stab: b ? b.stab : d.stab,
        hos: b ? b.hos : (p.owner !== p.id ? 'Administered by ' + p.owner : 'Incumbent head of state'),
        hog: b ? b.hog : '',
        gov: b ? b.gov : (p.owner !== p.id ? 'Dependent territory' : (/monarch/i.test(p.formal) || /Kingdom/.test(p.formal) ? 'Monarchy' : 'Republic')),
        rel: 0,
        events: [],
      };
      if (p.id === 'ATA') { n.hos = 'Antarctic Treaty System'; n.gov = 'International condominium'; n.stab = 90; n.mil = 0; }
      state.nations[p.id] = n;
    }
    // dependency owner names
    Object.values(state.nations).forEach((n) => {
      if (n.owner !== n.id && state.nations[n.owner] && !S26.BASE[n.id]) n.hos = 'Administered by ' + state.nations[n.owner].name;
    });
    for (const code in state.nations) state.nations[code].rel = initialRelation(state, player, code);
    G.initFactions(state, player);
    S26.Choke.init(state);
    const pn = state.nations[player];
    state.player.approval = Math.round(U.clamp(pn.stab * 0.8 + 8, 25, 75));
    state.player.influence = Math.round(U.clamp(8 * Math.log10(pn.gdp + 1) + pn.mil * 0.35, 5, 95));
    const prev = S26.BASE[player] ? S26.BASE[player].hos : '';
    pn.events.push({ turn: 1, date: G.dateLabel(state), text: `${state.meta.title} ${state.meta.leaderName} assumes command${prev && !prev.includes(state.meta.leaderName) ? ' (the incumbent at scenario start was ' + prev + ')' : ''}.` });
    pn.hos = state.meta.title + ' ' + state.meta.leaderName;
    if (pn.hog && /PM|Prime|Chancellor|Premier/.test(state.meta.title)) { pn.hog = pn.hos; pn.hos = S26.BASE[player]?.hos || pn.hos; }
    state.startStats = { gdp: G.effective(player, state).gdp, mil: G.effective(player, state).mil, stab: pn.stab, approval: state.player.approval, influence: state.player.influence };
    G.state = state;
    return state;
  };

  // ---------- domestic factions ----------
  G.initFactions = (state, player) => {
    state.factions = {};
    const codes = [...new Set([player, ...S26.FACTION_NATIONS])].filter((c) => state.nations[c]);
    codes.forEach((c) => {
      const n = state.nations[c];
      const auth = /one-party|authoritarian|military|absolute|theocra|junta/i.test(n.gov || '');
      const trad = /monarch|theocra|islamic|emirate|sultan/i.test(n.gov || '');
      const base = n.stab * 0.5;
      const j = () => U.rand(-6, 6);
      state.factions[c] = {
        sec: Math.round(U.clamp(base + 28 + (auth ? 8 : 0) + (n.mil >= 60 ? 5 : 0) + j(), 15, 88)),
        biz: Math.round(U.clamp(base + 28 + n.growth * 2 + j(), 15, 88)),
        cul: Math.round(U.clamp(base + 30 + (trad ? 6 : 0) + j(), 15, 88)),
        urb: Math.round(U.clamp(base + 26 - (auth ? 10 : 0) + j(), 15, 88)),
      };
    });
  };

  // ---------- world ledger: treaties, promises, favors, grudges ----------
  G.LEDGER_KINDS = ['treaty', 'promise', 'grudge', 'favor'];
  G.addLedger = (state, e) => {
    const L = state.worldLedger = state.worldLedger || [];
    const parties = [...new Set((e.parties || []).filter((c) => state.nations[c]))].slice(0, 8);
    const title = String(e.title || '').slice(0, 100);
    if (!title || !parties.length) return null;
    if (L.some((x) => x.kind === e.kind && x.title.toLowerCase() === title.toLowerCase() && x.status === 'active')) return null;
    const entry = {
      id: 'L' + U.uid().slice(0, 5), kind: G.LEDGER_KINDS.includes(e.kind) ? e.kind : 'treaty', type: String(e.type || '').slice(0, 40),
      parties, title, desc: String(e.desc || '').slice(0, 240), turn: state.turn, date: G.dateLabel(state), status: e.status || 'active',
      severity: U.clamp(Math.round(U.num(e.severity, 3)), 1, 5), ref: e.ref || null,
    };
    L.push(entry);
    if (L.length > 70) {
      const drop = L.findIndex((x) => x.status !== 'active');
      L.splice(drop >= 0 ? drop : 0, 1);
    }
    return entry;
  };
  G.ledgerInvolving = (state, code) => (state.worldLedger || []).filter((x) => x.parties.includes(code));
  // compact text for prompts; focus = nation codes to prioritise
  G.ledgerBlock = (state, focus = [], maxChars = 3600) => {
    const L = (state.worldLedger || []).slice();
    if (!L.length) return '';
    const score = (x) => (x.status === 'active' ? 2 : 0) + (x.parties.some((c) => focus.includes(c)) ? 3 : 0) + (x.kind === 'grudge' ? 1.5 : 0) + x.turn / 1000;
    L.sort((a, b) => score(b) - score(a));
    const names = (cs) => cs.map((c) => state.nations[c]?.name || c).join(', ');
    let out = '';
    for (const x of L) {
      const line = `- [${x.id}] ${x.kind.toUpperCase()}${x.type ? ' / ' + x.type : ''} (${x.status}) ${x.date}, turn ${x.turn}: ${x.title} | ${names(x.parties)}${x.desc ? ' | ' + x.desc : ''}\n`;
      if (out.length + line.length > maxChars) break;
      out += line;
    }
    return out.trimEnd();
  };

  // ---------- unions ----------
  const UNION_COLORS = ['#86b4cc', '#b79fd4', '#8fc4a2', '#d3a981', '#c98f9f', '#a3b58c', '#8fa4d4', '#d4c482'];
  G.STAGES = ['bloc', 'confederation', 'federation'];
  G.STAGE_MIN = { bloc: 0, confederation: 35, federation: 70 };
  G.STAGE_LABEL = { bloc: 'Bloc', confederation: 'Confederation', federation: 'Federation' };
  G.stageForIntegration = (i) => (i >= G.STAGE_MIN.federation ? 'federation' : i >= G.STAGE_MIN.confederation ? 'confederation' : 'bloc');
  G.nextUnionColor = (state = G.state) => {
    const used = new Set((state.unions || []).map((u) => u.color));
    return UNION_COLORS.find((c) => !used.has(c)) || UNION_COLORS[(state.unions || []).length % UNION_COLORS.length];
  };
  G.unionOf = (code, state = G.state) => {
    const us = state.unions || [];
    if (!us.length) return null;
    const o = G.ownerOf(code, state);
    return us.find((u) => u.members.includes(o)) || us.find((u) => u.members.includes(code)) || null;
  };
  G.playerUnion = (state = G.state) => G.unionOf(state.playerCode, state);
  G.refreshUnions = (state = G.state) => {
    state.unions = (state.unions || []).filter((u) => u.members.length >= 2);
    state.unions.forEach((u) => {
      if (!u.members.includes(u.leaderCountry)) u.leaderCountry = u.members[0];
      if (!u.flag) u.flag = S26.Flags.defaultFor(u);
      u.pillars = Array.isArray(u.pillars) ? u.pillars : [];
      u.motto = u.motto || '';
      const owners = [...new Set(u.members.map((m) => G.ownerOf(m, state)))];
      const eff = owners.map((o) => ({ o, e: G.effective(o, state) }));
      const lead = G.ownerOf(u.leaderCountry, state);
      const leadMil = eff.find((x) => x.o === lead)?.e.mil || 0;
      u.combinedGDP = eff.reduce((a, x) => a + x.e.gdp, 0);
      u.combinedPop = eff.reduce((a, x) => a + x.e.pop, 0);
      u.combinedMilitary = U.clamp(leadMil + 0.5 * eff.filter((x) => x.o !== lead).reduce((a, x) => a + x.e.mil, 0), 0, 100);
    });
  };
  G.normalize = (s) => { if (s) { s.unions = Array.isArray(s.unions) ? s.unions : []; s.chats = s.chats && typeof s.chats === 'object' ? s.chats : {}; s.intel = s.intel && typeof s.intel === 'object' ? s.intel : {}; s.worldLedger = Array.isArray(s.worldLedger) ? s.worldLedger : []; if (!s.factions || typeof s.factions !== 'object') { s.factions = {}; G.initFactions(s, s.playerCode); } if (!s.chokepoints || typeof s.chokepoints !== 'object' || !s.chokepoints.hormuz) S26.Choke.init(s); s.timeline = Array.isArray(s.timeline) ? s.timeline : []; s.summits = Array.isArray(s.summits) ? s.summits : []; if (s.summit === undefined) s.summit = null; if (s.retrospective === undefined) s.retrospective = null; if (!s.startStats) { const e0 = G.effective(s.playerCode, s); s.startStats = { gdp: e0.gdp, mil: e0.mil, stab: s.nations[s.playerCode].stab, approval: s.player.approval, influence: s.player.influence }; } if (!s.clock) s.clock = G.clockFromDate(s); if (s.crisis === undefined) s.crisis = null; G.refreshUnions(s); } return s; };

  // ---------- derived ----------
  function blocIds(state, code) { return state.blocs.filter((b) => b.members.includes(code)).map((b) => b.id); }
  G.blocsOf = (code, state = G.state) => state.blocs.filter((b) => b.members.includes(code));
  G.isTerritorialBloc = (b) => {
    if (b.custom) return !/forum|dialogue|summit|partnership|council of|framework/i.test(b.type || '');
    return !S26.NON_TERRITORIAL.includes(b.id);
  };
  G.ownerOf = (code, state = G.state) => {
    let c = code;
    for (let i = 0; i < 6; i++) {
      const n = state.nations[c];
      if (!n || n.owner === c || !state.nations[n.owner]) return c;
      c = n.owner;
    }
    return c;
  };
  G.realm = (code, state = G.state) => Object.keys(state.nations).filter((c) => G.ownerOf(c, state) === code);
  G.effective = (code, state = G.state) => {
    const codes = G.realm(code, state);
    const self = state.nations[code];
    let gdp = 0, pop = 0, stabW = 0, milExtra = 0;
    codes.forEach((c) => {
      const n = state.nations[c];
      gdp += n.gdp; pop += n.pop; stabW += n.stab * Math.max(n.pop, 1);
      if (c !== code) milExtra += n.mil * 0.4;
    });
    return {
      gdp, pop,
      stab: pop ? stabW / codes.reduce((s, c) => s + Math.max(state.nations[c].pop, 1), 0) : self.stab,
      mil: U.clamp(self.mil + milExtra, 0, 100),
      territories: codes.length - 1,
    };
  };
  G.relLabel = (rel) => {
    if (rel >= 60) return { key: 'allied', label: 'Allied', color: '#2fbf71' };
    if (rel >= 20) return { key: 'friendly', label: 'Friendly', color: '#8fd16a' };
    if (rel > -20) return { key: 'neutral', label: 'Neutral', color: '#7a8597' };
    if (rel > -60) return { key: 'rival', label: 'Rival', color: '#e39b3b' };
    return { key: 'hostile', label: 'Hostile', color: '#e0453a' };
  };
  G.dateLabel = (state = G.state, date = state.date) => state.meta.pace === 'yearly' ? String(date.year) : `Q${date.q} ${date.year}`;
  G.longDate = (state = G.state) => {
    const months = ['January', 'April', 'July', 'October'];
    return state.meta.pace === 'yearly' ? `January ${state.date.year}` : `${months[state.date.q - 1]} ${state.date.year}`;
  };
  const pad2 = (n) => String(n).padStart(2, '0');
  G.clockFromDate = (s) => `${s.date.year}-${pad2((s.date.q - 1) * 3 + 1)}-01`;
  G.addMonths = (iso, n) => {
    const [y, m, d] = iso.split('-').map(Number);
    const idx = (m - 1) + n;
    const ny = y + Math.floor(idx / 12), nm = ((idx % 12) + 12) % 12;
    const dim = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
    return `${ny}-${pad2(nm + 1)}-${pad2(Math.min(d, dim))}`;
  };
  G.clockLabel = (state = G.state, iso = state.clock) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  G.advanceDate = (state = G.state) => {
    if (state.meta.pace === 'yearly') state.date.year += 1;
    else { state.date.q += 1; if (state.date.q > 4) { state.date.q = 1; state.date.year += 1; } }
    state.clock = G.addMonths(state.clock || G.clockFromDate(state), state.meta.pace === 'yearly' ? 12 : 3);
    state.turn += 1;
  };
  G.yearsPerTurn = (state = G.state) => state.meta.pace === 'yearly' ? 1 : 0.25;
  G.nextCustomColor = (state = G.state) => {
    const used = new Set(state.blocs.map((b) => b.color));
    return CUSTOM_COLORS.find((c) => !used.has(c)) || '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0');
  };
  // Resolve a code or name the AI gave us to a known nation code
  G.resolveCode = (x, state = G.state) => {
    if (!x) return null;
    const s = String(x).trim();
    const up = s.toUpperCase();
    if (state.nations[up]) return up;
    const low = s.toLowerCase();
    const hit = Object.values(state.nations).find((n) => n.name.toLowerCase() === low || (n.formal || '').toLowerCase() === low || (n.originalName || '').toLowerCase() === low);
    if (hit) return hit.id;
    const iso2 = Object.values(state.nations).find((n) => n.iso2 && n.iso2 === up);
    return iso2 ? iso2.id : null;
  };

  // ---------- persistence ----------
  G.save = () => {
    if (!G.state) return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(G.state)); }
    catch (e) {
      // trim the chronicle if storage is full
      G.state.chronicle.forEach((c, i) => { if (i < G.state.chronicle.length - 12) { c.headlines = c.headlines.slice(0, 3); } });
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(G.state)); } catch (e2) { U.toast('Autosave failed: browser storage is full. Export your campaign.', 'err'); }
    }
  };
  G.snapshotBeforeTurn = () => { try { localStorage.setItem(PREV_KEY, JSON.stringify(G.state)); } catch (e) { /* ignore */ } };
  G.hasUndo = () => !!localStorage.getItem(PREV_KEY);
  G.undo = () => {
    const raw = localStorage.getItem(PREV_KEY);
    if (!raw) return false;
    G.state = G.normalize(JSON.parse(raw));
    localStorage.removeItem(PREV_KEY);
    G.save();
    return true;
  };
  G.hasSave = () => !!localStorage.getItem(SAVE_KEY);
  G.loadSave = () => {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    try { const s = JSON.parse(raw); if (G.validate(s)) { G.state = G.normalize(s); return s; } } catch (e) { /* fallthrough */ }
    return null;
  };
  G.validate = (s) => !!(s && s.version && s.playerCode && s.nations && s.nations[s.playerCode] && Array.isArray(s.blocs) && s.meta);
  G.exportJSON = () => {
    const s = G.state;
    const name = `sovereign2026_${s.nations[s.playerCode].name.replace(/\W+/g, '-')}_${G.dateLabel(s).replace(/\s/g, '')}_T${s.turn}.json`;
    U.download(name, JSON.stringify({ app: 'SOVEREIGN-2026', exported: new Date().toISOString(), state: s }, null, 1));
  };
  G.importJSON = (text) => {
    const obj = JSON.parse(text);
    const s = obj.state || obj;
    if (!G.validate(s)) throw new Error('This file is not a valid SOVEREIGN 2026 campaign.');
    s.id = U.uid(); // a branched timeline
    G.state = G.normalize(s);
    localStorage.removeItem(PREV_KEY);
    G.save();
    return s;
  };

  S26.G = G;
})();
