/* Turn engine: runs a turn through the AI, validates and applies consequences */
(function () {
  const U = S26.U, G = S26.G, AI = S26.AI;
  const E = {};
  let abortCtrl = null;

  E.cancel = () => { if (abortCtrl) abortCtrl.abort(); };

  E.runTurn = async function (orders, log) {
    const state = G.state;
    const s = AI.settings;
    abortCtrl = new AbortController();
    let result, engineLabel = AI.label(s);
    if (s.provider === 'offline') {
      log('Running offline rule-based simulator…');
      result = E.offline(state, orders);
    } else {
      const user = AI.buildUser(state, orders);
      log(`Prompt built: ${(user.length / 1000).toFixed(1)}k chars, ${orders.length} order(s).`);
      log(`Contacting ${engineLabel}…`);
      let text;
      try {
        text = await AI.call(AI.SYSTEM, user, { signal: abortCtrl.signal });
        log(`Response received (${(text.length / 1000).toFixed(1)}k chars). Parsing…`);
        result = AI.parseJSON(text);
      } catch (e) {
        if (/Cancelled/.test(e.message)) throw e;
        log('First attempt failed: ' + e.message);
        if (text) {
          // one repair attempt: ask the model to fix its own JSON
          log('Asking model to repair its JSON output…');
          try {
            const fixed = await AI.call('You convert text into a single valid JSON object. Output JSON only.', 'Fix this into valid JSON matching the same structure. Output only the JSON object:\n\n' + text.slice(0, 30000), { signal: abortCtrl.signal });
            result = AI.parseJSON(fixed);
          } catch (e2) { log('Repair failed: ' + e2.message); }
        }
        if (!result) {
          if (s.fallback) { log('Falling back to offline simulator.'); result = E.offline(state, orders); engineLabel = 'Offline fallback'; }
          else throw e;
        }
      }
    }
    log('Applying consequences to the world…');
    G.snapshotBeforeTurn();
    const report = E.apply(state, result, orders, engineLabel);
    G.save();
    abortCtrl = null;
    return report;
  };

  // ---------- apply ----------
  const arr = (x) => (Array.isArray(x) ? x : []);
  const txt = (x, max = 4000) => (x == null ? '' : String(x)).slice(0, max);

  E.apply = function (state, r, orders, engineLabel) {
    r = r && typeof r === 'object' ? r : {};
    const P = state.playerCode;
    const years = G.yearsPerTurn(state);
    const k = years === 1 ? 1.8 : 1; // larger caps for yearly turns
    const periodLabel = G.dateLabel(state);
    const turn = state.turn;
    const deltas = [];
    const before = { ...G.effective(P), approval: state.player.approval, influence: state.player.influence };
    const note = (code, text) => {
      const n = state.nations[code];
      if (!n || !text) return;
      n.events.unshift({ turn, date: periodLabel, text: txt(text, 300) });
      n.events = n.events.slice(0, 10);
    };

    // 1. baseline growth
    for (const c in state.nations) {
      const n = state.nations[c];
      n.gdp = Math.max(0.01, n.gdp * (1 + (n.growth / 100) * years));
    }

    // 2. nation updates (incl. player)
    const applyNation = (code, u, isPlayerBlock) => {
      const n = state.nations[code];
      if (!n) return;
      const ds = U.clamp(U.num(u.stability), -25 * k, 25 * k);
      const dg = U.clamp(U.num(u.gdpPct), -15 * k, 15 * k);
      const dm = U.clamp(U.num(u.military), -10 * k, 10 * k);
      const dr = U.clamp(U.num(u.relation), -40, 40);
      if (ds) { n.stab = U.clamp(n.stab + ds, 0, 100); deltas.push({ code, label: `${U.signed(ds)} Stability`, dir: ds > 0 ? 'up' : 'down' }); }
      if (dg) { n.gdp = Math.max(0.01, n.gdp * (1 + dg / 100)); deltas.push({ code, label: `${U.signed(dg, 1)}% GDP`, dir: dg > 0 ? 'up' : 'down' }); }
      if (dm) { n.mil = U.clamp(n.mil + dm, 0, 100); deltas.push({ code, label: `${U.signed(dm)} Military`, dir: dm > 0 ? 'up' : 'down' }); }
      if (dr && code !== P) { n.rel = U.clamp(n.rel + dr, -100, 100); deltas.push({ code, label: `${U.signed(dr)} Relations`, dir: dr > 0 ? 'up' : 'down' }); }
      if (u.growth != null && Number.isFinite(+u.growth)) n.growth = U.clamp(+u.growth, -15, 15);
      if (u.headOfState && typeof u.headOfState === 'string' && code !== P) { n.hos = txt(u.headOfState, 90); deltas.push({ code, label: 'Leadership change', dir: 'event' }); }
      if (u.headOfGovernment && typeof u.headOfGovernment === 'string' && code !== P) n.hog = txt(u.headOfGovernment, 90);
      if (u.government && typeof u.government === 'string') n.gov = txt(u.government, 90);
      if (u.event) note(code, u.event);
      if (isPlayerBlock) {
        const da = U.clamp(U.num(u.approval), -15 * k, 15 * k);
        const di = U.clamp(U.num(u.influence), -12 * k, 12 * k);
        if (da) { state.player.approval = U.clamp(state.player.approval + da, 0, 100); deltas.push({ code, label: `${U.signed(da)} Approval`, dir: da > 0 ? 'up' : 'down' }); }
        if (di) { state.player.influence = U.clamp(state.player.influence + di, 0, 100); deltas.push({ code, label: `${U.signed(di)} Influence`, dir: di > 0 ? 'up' : 'down' }); }
      }
    };
    if (r.player && typeof r.player === 'object') applyNation(P, r.player, true);
    arr(r.nationUpdates).forEach((u) => {
      const code = G.resolveCode(u?.code || u?.nation);
      if (!code) return;
      applyNation(code, u, code === P && !r.player);
    });

    // 3. bloc updates
    const blocEvents = [];
    arr(r.blocUpdates).forEach((b) => {
      if (!b) return;
      const action = String(b.action || '').toLowerCase();
      const members = arr(b.members).map((c) => G.resolveCode(c)).filter(Boolean);
      const id = String(b.id || b.name || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
      let bloc = state.blocs.find((x) => x.id === id || (b.name && x.name.toLowerCase() === String(b.name).toLowerCase()));
      if (action === 'create' && !bloc && members.length >= 2 && id) {
        bloc = { id, name: txt(b.name || id, 80), short: txt(b.short || (String(b.name || id).length <= 14 ? b.name || id : id), 20), type: txt(b.type || 'alliance', 60),
          color: G.nextCustomColor(state), members: [...new Set(members)], custom: true, founded: periodLabel, desc: txt(b.description, 300) };
        state.blocs.unshift(bloc);
        blocEvents.push(`${bloc.name} founded`);
        deltas.push({ code: members[0], label: `Alliance Formed: ${bloc.short}`, dir: 'event' });
        members.forEach((c) => note(c, `Founding member of ${bloc.name}.`));
      } else if ((action === 'join' || action === 'create') && bloc) {
        members.forEach((c) => { if (!bloc.members.includes(c)) { bloc.members.push(c); note(c, `Joined ${bloc.name}.`); deltas.push({ code: c, label: `Joined ${bloc.short}`, dir: 'event' }); } });
        blocEvents.push(`${members.map((c) => state.nations[c].name).join(', ')} joined ${bloc.name}`);
      } else if (action === 'leave' && bloc) {
        bloc.members = bloc.members.filter((c) => !members.includes(c));
        members.forEach((c) => { note(c, `Left ${bloc.name}.`); deltas.push({ code: c, label: `Left ${bloc.short}`, dir: 'event' }); });
        blocEvents.push(`${members.map((c) => state.nations[c].name).join(', ')} left ${bloc.name}`);
        if (bloc.members.length < 2) state.blocs = state.blocs.filter((x) => x !== bloc);
      } else if (action === 'dissolve' && bloc) {
        state.blocs = state.blocs.filter((x) => x !== bloc);
        blocEvents.push(`${bloc.name} dissolved`);
        deltas.push({ code: bloc.members[0], label: `${bloc.short} Dissolved`, dir: 'event' });
      }
    });

    // 4. territorial changes
    const terrEvents = [];
    arr(r.territorialChanges).forEach((t) => {
      if (!t) return;
      const type = String(t.type || '').toLowerCase();
      const codes = [...new Set(arr(t.codes).map((c) => G.resolveCode(c)).filter((c) => c && c !== 'ATA'))];
      if (!codes.length) return;
      if (type === 'annex' || type === 'cede') {
        const to = G.resolveCode(t.to);
        if (!to) return;
        codes.filter((c) => c !== to && G.ownerOf(to) !== c).forEach((c) => {
          state.nations[c].owner = to;
          note(c, txt(t.description, 200) || `Came under the administration of ${state.nations[to].name}.`);
          deltas.push({ code: c, label: `Territory → ${state.nations[to].name}`, dir: 'event' });
        });
        note(to, txt(t.description, 200) || `Gained control of ${codes.map((c) => state.nations[c].name).join(', ')}.`);
        terrEvents.push(txt(t.description, 300) || `${codes.map((c) => state.nations[c].name).join(', ')} transferred to ${state.nations[to].name}`);
      } else if (type === 'independence') {
        codes.forEach((c) => {
          state.nations[c].owner = c;
          state.nations[c].playable = true;
          note(c, txt(t.description, 200) || 'Declared independence.');
          deltas.push({ code: c, label: 'Independence', dir: 'event' });
        });
        terrEvents.push(txt(t.description, 300) || `${codes.map((c) => state.nations[c].name).join(', ')} became independent`);
      } else if (type === 'merge' && codes.length >= 2) {
        const core = codes.includes(P) ? P : (G.resolveCode(t.to) && codes.includes(G.resolveCode(t.to)) ? G.resolveCode(t.to) : codes[0]);
        const cn = state.nations[core];
        const newName = txt(t.newName || t.name || cn.name + ' Union', 60);
        codes.filter((c) => c !== core).forEach((c) => {
          state.nations[c].owner = core;
          note(c, `Merged into the ${newName}.`);
        });
        cn.originalName = cn.originalName || cn.name;
        cn.name = newName;
        cn.formal = newName;
        cn.customFlag = true;
        // a federation bloc records the union and colours it on the map
        const fid = 'FED' + U.uid().slice(0, 4).toUpperCase();
        state.blocs.unshift({ id: fid, name: newName, short: newName.length <= 18 ? newName : fid, type: 'federation', color: core === P ? '#e8b84a' : G.nextCustomColor(state),
          members: codes, custom: true, founded: periodLabel, desc: txt(t.description, 300) || 'Unified state' });
        note(core, txt(t.description, 200) || `Proclaimed the ${newName}, uniting ${codes.map((c) => state.nations[c].originalName || state.nations[c].name).join(', ')}.`);
        deltas.push({ code: core, label: `Union Formed: ${newName}`, dir: 'event' });
        terrEvents.push(txt(t.description, 300) || `${newName} proclaimed`);
      }
    });

    // 5. tensions
    const tens = arr(r.tensions).filter((t) => t && t.title).map((t) => ({
      title: txt(t.title, 80), parties: arr(t.parties).map((c) => G.resolveCode(c)).filter(Boolean),
      severity: U.clamp(Math.round(U.num(t.severity, 50)), 0, 100), status: txt(t.status || 'ongoing', 20), desc: txt(t.desc || t.description, 240),
    })).filter((t) => t.status !== 'resolved');
    if (tens.length) state.tensions = tens.slice(0, 14);

    // 6. chronicle
    const outcomes = arr(r.orderOutcomes).map((o, i) => ({
      order: txt(o?.order || orders[i]?.text, 300), category: txt(o?.category || orders[i]?.cat || '', 20),
      outcome: ['success', 'partial', 'failed', 'backfired'].includes(String(o?.outcome).toLowerCase()) ? String(o.outcome).toLowerCase() : 'partial',
      explanation: txt(o?.explanation, 600),
    }));
    const headlines = arr(r.headlines).filter((h) => h && h.title).slice(0, 12).map((h) => ({
      type: ['breaking', 'cable', 'economy', 'military', 'domestic', 'world'].includes(String(h.type).toLowerCase()) ? String(h.type).toLowerCase() : 'world',
      title: txt(h.title, 200), body: txt(h.body, 600), nations: arr(h.nations).map((c) => G.resolveCode(c)).filter(Boolean),
    }));
    const after = { ...G.effective(P), approval: state.player.approval, influence: state.player.influence };
    const entry = {
      turn, dateLabel: periodLabel, engine: engineLabel,
      summary: txt(r.turnSummary || r.summary || 'The period passed without a detailed report.', 6000),
      orders: orders.map((o) => ({ cat: o.cat, text: o.text })),
      outcomes, headlines, deltas: deltas.slice(0, 60), blocEvents, terrEvents,
      playerDelta: { gdp: after.gdp - before.gdp, stab: after.stab - before.stab, mil: after.mil - before.mil, approval: after.approval - before.approval, influence: after.influence - before.influence },
    };
    state.chronicle.push(entry);
    if (state.chronicle.length > 80) state.chronicle = state.chronicle.slice(-80);
    state.advisor = txt(r.advisorBriefing || r.advisor, 1500);

    if (G.ownerOf(P) !== P && !state.gameOver) {
      state.gameOver = true;
      entry.terrEvents.push(`${state.nations[P].name} has lost its sovereignty.`);
    }
    G.advanceDate(state);
    return entry;
  };

  // ---------- offline rule-based simulator ----------
  E.offline = function (state, orders) {
    const P = state.playerCode;
    const pn = state.nations[P];
    const inf = state.player.influence;
    const out = { orderOutcomes: [], headlines: [], nationUpdates: [], blocUpdates: [], territorialChanges: [], player: { stability: 0, gdpPct: 0, military: 0, approval: 0, influence: 0 } };
    const upd = {};
    const nu = (c) => (upd[c] = upd[c] || { code: c, stability: 0, gdpPct: 0, military: 0, relation: 0 });
    const named = (text) => Object.values(state.nations).filter((n) => n.id !== P && n.playable && n.name.length > 3 && text.toLowerCase().includes(n.name.toLowerCase())).map((n) => n.id);
    const nearby = (() => {
      const pb = window.WORLD_GEOJSON.features.find((f) => f.properties.id === P).properties.bbox;
      return window.WORLD_GEOJSON.features.filter((f) => { const b = f.properties.bbox; return f.properties.playable && f.properties.id !== P && b[0] <= pb[2] + 3 && b[2] >= pb[0] - 3 && b[1] <= pb[3] + 3 && b[3] >= pb[1] - 3; }).map((f) => f.properties.id);
    })();

    orders.forEach((o) => {
      const t = o.text.toLowerCase();
      const targets = named(o.text);
      const tgt = targets[0];
      let chance = 0.42 + inf / 220 + (tgt ? state.nations[tgt].rel / 400 : 0);
      if (tgt && state.nations[tgt].gdp > pn.gdp * 3) chance -= 0.15;
      const roll = Math.random();
      const outcome = roll < chance * 0.7 ? 'success' : roll < chance + 0.12 ? 'partial' : roll > 0.93 ? 'backfired' : 'failed';
      const m = { success: 1, partial: 0.5, failed: -0.2, backfired: -1 }[outcome];
      let why = '';
      if (o.cat === 'diplomacy') {
        targets.forEach((c) => { nu(c).relation += Math.round(U.rand(6, 16) * m); });
        out.player.influence += Math.round(3 * m);
        if (/union|unif|merge|federat|confedera/.test(t) && tgt && outcome === 'success' && state.nations[tgt].rel > 70 && Math.random() < 0.35) {
          out.blocUpdates.push({ action: 'create', id: (pn.name.slice(0, 3) + state.nations[tgt].name.slice(0, 3)).toUpperCase(), name: `${pn.name}–${state.nations[tgt].name} Union`, type: 'confederation', members: [P, tgt], description: 'A new confederal union with joint institutions.' });
          why = 'Long-standing goodwill allowed leaders to sign a confederal treaty.';
        } else why = outcome === 'success' ? 'Counterparts welcomed the initiative and signed a framework.' : outcome === 'partial' ? 'Talks opened but key issues remain unresolved.' : 'Counterparts were unconvinced; domestic critics called it naive.';
      } else if (o.cat === 'economy') {
        if (/sanction|embargo|tariff/.test(t)) {
          targets.forEach((c) => { nu(c).relation -= Math.round(U.rand(12, 25)); nu(c).gdpPct -= +U.rand(0.5, 2.5).toFixed(1); });
          out.player.gdpPct -= 0.2; why = 'Measures took effect; the target threatened retaliation.';
        } else {
          out.player.gdpPct += +(U.rand(0.2, 1.1) * m).toFixed(1);
          targets.forEach((c) => { nu(c).relation += Math.round(6 * m); nu(c).gdpPct += +(0.3 * m).toFixed(1); });
          why = m > 0 ? 'Investors responded positively and early projects broke ground.' : 'Funding disputes and red tape stalled implementation.';
        }
      } else if (o.cat === 'military') {
        out.player.military += Math.round(U.rand(1, 3) * Math.max(m, 0.3));
        out.player.gdpPct -= 0.2;
        nearby.slice(0, 5).forEach((c) => { nu(c).relation -= Math.round(U.rand(2, 7)); });
        targets.forEach((c) => { nu(c).relation += /exercise|joint/.test(t) ? 6 : -10; });
        why = 'Defense ministries moved ahead; neighbours watched closely.';
      } else if (o.cat === 'intel') {
        if (outcome === 'backfired') { targets.forEach((c) => { nu(c).relation -= 30; }); out.player.influence -= 6; why = 'Operatives were exposed, triggering a diplomatic scandal.'; }
        else { targets.forEach((c) => { nu(c).stability -= Math.round(U.rand(2, 6) * Math.max(m, 0)); }); why = m > 0 ? 'Assets in place report valuable intelligence.' : 'The network failed to gain traction.'; }
      } else {
        out.player.stability += Math.round(U.rand(1, 5) * m);
        out.player.approval += Math.round(U.rand(2, 6) * m);
        out.player.gdpPct -= 0.1;
        why = m > 0 ? 'The reform passed and polls ticked upward.' : 'Opposition factions blocked parts of the legislation.';
      }
      out.orderOutcomes.push({ order: o.text.slice(0, 140), category: o.cat, outcome, explanation: why });
      out.headlines.push({ type: o.cat === 'military' ? 'military' : o.cat === 'economy' ? 'economy' : o.cat === 'domestic' ? 'domestic' : 'world', title: `${pn.name}: ${o.text.slice(0, 70)}${o.text.length > 70 ? '…' : ''}`, body: why, nations: [P, ...targets] });
    });

    // world events
    const pool = [
      (c) => ({ s: -6, g: -0.5, h: `Mass protests erupt in ${state.nations[c].name}`, b: 'Demonstrators demand economic relief and political change.' }),
      (c) => ({ s: 3, g: 0.8, h: `${state.nations[c].name} posts surprise growth`, b: 'Exports and investment beat forecasts.' }),
      (c) => ({ s: -4, g: -1.2, h: `Currency crisis hits ${state.nations[c].name}`, b: 'The central bank intervenes as the currency slides.' }),
      (c) => ({ s: -8, g: -0.8, h: `Border clashes reported involving ${state.nations[c].name}`, b: 'Casualties reported; regional powers urge restraint.' }),
      (c) => ({ s: 4, g: 0.3, h: `${state.nations[c].name} holds peaceful elections`, b: 'Observers describe the vote as broadly credible.' }),
    ];
    const hot = [...new Set(state.tensions.flatMap((t) => t.parties))];
    const candidates = Object.values(state.nations).filter((n) => n.playable && n.id !== P).map((n) => n.id);
    const used = new Set();
    for (let i = 0; i < 4; i++) {
      const c = Math.random() < 0.6 && hot.length ? U.pick(hot) : U.pick(candidates);
      if (c === P || !state.nations[c] || used.has(c)) continue;
      used.add(c);
      const ev = U.pick(pool)(c);
      nu(c).stability += ev.s; nu(c).gdpPct += ev.g; nu(c).event = ev.h;
      out.headlines.push({ type: i === 0 ? 'breaking' : 'world', title: ev.h, body: ev.b, nations: [c] });
    }
    const emb = U.pick(nearby.length ? nearby : candidates);
    out.headlines.push({ type: 'cable', title: `Cable: ${state.nations[emb]?.name || 'Region'} assessment`, body: `FROM: EMBASSY ${String(state.nations[emb]?.name || '').toUpperCase()} — Host government reassessing posture toward ${pn.name}. Recommend sustained engagement.`, nations: [emb] });
    out.headlines.push({ type: 'cable', title: 'Cable: Strategic outlook', body: `FROM: NATIONAL INTELLIGENCE COUNCIL — Great-power competition intensifying. ${state.tensions[0]?.title || 'Global hotspots'} remains the principal risk to stability.`, nations: [] });
    out.nationUpdates = Object.values(upd);
    out.tensions = state.tensions.map((t) => ({ ...t, severity: U.clamp(t.severity + Math.round(U.rand(-6, 6)), 5, 100) }));
    out.turnSummary = orders.length
      ? `${G.longDate(state)}: ${state.meta.title} ${state.meta.leaderName}'s government pursued ${orders.length} major initiative${orders.length > 1 ? 's' : ''}, with ${out.orderOutcomes.filter((o) => o.outcome === 'success').length} judged clear successes.\nAbroad, ${out.headlines.filter((h) => h.type === 'breaking' || h.type === 'world').slice(-2).map((h) => `“${h.title}”`).join(' and ')} dominated the news cycle.`
      : `${G.longDate(state)}: ${pn.name} held course while the world moved on. ${out.headlines[0]?.title || ''}.`;
    const low = pn.stab < 45 ? 'Domestic stability is fragile, so prioritize reforms before foreign adventures.' : state.player.approval < 40 ? 'Approval is sliding; a popular domestic win would help.' : 'Our position is solid; this is the moment to expand regional influence.';
    out.advisorBriefing = `(Offline simulator) ${low} Configure an AI model in Settings for richer, more realistic consequences.`;
    return out;
  };

  S26.Engine = E;
})();
