/* Multi-leader Summit Room: several leaders in one conversation, live stances, a final vote */
(function () {
  const U = S26.U, G = S26.G, AI = S26.AI, UI = S26.UI;
  const { $, $$, esc } = U;
  const Summit = { busy: false, pick: [], agendaId: 'defense', custom: '', pending: '' };

  const AGENDAS = [
    { id: 'defense', label: 'Form Regional Defense Pact', type: 'Defense Pact', cat: 'military' },
    { id: 'border', label: 'Resolve Border Crisis', type: 'Non-Aggression', cat: 'diplomacy' },
    { id: 'charter', label: 'Draft Union Charter', type: 'Union Charter', cat: 'diplomacy' },
    { id: 'trade', label: 'Sign Trade Corridor Agreement', type: 'Trade Corridor', cat: 'economy' },
    { id: 'crisis', label: 'Coordinate a Response to a Global Crisis', type: 'Joint Declaration', cat: 'diplomacy' },
  ];
  const STANCE = { sign: 'Sign', hesitant: 'Hesitant', reject: 'Reject' };

  Summit.SYSTEM = `You are the director of a multi-leader summit inside SOVEREIGN 2026, a realistic geopolitical simulation set in 2026. You role-play SEVERAL real heads of state or government at once, in a private summit chaired by the player, who leads another country.

RULES
- Every invited leader speaks each round, in the order given, in character, 1-3 sentences, first person, diplomatic register. Never mention being an AI or a game.
- Leaders respond BOTH to the player AND to what the other leaders just said: agree with, rebut, set conditions against, or ally with each other, naming them. Rivals object to each other; allies back each other; leaders form temporary coalitions and can gang up on the player or on one another.
- Each leader pursues their own country's interests, bloc obligations, rivalries, domestic constraints (factions) and the shared history in the ledger (past treaties, favors, betrayals). Do not let anyone be flattered or bullied into easy agreement. A credible offer that fits a leader's interests can move them.
- Stances: "sign" = ready to sign the treaty on the current terms; "hesitant" = needs changes; "reject" = will not sign. Stances move gradually and only for reasons visible in the conversation; do not flip without cause. Rejecters should say what they would need, and others may react to that.
- draftTerms is the current compromise text on the table (1-3 sentences, concrete, naming what each side gives), or null if nothing concrete exists yet. Update it as the discussion converges.

OUTPUT: ONE JSON object only, no markdown:
{
  "responses": [ { "code": "ISO3 of the speaking leader's country", "reply": "what they say", "stance": "sign|hesitant|reject", "reason": "private reason under 100 characters" } ],
  "draftTerms": null
}
Include exactly one response per invited leader.`;

  // ---------- candidates & setup ----------
  Summit.candidates = () => {
    const st = G.state, P = st.playerCode, set = new Set();
    const add = (c) => { if (!c || !st.nations[c]) return; const o = G.ownerOf(c); if (o !== P && o !== 'ATA' && st.nations[o] && st.nations[o].playable !== false) set.add(o); };
    const pu = G.playerUnion(); if (pu) pu.members.forEach(add);
    if (UI.selected) add(UI.selected);
    if (st.crisis && !st.crisis.resolved) st.crisis.nations.forEach(add);
    G.blocsOf(P).filter(G.isTerritorialBloc).forEach((b) => { if (b.members.length <= 25) b.members.forEach(add); });
    st.tensions.slice(0, 8).forEach((t) => t.parties.forEach(add));
    const pb = window.WORLD_GEOJSON.features.find((f) => f.properties.id === P)?.properties.bbox;
    if (pb) window.WORLD_GEOJSON.features.forEach((f) => { const b = f.properties.bbox; if (f.properties.playable && b[0] <= pb[2] + 4 && b[2] >= pb[0] - 4 && b[1] <= pb[3] + 4 && b[3] >= pb[1] - 4) add(f.properties.id); });
    ['USA', 'CHN', 'RUS', 'IND', 'DEU', 'FRA', 'GBR', 'JPN', 'TUR', 'SAU', 'IRN', 'BRA'].forEach(add);
    return [...set].slice(0, 26);
  };

  Summit.openSetup = (preselect) => {
    const st = G.state;
    if (st.summit && st.summit.status === 'open') { Summit.openDrawer(); U.toast('A summit is already in session. Resuming it.', '', 3000); return; }
    Summit.pick = [];
    if (preselect) { const o = G.ownerOf(preselect); if (o !== st.playerCode) Summit.pick.push(o); }
    Summit.agendaId = 'defense'; Summit.custom = '';
    const cands = Summit.candidates();
    $('#summit-setup').innerHTML = `
      <label class="field-label" style="margin-top:0">Agenda</label>
      <div class="chips" id="sm-agendas">${AGENDAS.map((a) => `<span class="chip" data-a="${a.id}">${esc(a.label)}</span>`).join('')}<span class="chip" data-a="custom">Custom…</span></div>
      <input id="sm-custom" class="input" maxlength="120" placeholder="Describe your own agenda" hidden />
      <label class="field-label">Invite leaders <span class="muted" id="sm-count"></span></label>
      <div class="inv-grid" id="sm-cands">${cands.map((c) => {
        const n = st.nations[c], f = S26.Chat.figures(c).list[0], rel = G.relLabel(n.rel);
        return `<div class="inv" data-c="${c}">${U.flagHTML(n)}<div class="inv-t"><b>${esc(n.name)}</b><small>${esc(f.name || f.role)}</small></div><em style="color:${rel.color}">${rel.label}</em></div>`;
      }).join('')}</div>`;
    const sync = () => {
      $$('#sm-agendas .chip').forEach((x) => x.classList.toggle('on', x.dataset.a === Summit.agendaId));
      $('#sm-custom').hidden = Summit.agendaId !== 'custom';
      $$('#sm-cands .inv').forEach((x) => x.classList.toggle('on', Summit.pick.includes(x.dataset.c)));
      $('#sm-count').textContent = `(${Summit.pick.length}/4 selected, minimum 2)`;
      const ok = Summit.pick.length >= 2 && Summit.pick.length <= 4 && (Summit.agendaId !== 'custom' || Summit.custom.trim());
      $('#summit-start').disabled = !ok;
    };
    $$('#sm-agendas .chip').forEach((x) => x.onclick = () => { Summit.agendaId = x.dataset.a; sync(); });
    $('#sm-custom').oninput = (e) => { Summit.custom = e.target.value; sync(); };
    $$('#sm-cands .inv').forEach((x) => x.onclick = () => {
      const c = x.dataset.c;
      if (Summit.pick.includes(c)) Summit.pick = Summit.pick.filter((y) => y !== c);
      else if (Summit.pick.length < 4) Summit.pick.push(c);
      else U.toast('A summit room holds at most 4 leaders.', 'err');
      sync();
    });
    $('#summit-start').onclick = Summit.start;
    sync();
    UI.openModal('modal-summit');
  };

  Summit.start = () => {
    const st = G.state;
    const base = AGENDAS.find((a) => a.id === Summit.agendaId);
    const agenda = base || { id: 'custom', label: Summit.custom.trim().slice(0, 100), type: 'Joint Declaration', cat: 'diplomacy' };
    st.summit = { id: U.uid(), agenda, participants: Summit.pick.map((code) => ({ code, stance: 'hesitant', reason: '' })), msgs: [], draft: '', status: 'open', turn: st.turn, rounds: 0, outcome: null };
    UI.closeModal('modal-summit');
    Summit.openDrawer();
    Summit.round(`I call this summit to order. Our agenda: ${agenda.label}. I would like each of you to state your position and your conditions.`);
  };

  // ---------- AI round ----------
  const leaderOf = (code) => S26.Chat.figures(code).list[0];
  Summit.buildPrompt = (sm, text) => {
    const st = G.state, P = st.playerCode, pn = st.nations[P], pe = G.effective(P);
    const codes = sm.participants.map((p) => p.code);
    const rows = sm.participants.map((p) => {
      const n = st.nations[p.code], e = G.effective(p.code), f = leaderOf(p.code);
      const fac = st.factions && st.factions[p.code] ? ` | factions ${S26.FACTIONS.map((x) => x.short + ' ' + Math.round(st.factions[p.code][x.id])).join(', ')}` : '';
      return `- ${p.code} ${n.name}: ${f.name || f.role} | ${n.gov} | GDP $${Math.round(e.gdp)}bn, military ${Math.round(e.mil)}, stability ${Math.round(n.stab)} | blocs ${G.blocsOf(p.code).map((b) => b.short).join(', ') || 'none'} | relation to player ${Math.round(n.rel)} | current stance ${p.stance}${p.reason ? ' (' + p.reason + ')' : ''}${fac}`;
    }).join('\n');
    const tens = st.tensions.filter((t) => t.parties.filter((c) => codes.includes(c) || c === P).length >= 2).slice(0, 6).map((t) => `- ${t.title} (${t.severity}): ${t.desc}`).join('\n') || '(none notable among those present)';
    const ledger = G.ledgerBlock(st, [...codes, P], 2200) || '(none)';
    const hist = sm.msgs.filter((m) => m.r !== 's').slice(-14).map((m) => `${m.r === 'p' ? 'PLAYER' : st.nations[m.code].name.toUpperCase()}: ${m.t}`).join('\n') || '(the summit is just opening)';
    return `DATE: ${G.longDate(st)}
SUMMIT AGENDA: ${sm.agenda.label}
Draft terms currently on the table: ${sm.draft || '(none yet)'}
Round: ${sm.rounds + 1}

THE PLAYER chairs the summit and leads ${pn.name} (${st.meta.title} ${st.meta.leaderName}). Power: GDP $${Math.round(pe.gdp)}bn, military ${Math.round(pe.mil)}, global influence ${Math.round(st.player.influence)}/100.${G.playerUnion() ? ' Union: ' + G.playerUnion().name + ' (' + G.playerUnion().stage + ').' : ''}

LEADERS IN THE ROOM (speak in this order)
${rows}

TENSIONS AMONG THOSE PRESENT
${tens}

SHARED HISTORY AND LEDGER
${ledger}

TRANSCRIPT SO FAR
${hist}

THE PLAYER NOW SAYS: ${text}

Respond with the JSON object. One response per leader.`;
  };

  Summit.offlineRound = (sm, text) => {
    const st = G.state, t = text.toLowerCase();
    const responses = sm.participants.map((p, i) => {
      const n = st.nations[p.code];
      const other = st.nations[sm.participants[(i + 1) % sm.participants.length].code];
      const shared = G.blocsOf(p.code).some((b) => G.blocsOf(st.playerCode).includes(b)) ? 0.12 : 0;
      let score = n.rel / 100 + shared + (/offer|invest|guarantee|compromise|respect|together/.test(t) ? 0.15 : 0) - (/threat|demand|ultimatum|or else|punish/.test(t) ? 0.35 : 0) + U.rand(-0.1, 0.1);
      if (p.stance === 'sign') score += 0.1;
      const stance = score > 0.45 ? 'sign' : score > 0 ? 'hesitant' : 'reject';
      const reply = stance === 'sign' ? `${n.name} can support this. I would only ask that ${other.name}'s concerns are reflected in the text.`
        : stance === 'hesitant' ? `${n.name} needs firmer guarantees before committing, and I share some of ${other.name}'s doubts.`
          : `${n.name} cannot sign this as drafted. Our core interests are not protected, and I do not accept ${other.name}'s optimism.`;
      return { code: p.code, reply, stance, reason: '' };
    });
    return { responses, draftTerms: sm.draft || `The participants will cooperate on: ${sm.agenda.label}.` };
  };

  Summit.round = async (text) => {
    text = String(text || '').trim();
    const st = G.state, sm = st && st.summit;
    if (!text || !sm || sm.status !== 'open' || Summit.busy) return;
    sm.msgs.push({ r: 'p', t: text.slice(0, 1000), turn: st.turn });
    Summit.busy = true;
    Summit.render();
    try {
      let out;
      if (AI.settings.provider === 'offline') out = Summit.offlineRound(sm, text);
      else out = AI.parseJSON(await AI.call(Summit.SYSTEM, Summit.buildPrompt(sm, text), { maxTokens: 8192 }));
      let got = 0;
      (Array.isArray(out.responses) ? out.responses : []).forEach((x) => {
        const code = G.resolveCode(x && x.code);
        const part = sm.participants.find((p) => p.code === code);
        if (!part || !x.reply) return;
        const s = String(x.stance).toLowerCase();
        if (STANCE[s]) part.stance = s;
        if (x.reason) part.reason = String(x.reason).slice(0, 120);
        sm.msgs.push({ r: 'f', code, t: String(x.reply).slice(0, 900), stance: part.stance, turn: st.turn });
        got++;
      });
      if (!got) throw new Error('No leader answered in a usable format.');
      if (out.draftTerms) sm.draft = String(out.draftTerms).slice(0, 500);
      sm.rounds++;
      if (sm.msgs.length > 70) sm.msgs = sm.msgs.slice(-70);
      G.save();
    } catch (e) {
      sm.msgs.pop();
      Summit.pending = text;
      U.toast('Summit channel failed: ' + e.message, 'err');
    } finally { Summit.busy = false; Summit.render(); }
  };

  // ---------- vote ----------
  Summit.vote = () => {
    const st = G.state, sm = st.summit, P = st.playerCode;
    if (!sm || sm.status !== 'open' || Summit.busy) return;
    const by = (s) => sm.participants.filter((p) => p.stance === s).map((p) => p.code);
    const signers = by('sign'), rejecters = by('reject'), abstain = by('hesitant');
    const nm = (cs) => cs.map((c) => st.nations[c].name).join(', ');
    const adopted = signers.length >= 2;
    const terms = sm.draft || `${sm.agenda.label} among ${nm(signers.length ? signers : sm.participants.map((p) => p.code))}.`;
    sm.status = adopted ? 'signed' : 'failed';
    sm.outcome = { adopted, signers, rejecters, abstain, terms };
    sm.msgs.push({ r: 's', t: `Vote called. Signing: ${nm(signers) || 'nobody'}. Hesitant (abstain): ${nm(abstain) || 'nobody'}. Rejecting: ${nm(rejecters) || 'nobody'}.` });
    signers.forEach((c) => { st.nations[c].rel = U.clamp(st.nations[c].rel + 5, -100, 100); });
    rejecters.forEach((c) => { st.nations[c].rel = U.clamp(st.nations[c].rel - 2, -100, 100); });
    if (adopted) {
      st.player.influence = U.clamp(st.player.influence + 2, 0, 100);
      G.addLedger(st, { kind: 'treaty', type: sm.agenda.type, parties: [P, ...signers], title: `${sm.agenda.label}: ${nm(signers)}`.slice(0, 100), desc: terms });
      st.draftOrders = st.draftOrders || [];
      st.draftOrders.push({ id: U.uid(), cat: sm.agenda.cat, text: `Implement the summit agreement (${sm.agenda.label}) signed with ${nm(signers)}: ${terms}`, tag: 'SUMMIT TREATY' });
      S26.Engine.logEvent(st, 'treaty', `Summit treaty: ${sm.agenda.label}, signed by ${nm(signers)}`);
      U.toast('Treaty signed. The terms were added to your orders and the ledger.', 'ok', 6000);
    } else {
      st.player.influence = U.clamp(st.player.influence - 1, 0, 100);
      S26.Engine.logEvent(st, 'event', `Summit on "${sm.agenda.label}" ended without a treaty`);
      U.toast('The summit ended without a treaty. Too few leaders were ready to sign.', 'err', 6000);
    }
    Summit.archive(sm);
    G.save();
    UI.renderAll();
    Summit.render();
  };

  Summit.archive = (sm) => {
    const st = G.state;
    const remarks = sm.participants.map((p) => { const m = [...sm.msgs].reverse().find((x) => x.r === 'f' && x.code === p.code); return m ? `${st.nations[p.code].name}: "${m.t.slice(0, 170)}"` : ''; }).filter(Boolean);
    st.summits = st.summits || [];
    st.summits.push({ id: sm.id, turn: st.turn, agenda: sm.agenda.label, status: sm.status, participants: sm.participants.map((p) => ({ code: p.code, stance: p.stance })), terms: sm.outcome ? sm.outcome.terms : sm.draft, remarks });
    if (st.summits.length > 12) st.summits.shift();
  };

  Summit.adjourn = () => {
    const st = G.state, sm = st.summit;
    if (!sm || sm.status !== 'open') return;
    sm.status = 'adjourned';
    sm.outcome = { adopted: false, signers: [], rejecters: [], abstain: [], terms: sm.draft };
    Summit.archive(sm);
    st.summit = null;
    G.save();
    Summit.hideDrawer();
    U.toast('Summit adjourned without a vote.', '', 3500);
  };

  // ---------- drawer ----------
  Summit.openDrawer = () => {
    if (S26.Chat) S26.Chat.close();
    Summit.render();
    $('#summit-drawer').classList.add('open');
  };
  Summit.hideDrawer = () => { const el = $('#summit-drawer'); if (el) { el.classList.remove('open'); } };
  Summit.close = () => {
    const st = G.state;
    if (st && st.summit && st.summit.status !== 'open') { st.summit = null; G.save(); }
    Summit.hideDrawer();
  };

  Summit.render = () => {
    const el = $('#summit-drawer'), st = G.state;
    if (!st || !st.summit) { el.innerHTML = ''; return; }
    const sm = st.summit, open = sm.status === 'open';
    const person = (p) => { const n = st.nations[p.code], f = leaderOf(p.code); return `<div class="sm-p ${p.stance}" title="${esc(p.reason || '')}">${U.flagHTML(n)}<div><b>${esc(n.name)}</b><small>${esc(f.name || f.role)}</small></div><span class="stance ${p.stance}">${STANCE[p.stance]}</span></div>`; };
    const bubbles = sm.msgs.map((m) => {
      if (m.r === 's') return `<div class="cm sys">${esc(m.t)}</div>`;
      if (m.r === 'p') return `<div class="cm me"><div class="cw">You</div>${esc(m.t)}</div>`;
      const n = st.nations[m.code];
      return `<div class="cm them"><div class="cw">${esc(n.name)} <span class="stance-mini ${m.stance}">${STANCE[m.stance]}</span></div>${esc(m.t)}</div>`;
    }).join('');
    const typing = Summit.busy ? `<div class="cm them typing"><div class="cw">The leaders confer</div><span></span><span></span><span></span></div>` : '';
    const o = sm.outcome;
    const result = !open
      ? `<div class="sm-result ${sm.status}"><div class="dt">${sm.status === 'signed' ? 'Treaty signed' : sm.status === 'failed' ? 'No treaty' : 'Adjourned'}</div><div class="dx">${esc(o ? o.terms || '' : '')}</div><button class="btn primary" id="sm-close">Close the Room</button></div>`
      : `<div class="sm-draft"><div class="dt">Draft terms on the table</div><div class="dx">${esc(sm.draft || 'Nothing concrete yet. Make an offer.')}</div></div>
         <div class="sm-actions"><button class="btn gold" id="sm-vote" ${Summit.busy ? 'disabled' : ''}>Call a Vote</button><button class="btn ghost" id="sm-adjourn" ${Summit.busy ? 'disabled' : ''}>Adjourn</button></div>
         <div class="chat-input"><textarea id="sm-input" class="input" rows="2" maxlength="1000" placeholder="Address the room: make an offer, answer an objection…" ${Summit.busy ? 'disabled' : ''}>${esc(Summit.pending || '')}</textarea><button class="btn primary" id="sm-send" ${Summit.busy ? 'disabled' : ''}>Send</button></div>`;
    el.innerHTML = `
      <div class="chat-head"><div class="ch-id"><div class="ch-nm">${esc(sm.agenda.label)}</div><div class="ch-sub">Regional summit · ${sm.participants.length} leaders · round ${sm.rounds}</div></div><button class="btn icon close" id="sm-x" aria-label="Close">&times;</button></div>
      <div class="sm-people">${sm.participants.map(person).join('')}</div>
      <div class="chat-log" id="sm-log">${bubbles}${typing}</div>
      ${result}`;
    Summit.pending = '';
    const log = $('#sm-log'); log.scrollTop = log.scrollHeight;
    $('#sm-x').onclick = Summit.close;
    const c = $('#sm-close'); if (c) c.onclick = Summit.close;
    const v = $('#sm-vote'); if (v) v.onclick = Summit.vote;
    const a = $('#sm-adjourn'); if (a) a.onclick = Summit.adjourn;
    const send = () => { const ta = $('#sm-input'); const val = ta.value; ta.value = ''; Summit.round(val); };
    const sb = $('#sm-send'); if (sb) sb.onclick = send;
    const ta = $('#sm-input'); if (ta) ta.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } };
  };

  // summary of summits for the turn simulation
  Summit.promptBlock = (state) => {
    const rows = [];
    const nm = (c) => state.nations[c] ? state.nations[c].name : c;
    const fmt = (s, live) => `- Summit "${s.agenda}" (${live ? 'still in session' : s.status})${s.terms ? ', terms: "' + String(s.terms).slice(0, 220) + '"' : ''}; stances: ${s.participants.map((p) => nm(p.code) + ' ' + p.stance).join(', ')}${s.remarks && s.remarks.length ? '\n   Remarks: ' + s.remarks.join(' | ').slice(0, 520) : ''}`;
    (state.summits || []).filter((s) => s.turn === state.turn).forEach((s) => rows.push(fmt(s, false)));
    if (state.summit && state.summit.status === 'open') rows.push(fmt({ agenda: state.summit.agenda.label, terms: state.summit.draft, participants: state.summit.participants }, true));
    return rows.join('\n');
  };

  S26.Summit = Summit;
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#summit-drawer').classList.contains('open')) Summit.close(); });
})();
