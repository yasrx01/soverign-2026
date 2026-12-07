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
        AI.lastModelUsed = null;
        text = await AI.call(AI.SYSTEM, user, { signal: abortCtrl.signal, onNote: log });
        if (AI.lastModelUsed) { engineLabel = 'Gemini · ' + AI.lastModelUsed; U.toast(`${s.gemini.model} was unavailable, so this turn was answered by ${AI.lastModelUsed}.`, '', 7000); }
        log(`Response received (${(text.length / 1000).toFixed(1)}k chars). Parsing…`);
        result = AI.parseJSON(text);
      } catch (e) {
        if (/Cancelled/.test(e.message)) throw e;
        const kind = text ? 'JSON parsing error' : 'API error';
        log(`${kind}: ${e.message}`);
        U.toast(`${engineLabel} ${kind}: ${e.message}`, 'err');
        if (text) {
          // one repair attempt: ask the model to fix its own JSON
          log('Asking the model to repair its JSON output…');
          try {
            const fixed = await AI.call('You convert text into a single valid JSON object. Output JSON only.', 'Fix this into valid JSON matching the same structure. Output only the JSON object:\n\n' + text.slice(0, 30000), { signal: abortCtrl.signal, onNote: log });
            result = AI.parseJSON(fixed);
            log('JSON repaired.');
          } catch (e2) { log('Repair failed: ' + e2.message); U.toast('JSON repair failed: ' + e2.message, 'err'); }
        }
        if (!result) {
          if (s.fallback) {
            log('Falling back to offline simulator (enabled in Settings).');
            U.toast(`${engineLabel} failed, so this turn used the offline simulator. Turn off the fallback in Settings to see errors instead.`, 'err');
            result = E.offline(state, orders); engineLabel = 'Offline fallback';
          } else throw e;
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
    const clockFrom = state.clock;
    const oldCrisis = state.crisis;
    state.crisis = null;
    const turn = state.turn;
    const deltas = [];
    const before = { ...G.effective(P), approval: state.player.approval, influence: state.player.influence };
    const note = (code, text) => {
      const n = state.nations[code];
      if (!n || !text) return;
      n.events.unshift({ turn, date: periodLabel, text: txt(text, 300) });
      n.events = n.events.slice(0, 10);
    };

    // 0. an unanswered domestic crisis festers
    if (oldCrisis && oldCrisis.kind === 'domestic' && !oldCrisis.resolved && state.factions[P]) {
      const pf = state.factions[P];
      state.nations[P].stab = U.clamp(state.nations[P].stab - 6, 0, 100);
      state.player.approval = U.clamp(state.player.approval - 4, 0, 100);
      S26.FACTIONS.forEach((f) => { if (pf[f.id] < 30) pf[f.id] = U.clamp(pf[f.id] - 5, 0, 100); });
      note(P, 'Unrest festered after the government failed to answer the domestic crisis.');
    }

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

    // 2b. personal diplomacy: trust built in 1-on-1 talks shifts that nation's attitude
    Object.values(state.chats || {}).forEach((c) => {
      const n = state.nations[c.code];
      if (!n || !c.msgs.some((m) => m.turn === turn)) return;
      const dt = c.trust - (c.applied ?? c.trust);
      if (dt) {
        const dr = U.clamp(Math.round(dt * 1.5), -15, 15);
        n.rel = U.clamp(n.rel + dr, -100, 100);
        deltas.push({ code: c.code, label: `${U.signed(dr)} Relations (talks)`, dir: dr > 0 ? 'up' : 'down' });
      }
      c.applied = c.trust;
    });

    // 2c. domestic factions
    const FKEY = { sec: 'sec', security: 'sec', military: 'sec', biz: 'biz', business: 'biz', cul: 'cul', cultural: 'cul', traditional: 'cul', urb: 'urb', urban: 'urb', reformist: 'urb' };
    const pf0 = { ...(state.factions[P] || {}) };
    const fSeen = new Set();
    arr(r.factions).forEach((u) => {
      const code = G.resolveCode(u?.code || u?.nation);
      if (!code || !state.factions[code]) return;
      fSeen.add(code);
      const f = state.factions[code];
      for (const key in u) {
        const id = FKEY[key.toLowerCase()];
        if (id) f[id] = U.clamp(Math.round(f[id] + U.clamp(U.num(u[key]), -15 * k, 15 * k)), 0, 100);
      }
      if (u.note) note(code, 'Domestic politics: ' + txt(u.note, 220));
    });
    if (!fSeen.has(P) && state.factions[P]) {
      const rp = r.player && typeof r.player === 'object' ? r.player : {};
      const dg = U.num(rp.gdpPct), dm = U.num(rp.military), ds = U.num(rp.stability);
      const all = orders.map((o) => o.text.toLowerCase()).join(' ');
      const cat = (c) => orders.filter((o) => o.cat === c).length;
      const adj = {
        sec: dm * 1.6 + cat('military') * 2.5,
        biz: dg * 3 + cat('economy') * 1.5 - (/sanction|tariff|embargo/.test(all) ? 4 : 0),
        cul: ds * 0.8 - (/federat|union|merge|sovereignt|refugee|migra/.test(all) ? 2.5 : 0),
        urb: ds * 0.8 + dg * 1.5 + cat('domestic') * 2.5 - cat('military'),
      };
      const drift = (state.player.approval - 50) * 0.06;
      for (const id in adj) state.factions[P][id] = U.clamp(Math.round(state.factions[P][id] + U.clamp(adj[id] + drift + U.rand(-1, 1), -12 * k, 12 * k)), 0, 100);
    }
    const factionDelta = {};
    S26.FACTIONS.forEach((f) => { if (state.factions[P]) factionDelta[f.id] = state.factions[P][f.id] - (pf0[f.id] ?? state.factions[P][f.id]); });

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

    // 3b. union updates (bloc -> confederation -> federation)
    const unionEvents = [];
    state.unions = state.unions || [];
    const resolveAll = (a) => [...new Set(arr(a).map((c) => G.resolveCode(c)).filter((c) => c && c !== 'ATA'))];
    const freeFor = (c, u) => { const e = G.unionOf(c, state); return !e || e === u; };
    const stageIdx = (st) => G.STAGES.indexOf(st);
    arr(r.unionUpdates).forEach((x) => {
      if (!x || typeof x !== 'object') return;
      const action = String(x.action || 'update').toLowerCase();
      const id = String(x.id || x.name || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
      let u = state.unions.find((y) => y.id === id || (x.name && y.name.toLowerCase() === String(x.name).toLowerCase()));
      const asked = G.STAGES.includes(String(x.stage).toLowerCase()) ? String(x.stage).toLowerCase() : null;
      if (action === 'create' && !u) {
        const members = resolveAll(x.members).filter((c) => freeFor(c, null));
        if (members.length < 2 || !id) return;
        let stage = asked && asked !== 'federation' ? asked : 'bloc';
        let integ = U.clamp(U.num(x.integration, G.STAGE_MIN[stage] + 10), 0, 69);
        integ = Math.max(integ, G.STAGE_MIN[stage]);
        stage = G.stageForIntegration(integ);
        const lead = G.resolveCode(x.leader || x.leaderCountry);
        u = { id, name: txt(x.name || id, 60), short: txt(x.short || (String(x.name || id).length <= 16 ? x.name || id : id), 20), stage, integration: Math.round(integ),
          color: G.nextUnionColor(state), leaderCountry: lead && members.includes(lead) ? lead : (members.includes(P) ? P : members[0]),
          members, founded: periodLabel, desc: txt(x.description, 300), combinedGDP: 0, combinedMilitary: 0 };
        state.unions.push(u);
        if (members.some((c) => G.ownerOf(c, state) === P)) state.pendingCharter = u.id;
        unionEvents.push(`${u.name} founded as a ${G.STAGE_LABEL[stage].toLowerCase()}`);
        deltas.push({ code: u.leaderCountry, label: `Union Formed: ${u.short}`, dir: 'event' });
        members.forEach((c) => note(c, `Founding member of the ${u.name}.`));
        return;
      }
      if (!u) return;
      if (action === 'dissolve') {
        state.unions = state.unions.filter((y) => y !== u);
        unionEvents.push(`${u.name} dissolved`);
        deltas.push({ code: u.leaderCountry, label: `Union Dissolved: ${u.short}`, dir: 'event' });
        u.members.forEach((c) => note(c, `The ${u.name} was dissolved.`));
        return;
      }
      if (x.name && id === u.id && String(x.name).toLowerCase() !== u.name.toLowerCase()) u.name = txt(x.name, 60);
      const added = resolveAll(x.addMembers || (action === 'join' ? x.members : [])).filter((c) => !u.members.includes(c) && freeFor(c, u));
      added.forEach((c) => { u.members.push(c); note(c, `Joined the ${u.name}.`); deltas.push({ code: c, label: `Union Joined: ${u.short}`, dir: 'event' }); });
      if (added.length) unionEvents.push(`${added.map((c) => state.nations[c].name).join(', ')} joined the ${u.name}`);
      const removed = resolveAll(x.removeMembers || (action === 'leave' ? x.members : [])).filter((c) => u.members.includes(c));
      removed.forEach((c) => { u.members = u.members.filter((m) => m !== c); note(c, `Left the ${u.name}.`); deltas.push({ code: c, label: `Union Left: ${u.short}`, dir: 'event' }); });
      if (removed.length) unionEvents.push(`${removed.map((c) => state.nations[c].name).join(', ')} left the ${u.name}`);
      const lead = G.resolveCode(x.leader || x.leaderCountry);
      if (lead && lead !== u.leaderCountry && u.members.includes(lead)) { u.leaderCountry = lead; unionEvents.push(`${state.nations[lead].name} took over leadership of the ${u.name}`); }
      let delta = 0;
      if (Number.isFinite(+x.integrationDelta) && x.integrationDelta !== null && x.integrationDelta !== '') delta = +x.integrationDelta;
      else if (Number.isFinite(+x.integration) && x.integration !== null && x.integration !== '') delta = +x.integration - u.integration;
      delta = U.clamp(delta, -25 * k, 25 * k);
      const oldInt = u.integration;
      u.integration = Math.round(U.clamp(u.integration + delta, 0, 100));
      if (Math.abs(u.integration - oldInt) >= 4) unionEvents.push(`${u.name}: integration ${oldInt}% → ${u.integration}%`);
      const cur = stageIdx(u.stage);
      if (asked && stageIdx(asked) > cur) {
        const up = G.STAGES[cur + 1];
        if (u.integration >= G.STAGE_MIN[up]) {
          u.stage = up;
          if (G.unionOf(P, state) === u) state.pendingCharter = u.id;
          unionEvents.push(`${u.name} advanced to a ${G.STAGE_LABEL[up].toLowerCase()}`);
          deltas.push({ code: u.leaderCountry, label: `Union Stage: ${u.short} → ${G.STAGE_LABEL[up]}`, dir: 'event' });
          u.members.forEach((c) => note(c, `The ${u.name} became a ${G.STAGE_LABEL[up].toLowerCase()}.`));
        }
      } else if (asked && stageIdx(asked) < cur) {
        u.stage = asked;
        unionEvents.push(`${u.name} was downgraded to a ${G.STAGE_LABEL[asked].toLowerCase()}`);
        deltas.push({ code: u.leaderCountry, label: `Union Stage: ${u.short} → ${G.STAGE_LABEL[asked]}`, dir: 'event' });
      }
      while (stageIdx(u.stage) > 0 && u.integration < G.STAGE_MIN[u.stage] - 10) {
        u.stage = G.STAGES[stageIdx(u.stage) - 1];
        unionEvents.push(`${u.name} slipped back to a ${G.STAGE_LABEL[u.stage].toLowerCase()}`);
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
        // a federation-stage union records the merger and colours it on the map
        let eu = state.unions.find((x) => codes.some((c) => x.members.includes(c)));
        if (eu) {
          codes.forEach((c) => { if (!eu.members.includes(c) && freeFor(c, eu)) eu.members.push(c); });
          eu.name = newName; eu.stage = 'federation'; eu.integration = Math.max(eu.integration, 85);
          if (eu.members.includes(core)) eu.leaderCountry = core;
        } else {
          state.unions.push({ id: 'FED' + U.uid().slice(0, 4).toUpperCase(), name: newName, short: newName.length <= 18 ? newName : 'FED', stage: 'federation', integration: 90,
            color: G.nextUnionColor(state), leaderCountry: core, members: codes.filter((c) => freeFor(c, null)), founded: periodLabel,
            desc: txt(t.description, 300) || 'Unified state', combinedGDP: 0, combinedMilitary: 0 });
        }
        { const mu = state.unions.find((x) => x.members.includes(core)); if (mu && G.unionOf(P, state) === mu) state.pendingCharter = mu.id; }
        note(core, txt(t.description, 200) || `Proclaimed the ${newName}, uniting ${codes.map((c) => state.nations[c].originalName || state.nations[c].name).join(', ')}.`);
        deltas.push({ code: core, label: `Union Formed: ${newName}`, dir: 'event' });
        terrEvents.push(txt(t.description, 300) || `${newName} proclaimed`);
      }
    });

    G.refreshUnions(state);

    // 4b. world ledger and autonomous world moves
    const ledgerEvents = [];
    E.syncUnionLedger(state, ledgerEvents);
    const LSTATUS = { break: 'broken', broken: 'broken', end: 'ended', ended: 'ended', expire: 'ended', fulfill: 'fulfilled', fulfilled: 'fulfilled' };
    arr(r.ledgerUpdates).forEach((x) => {
      if (!x || typeof x !== 'object') return;
      const action = String(x.action || 'add').toLowerCase();
      if (action === 'add') {
        const e = G.addLedger(state, { kind: String(x.kind || 'treaty').toLowerCase(), type: x.type, parties: resolveAll(x.parties), title: x.title, desc: x.desc, severity: x.severity });
        if (e) {
          ledgerEvents.push(`${e.kind === 'grudge' ? 'Grudge recorded' : e.kind === 'treaty' ? 'Treaty' : e.kind === 'promise' ? 'Promise' : 'Favor'}: ${e.title}`);
          e.parties.forEach((c) => { if (c !== P) note(c, `${e.kind === 'grudge' ? 'Grievance' : 'Agreement'}: ${e.title}`); });
        }
      } else {
        const e = (state.worldLedger || []).find((y) => y.id === x.id);
        if (!e) return;
        const st2 = LSTATUS[action];
        if (st2 && e.status !== st2) { e.status = st2; ledgerEvents.push(`${e.title}: ${st2}`); }
        if (x.desc) e.desc = txt(x.desc, 240);
      }
    });
    const worldMoves = arr(r.worldMoves || r.autonomousMoves).filter((m) => m && m.title).slice(0, 4).map((m) => ({
      actors: resolveAll(m.actors).slice(0, 3), targets: resolveAll(m.targets).slice(0, 3),
      type: txt(m.type, 40), title: txt(m.title, 120), description: txt(m.description, 320),
    })).filter((m) => m.actors.length && !(m.actors.length === 1 && m.actors[0] === P));
    worldMoves.forEach((m) => m.actors.forEach((c) => { if (c !== P) note(c, m.title); }));

    const chokeFx = S26.Choke.applyTurn(state, { deltas, updates: arr(r.chokepointUpdates) });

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
    const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
    const orderKeys = orders.map((o) => norm(o.text).slice(0, 36)).filter((k) => k.length >= 12);
    const seenOutcome = new Set();
    for (let i = outcomes.length - 1; i >= 0; i--) {
      const key = norm(outcomes[i].order).slice(0, 60);
      if (seenOutcome.has(key)) outcomes.splice(i, 1); else seenOutcome.add(key);
    }
    const seenHead = new Set();
    const headlines = arr(r.headlines).filter((h) => {
      if (!h || !h.title) return false;
      const t = norm(h.title);
      if (seenHead.has(t)) return false;
      seenHead.add(t);
      const full = norm(h.title + ' ' + h.body);
      return !orderKeys.some((k) => full.includes(k));
    }).slice(0, 12).map((h) => ({
      type: ['breaking', 'cable', 'economy', 'military', 'domestic', 'world'].includes(String(h.type).toLowerCase()) ? String(h.type).toLowerCase() : 'world',
      title: txt(h.title, 200), body: txt(h.body, 600), nations: arr(h.nations).map((c) => G.resolveCode(c)).filter(Boolean),
    }));
    const after = { ...G.effective(P), approval: state.player.approval, influence: state.player.influence };
    const entry = {
      turn, dateLabel: periodLabel, engine: engineLabel,
      summary: txt(r.turnSummary || r.summary || 'The period passed without a detailed report.', 6000),
      orders: orders.map((o) => ({ cat: o.cat, text: o.text })),
      outcomes, headlines, deltas: deltas.slice(0, 60), blocEvents, terrEvents, unionEvents, ledgerEvents, worldMoves, playerFactions: factionDelta, chokeEvents: chokeFx.changes, snapshot: { gdp: after.gdp, mil: after.mil, stab: state.nations[P].stab, approval: after.approval, influence: after.influence }, chokeFx: { inf: chokeFx.inf, gdp: chokeFx.gdp, shock: chokeFx.shock },
      playerDelta: { gdp: after.gdp - before.gdp, stab: after.stab - before.stab, mil: after.mil - before.mil, approval: after.approval - before.approval, influence: after.influence - before.influence },
    };
    state.chronicle.push(entry);
    E.logTimeline(state, entry, clockFrom);
    if (state.chronicle.length > 80) state.chronicle = state.chronicle.slice(-80);
    state.advisor = txt(r.advisorBriefing || r.advisor, 1500);

    if (G.ownerOf(P) !== P && !state.gameOver) {
      state.gameOver = true;
      entry.terrEvents.push(`${state.nations[P].name} has lost its sovereignty.`);
    }
    G.advanceDate(state);
    entry.clockFrom = clockFrom;
    entry.clockTo = state.clock;
    const pfNow = state.factions[P];
    const lowF = pfNow ? S26.FACTIONS.filter((f) => pfNow[f.id] < 20).map((f) => f.id) : [];
    if (lowF.length >= 2 && !state.gameOver && state.turn - (state.lastDomesticTurn || 0) >= 2) {
      state.crisis = E.domesticCrisis(state, lowF);
      E.logEvent(state, 'domestic', state.crisis.title);
      state.lastDomesticTurn = state.turn;
      state.lastCrisisTurn = state.turn;
    }
    if (!state.crisis && !state.gameOver && state.turn - (state.lastCrisisTurn || 0) >= 2) {
      const cr = E.sanitizeCrisis(state, r.crisis || r.nextCrisis);
      if (cr) { state.crisis = cr; state.lastCrisisTurn = state.turn; E.logEvent(state, 'crisis', cr.title); }
    }
    return entry;
  };

  // ---------- offline rule-based simulator ----------
  E.offline = function (state, orders) {
    const P = state.playerCode;
    const pn = state.nations[P];
    const inf = state.player.influence;
    const out = { orderOutcomes: [], headlines: [], nationUpdates: [], blocUpdates: [], unionUpdates: [], ledgerUpdates: [], worldMoves: [], territorialChanges: [], player: { stability: 0, gdpPct: 0, military: 0, approval: 0, influence: 0 } };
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
      let outcome = roll < chance * 0.7 ? 'success' : roll < chance + 0.12 ? 'partial' : roll > 0.93 ? 'backfired' : 'failed';
      if (o.op === 'covert' && outcome !== 'backfired' && Math.random() < (outcome === 'success' ? 0.2 : 0.4)) outcome = 'backfired';
      const m = { success: 1, partial: 0.5, failed: -0.2, backfired: -1 }[outcome];
      let why = '';
      if (o.cat === 'diplomacy') {
        targets.forEach((c) => { nu(c).relation += Math.round(U.rand(6, 16) * m); });
        out.player.influence += Math.round(3 * m);
        const pu = G.playerUnion(state);
        const ok = outcome === 'success';
        if (pu && /summit|integrat|harmoni|deepen/.test(t)) {
          out.unionUpdates.push({ action: 'update', id: pu.id, integrationDelta: Math.round(U.rand(3, 9) * m) });
          why = ok ? 'The integration summit produced joint working groups and a shared timetable.' : 'Member governments disagreed on pace and sovereignty red lines.';
        } else if (pu && /federat|constitution/.test(t)) {
          const ready = ok && pu.stage === 'confederation' && pu.integration >= G.STAGE_MIN.federation;
          out.unionUpdates.push({ action: 'update', id: pu.id, stage: ready ? 'federation' : undefined, integrationDelta: ready ? 6 : (ok ? 4 : -3) });
          why = ready ? 'Ratification succeeded; the member states merged their institutions into one federation.' : 'A constitutional convention opened, but several members want more time.';
        } else if (pu && tgt && /invite|join|accession|welcome|bloc|union/.test(t)) {
          if (ok && state.nations[tgt].rel > 40) out.unionUpdates.push({ action: 'update', id: pu.id, addMembers: [tgt], integrationDelta: -2 });
          why = ok && state.nations[tgt].rel > 40 ? 'The invitation was accepted after a short accession process.' : 'The invitation was received politely but not accepted.';
        } else if (!pu && /union|unif|merge|federat|confedera|bloc/.test(t) && tgt && ok && state.nations[tgt].rel > 60 && Math.random() < 0.5) {
          out.unionUpdates.push({ action: 'create', id: (pn.name.slice(0, 3) + state.nations[tgt].name.slice(0, 3)).toUpperCase(), name: `${pn.name}–${state.nations[tgt].name} Union`, stage: 'bloc', members: [P, tgt], integration: 15, leader: P, description: 'A new trade and defense bloc with joint institutions.' });
          why = 'Long-standing goodwill allowed leaders to sign a founding treaty.';
        } else why = ok ? 'Counterparts welcomed the initiative and signed a framework.' : outcome === 'partial' ? 'Talks opened but key issues remain unresolved.' : 'Counterparts were unconvinced; domestic critics called it naive.';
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
        if (o.op === 'influence' && outcome !== 'backfired') targets.forEach((c) => { nu(c).relation += Math.round(7 * Math.max(m, 0.3)); });
        if (outcome === 'backfired') { targets.forEach((c) => { nu(c).relation -= 30; }); out.player.influence -= 6; why = 'Operatives were exposed, triggering a diplomatic scandal.'; }
        else { targets.forEach((c) => { nu(c).stability -= Math.round(U.rand(2, 6) * Math.max(m, 0)); }); why = m > 0 ? 'Assets in place report valuable intelligence.' : 'The network failed to gain traction.'; }
      } else {
        out.player.stability += Math.round(U.rand(1, 5) * m);
        out.player.approval += Math.round(U.rand(2, 6) * m);
        out.player.gdpPct -= 0.1;
        why = m > 0 ? 'The reform passed and polls ticked upward.' : 'Opposition factions blocked parts of the legislation.';
      }
      out.orderOutcomes.push({ order: o.text.slice(0, 140), category: o.cat, outcome, explanation: why });
      if (tgt) {
        const tn = state.nations[tgt].name;
        if (outcome === 'success' && /defen[cs]e (pact|union)|mutual defen[cs]e|alliance|defen[cs]e treaty/.test(t)) out.ledgerUpdates.push({ action: 'add', kind: 'treaty', type: 'Defense Pact', parties: [P, tgt], title: `Defense pact with ${tn}`, desc: o.text.slice(0, 160) });
        else if (outcome === 'success' && /trade (agreement|corridor|deal)|free trade|customs union/.test(t)) out.ledgerUpdates.push({ action: 'add', kind: 'treaty', type: 'Trade Corridor', parties: [P, tgt], title: `Trade agreement with ${tn}`, desc: o.text.slice(0, 160) });
        else if (outcome === 'success' && /non-aggression|peace (treaty|accord)/.test(t)) out.ledgerUpdates.push({ action: 'add', kind: 'treaty', type: 'Non-Aggression', parties: [P, tgt], title: `Non-aggression pact with ${tn}`, desc: o.text.slice(0, 160) });
        if (o.cat === 'intel' && outcome === 'backfired') out.ledgerUpdates.push({ action: 'add', kind: 'grudge', type: 'Betrayal', parties: [P, tgt], severity: 4, title: `Exposed covert operation in ${tn}`, desc: 'Caught interfering in domestic affairs.' });
        if (/sanction|embargo/.test(t)) out.ledgerUpdates.push({ action: 'add', kind: 'grudge', type: 'Sanctions', parties: [P, tgt], severity: 3, title: `Sanctions imposed on ${tn}`, desc: o.text.slice(0, 120) });
      }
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
    // autonomous world moves: powers act on their own initiative
    const majors = ['USA', 'CHN', 'RUS', 'IND', 'TUR', 'IRN', 'SAU', 'FRA', 'DEU', 'GBR', 'JPN', 'BRA', 'ISR'].filter((c) => c !== P && state.nations[c]);
    const pu = G.playerUnion();
    const swing = Object.values(state.nations).filter((n) => n.playable && n.id !== P && n.stab < 48 && n.gdp > 20).map((n) => n.id);
    const picked = [];
    while (picked.length < 2 && majors.length) picked.push(majors.splice(Math.floor(Math.random() * majors.length), 1)[0]);
    const usedT = new Set();
    picked.forEach((a, i) => {
      const an = state.nations[a].name;
      let roll = Math.random();
      const typeOf = (x) => (x < 0.3 && swing.length ? 'c' : x < 0.6 ? 't' : (pu || state.player.influence > 55) ? 'a' : 'd');
      for (let tries = 0; tries < 8 && usedT.has(typeOf(roll)); tries++) roll = Math.random();
      usedT.add(typeOf(roll));
      if (roll < 0.3 && swing.length) {
        const c = U.pick(swing);
        nu(c).stability -= 5;
        out.worldMoves.push({ actors: [a], targets: [c], type: 'coup backing', title: `${an} quietly backs rivals of the government in ${state.nations[c].name}`, description: `Intelligence services are cultivating officers and opposition leaders in ${state.nations[c].name}.` });
      } else if (roll < 0.6) {
        const b = U.pick(majors.length ? majors : picked.filter((x) => x !== a) || [a]);
        if (b && b !== a) { nu(a).gdpPct += 0.3; nu(b).gdpPct += 0.3; out.worldMoves.push({ actors: [a, b], targets: [], type: 'rival trade deal', title: `${an} and ${state.nations[b].name} sign a trade and investment deal`, description: 'The agreement deepens economic ties and creates a competing commercial pole.' }); }
      } else if (pu || state.player.influence > 55) {
        nu(a).relation -= 3;
        out.worldMoves.push({ actors: [a], targets: [P], type: 'counter-alliance', title: pu ? `${an} rallies partners to contain the ${pu.name}` : `${an} courts regional partners to balance ${pn.name}`, description: 'Diplomats are assembling a counterweight through summits and security assurances.' });
      } else {
        const tg = state.tensions.length ? U.pick(state.tensions).parties.find((c) => c !== a && state.nations[c]) : null;
        out.worldMoves.push({ actors: [a], targets: tg ? [tg] : [], type: 'border drills', title: `${an} stages large-scale drills ${tg ? 'near ' + state.nations[tg].name : 'along its frontiers'}`, description: 'Forces are exercising rapid deployment and signalling resolve.' });
        if (tg) nu(tg).stability -= 2;
      }
    });
    out.chokepointUpdates = S26.Choke.offlineUpdates(state, orders);
    if (!out.chokepointUpdates.length && Math.random() < 0.06) {
      const cps = S26.CHOKEPOINTS.filter((c) => state.chokepoints[c.id].status === 'open');
      if (cps.length) { const c = U.pick(cps); out.chokepointUpdates.push({ id: c.id, status: 'contested', note: 'Shipping incidents and naval posturing raise tensions.' }); }
    }
    out.nationUpdates = Object.values(upd);
    out.tensions = state.tensions.map((t) => ({ ...t, severity: U.clamp(t.severity + Math.round(U.rand(-6, 6)), 5, 100) }));
    out.crisis = Math.random() < 0.45 ? E.offlineCrisis(state, nearby) : null;
    out.turnSummary = orders.length
      ? `${G.longDate(state)}: ${state.meta.title} ${state.meta.leaderName}'s government pursued ${orders.length} major initiative${orders.length > 1 ? 's' : ''}, with ${out.orderOutcomes.filter((o) => o.outcome === 'success').length} judged clear successes.\nAbroad, ${out.headlines.filter((h) => h.type === 'breaking' || h.type === 'world').slice(-2).map((h) => `“${h.title}”`).join(' and ')} dominated the news cycle.`
      : `${G.longDate(state)}: ${pn.name} held course while the world moved on. ${out.headlines[0]?.title || ''}.`;
    const low = pn.stab < 45 ? 'Domestic stability is fragile, so prioritize reforms before foreign adventures.' : state.player.approval < 40 ? 'Approval is sliding; a popular domestic win would help.' : 'Our position is solid; this is the moment to expand regional influence.';
    out.advisorBriefing = `(Offline simulator) ${low} Configure an AI model in Settings for richer, more realistic consequences.`;
    return out;
  };

  // ---------- campaign timeline (feeds the History archive) ----------
  E.logEvent = function (state, kind, text, date) {
    const T = state.timeline = state.timeline || [];
    const d = date || state.clock || G.clockFromDate(state);
    if (!text) return;
    T.push({ turn: state.turn, date: d, year: +String(d).slice(0, 4), kind, text: String(text).slice(0, 200) });
    if (T.length > 500) T.splice(0, T.length - 500);
  };
  E.logTimeline = function (state, entry, clockFrom) {
    const add = (kind, text) => E.logEvent(state, kind, text, clockFrom);
    entry.headlines.filter((h) => h.type === 'breaking' || h.type === 'military').slice(0, 2)
      .forEach((h) => add(h.type === 'military' || /war|clash|strike|offensive|invasion|ceasefire|attack|coup/i.test(h.title) ? 'conflict' : 'event', h.title));
    entry.terrEvents.forEach((t) => add('territory', t));
    entry.blocEvents.forEach((t) => add('treaty', t));
    (entry.unionEvents || []).forEach((t) => add('union', t));
    (entry.ledgerEvents || []).forEach((t) => add('treaty', t));
    (entry.chokeEvents || []).forEach((t) => add('chokepoint', t));
    (entry.deltas || []).filter((d) => d.label === 'Leadership change').forEach((d) => { const n = state.nations[d.code]; if (n) add('regime', `${n.name}: new leadership (${n.hos})`); });
    (entry.worldMoves || []).slice(0, 1).forEach((m) => add('move', m.title));
    entry.outcomes.filter((o) => o.outcome === 'success' || o.outcome === 'backfired').slice(0, 2)
      .forEach((o) => add('player', `${o.outcome === 'backfired' ? 'Backfired: ' : 'Succeeded: '}${o.order.slice(0, 110)}`));
  };

  // ---------- ledger sync for unions ----------
  E.syncUnionLedger = function (state, events) {
    const L = state.worldLedger = state.worldLedger || [];
    state.unions.forEach((u) => {
      const ref = 'union:' + u.id;
      const desc = `${G.STAGE_LABEL[u.stage]}, integration ${Math.round(u.integration)}%${(u.pillars || []).length ? '. Pillars: ' + u.pillars.join(', ') : ''}`.slice(0, 240);
      const e = L.find((x) => x.ref === ref);
      if (!e) {
        const n = G.addLedger(state, { kind: 'treaty', type: 'Union Charter', parties: u.members, title: u.name, desc, ref });
        if (n) events.push(`Union charter signed: ${u.name}`);
      } else { e.desc = desc; e.title = u.name; e.parties = [...new Set(u.members)].slice(0, 8); e.status = 'active'; }
    });
    L.forEach((e) => {
      if (e.ref && e.ref.startsWith('union:') && e.status === 'active' && !state.unions.some((u) => 'union:' + u.id === e.ref)) { e.status = 'ended'; events.push(`${e.title}: dissolved`); }
    });
  };

  // ---------- domestic crisis ----------
  E.domesticCrisis = function (state, low) {
    const P = state.playerCode, pn = state.nations[P];
    const F = Object.fromEntries(S26.FACTIONS.map((f) => [f.id, f]));
    const lowNames = low.map((id) => F[id].name).join(' and ');
    const raise = (n) => Object.fromEntries(low.map((id) => [id, n]));
    let kind, title, context;
    if (low.includes('sec')) {
      title = 'Coup attempt: the generals move against the government';
      context = `The ${F.sec.name} have lost faith in the leadership. Units loyal to dissident officers are mobilising around the capital of ${pn.name}, and the ${lowNames} are no longer defending the government.`;
    } else if (low.includes('urb')) {
      title = 'Mass protests grip the cities';
      context = `Anger over living standards and corruption has put huge crowds on the streets of ${pn.name}. With the ${lowNames} turning against the government, the police are stretched and the opposition smells blood.`;
    } else {
      title = 'Parliamentary revolt';
      context = `The ${lowNames} have withdrawn support, and a bloc of legislators is threatening to vote down the government's agenda and force early elections in ${pn.name}.`;
    }
    kind = 'domestic';
    return {
      id: U.uid(), kind, title, context, stakes: 'Two or more core factions are below 20% approval. How you answer decides whether your government survives intact.',
      nations: [], turn: state.turn, resolved: false,
      choices: [
        { label: 'Make concessions', description: 'Meet the key demands of the angry factions and share power.', category: 'domestic', effects: { stability: 4, approval: 2, influence: -3, gdpPct: -0.3, factions: raise(14) }, orderText: `Make major concessions to the ${lowNames}, reshuffle the cabinet and adopt their central demands to restore confidence in the government.` },
        { label: 'Crack down', description: 'Use police, courts and the security forces to restore order by force.', category: 'domestic', effects: { stability: -5, approval: -6, influence: -4, factions: { ...Object.fromEntries(low.map((id) => [id, -6])), sec: low.includes('sec') ? -6 : 8 } }, orderText: `Crack down firmly: deploy security forces, arrest ringleaders and use emergency powers to restore order despite the ${lowNames}.` },
        { label: 'Reshuffle and negotiate', description: 'Offer limited reforms and talks to buy time.', category: 'domestic', effects: { stability: 1, approval: -1, influence: -1, factions: raise(7) }, orderText: `Reshuffle the government, open talks with representatives of the ${lowNames} and offer limited reforms on a fixed timetable.` },
      ],
    };
  };

  // ---------- turn-start crises & summits ----------
  const CRISIS_CATS = ['diplomacy', 'economy', 'military', 'intel', 'domestic'];
  E.sanitizeCrisis = function (state, c) {
    if (!c || typeof c !== 'object' || !c.title) return null;
    const P = state.playerCode;
    const choices = arr(c.choices).slice(0, 3).map((ch) => {
      const ef = ch && typeof ch.effects === 'object' && ch.effects ? ch.effects : {};
      const cat = String(ch?.category || '').toLowerCase();
      return {
        label: txt(ch?.label, 70), description: txt(ch?.description, 280),
        orderText: txt(ch?.orderText || `${ch?.label || ''}. ${ch?.description || ''}`, 500),
        category: CRISIS_CATS.includes(cat) ? cat : 'diplomacy',
        effects: {
          stability: U.clamp(Math.round(U.num(ef.stability)), -8, 8), gdpPct: U.clamp(+U.num(ef.gdpPct).toFixed(1), -3, 3),
          military: U.clamp(Math.round(U.num(ef.military)), -5, 5), approval: U.clamp(Math.round(U.num(ef.approval)), -8, 8), influence: U.clamp(Math.round(U.num(ef.influence)), -8, 8),
          factions: ef.factions && typeof ef.factions === 'object' ? Object.fromEntries(['sec', 'biz', 'cul', 'urb'].filter((id) => U.num(ef.factions[id])).map((id) => [id, U.clamp(Math.round(U.num(ef.factions[id])), -15, 15)])) : {},
        },
      };
    }).filter((x) => x.label);
    if (choices.length < 2) return null;
    return {
      id: U.uid(), kind: ['summit', 'domestic'].includes(String(c.kind).toLowerCase()) ? String(c.kind).toLowerCase() : 'crisis',
      title: txt(c.title, 100), context: txt(c.context, 800), stakes: txt(c.stakes, 280),
      nations: [...new Set(arr(c.nations).map((x) => G.resolveCode(x, state)).filter((x) => x && x !== P && x !== 'ATA'))].slice(0, 5),
      choices, turn: state.turn, resolved: false,
    };
  };

  E.offlineCrisis = function (state, nearby) {
    const P = state.playerCode, pn = state.nations[P];
    const names = (codes) => codes.map((c) => state.nations[c].name).join(', ');
    const kinds = ['standoff', 'debt', 'summit'];
    const kind = U.pick(kinds);
    if (kind === 'standoff' && state.tensions.length) {
      const t = U.pick(state.tensions.slice(0, 8));
      const inv = t.parties.filter((c) => c !== P && state.nations[c]).slice(0, 3);
      return {
        kind: 'crisis', title: `Standoff: ${t.title}`, nations: inv,
        context: `${t.desc} Forces on both sides are on heightened alert, and ${names(inv) || 'the parties'} are pressing capitals to state their positions before the situation spirals.`,
        stakes: 'A miscalculation could trigger wider conflict and energy-market shocks.',
        choices: [
          { label: 'Broker a de-escalation summit', description: 'Offer our good offices and host emergency talks.', category: 'diplomacy', effects: { influence: 4, approval: 2, gdpPct: -0.2 }, orderText: `Convene emergency mediation talks between the parties in the standoff over "${t.title}" and offer our good offices.` },
          { label: 'Raise readiness and deploy forces', description: 'Signal resolve with a visible military posture.', category: 'military', effects: { military: 3, approval: 3, stability: -2, influence: -2, gdpPct: -0.4 }, orderText: `Raise military readiness and make a visible deployment in response to the standoff over "${t.title}" to deter escalation.` },
          { label: 'Press for restraint with economic leverage', description: 'Quietly use trade and finance to push both sides back.', category: 'economy', effects: { influence: 3, gdpPct: -0.6 }, orderText: `Use economic leverage and trade channels to press the parties in the standoff over "${t.title}" toward restraint.` },
        ],
      };
    }
    if (kind === 'debt') {
      const pool = Object.values(state.nations).filter((n) => n.playable && n.id !== P && n.gdp > 40 && n.gdp < 900 && n.stab < 62).map((n) => n.id);
      const c = pool.length ? U.pick(pool) : null;
      if (c) return {
        kind: 'crisis', title: `Sovereign debt shock in ${state.nations[c].name}`, nations: [c],
        context: `Bond yields in ${state.nations[c].name} have spiked and its currency is sliding as lenders pull back. Contagion fears are spreading across emerging markets, and ${state.nations[c].name} is asking friends for help.`,
        stakes: 'Default would hit regional banks and could trigger unrest.',
        choices: [
          { label: 'Offer an emergency credit line', description: 'Lend directly in return for political goodwill.', category: 'economy', effects: { influence: 5, approval: -2, gdpPct: -0.5 }, orderText: `Offer ${state.nations[c].name} an emergency credit line and swap facility to stabilise its finances.` },
          { label: 'Coordinate an international rescue', description: 'Organise partners and the IMF around a shared package.', category: 'diplomacy', effects: { influence: 3, gdpPct: -0.2 }, orderText: `Coordinate an international rescue package for ${state.nations[c].name} with partners and the IMF.` },
          { label: 'Ring-fence our exposure', description: 'Protect our own banks and stay out of the bailout.', category: 'economy', effects: { gdpPct: 0.2, stability: 1, influence: -3 }, orderText: `Ring-fence our banks and investors against exposure to ${state.nations[c].name} and stay out of any bailout.` },
        ],
      };
    }
    const bloc = G.blocsOf(P).find((b) => b.members.length >= 3 && b.members.length <= 40 && G.isTerritorialBloc(b));
    const inv = (bloc ? bloc.members.filter((c) => c !== P) : nearby).filter((c) => state.nations[c]).slice(0, 4);
    const label = bloc ? bloc.short : 'regional leaders';
    return {
      kind: 'summit', title: bloc ? `Emergency summit of the ${bloc.short}` : 'Emergency regional summit', nations: inv,
      context: `${pn.name} is invited to an emergency gathering of ${label} after a string of disputes over security and trade. ${names(inv.slice(0, 3))} are expected to push competing agendas, and the final communique is still open.`,
      stakes: 'The tone you set here shapes alignments for months.',
      choices: [
        { label: 'Press a bold common agenda', description: 'Lead with a concrete joint plan on security and trade.', category: 'diplomacy', effects: { influence: 3, approval: 1, stability: -1 }, orderText: `At the emergency summit of ${label}, press a bold common agenda on security and trade and rally partners behind it.` },
        { label: 'Play honest broker', description: 'Bridge the divides and protect consensus.', category: 'diplomacy', effects: { influence: 2, stability: 1 }, orderText: `At the emergency summit of ${label}, act as an honest broker to bridge divides and protect consensus.` },
        { label: 'Send a deputy and keep distance', description: 'Avoid commitments and focus on home affairs.', category: 'domestic', effects: { influence: -3, approval: 1, stability: 1 }, orderText: `Send a deputy to the emergency summit of ${label} and avoid new commitments while focusing on domestic priorities.` },
      ],
    };
  };

  S26.Engine = E;
})();
