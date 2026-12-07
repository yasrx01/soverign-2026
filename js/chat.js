/* 1-on-1 diplomatic chat with leaders and key figures */
(function () {
  const U = S26.U, G = S26.G, AI = S26.AI;
  const { $, $$, esc } = U;
  const Chat = { cur: null, busy: false };
  const MAX_MSGS = 40;
  const CATS = ['diplomacy', 'economy', 'military', 'intel', 'domestic'];

  Chat.SYSTEM = `You are an expert role-player inside SOVEREIGN 2026, a realistic geopolitical simulation set in 2026. You play ONE real political figure (or the holder of a named government office) in a private 1-on-1 diplomatic conversation with the player, who leads another country.

RULES
- Stay strictly in character. Never mention being an AI, a game, or a simulation. Speak in first person, in a natural diplomatic register, 2-6 sentences, no stage directions.
- Use what you know of the real person's personality, public positions, rhetoric and constraints as of 2026. If the person is unnamed or unknown to you, speak as the office-holder without inventing a name.
- Pursue YOUR country's interests. Be realistic: weigh your leverage versus the player's (economy, military, alliances, unions), domestic politics, bloc obligations (NATO, EU, BRICS, CSTO and others), rivalries and current tensions. State red lines. Ask for concessions in return. Do not be flattered or bullied into easy agreement. A weak or inconsistent player should meet scepticism; a credible, well-offered proposal can earn movement.
- Ministers and officials cannot commit the state beyond their authority: they say what they will recommend or what the leader would need. Only a head of state or government can agree to binding terms.
- React to what the player actually says, including threats, insults, bribes, secrets and past statements in this conversation.
- Trust moves slowly and realistically: trustDelta is an integer from -3 to +3 (usually -1, 0 or +1).

OUTPUT: ONE JSON object only, no markdown:
{
  "reply": "what you say, in character",
  "trustDelta": 0,
  "attitude": "hostile|cold|guarded|neutral|receptive|warm|trusting",
  "dealReady": false,
  "dealTerms": null,
  "dealWithdrawn": false,
  "category": "diplomacy|economy|military|intel|domestic"
}
- dealReady is true ONLY when you have just explicitly agreed to concrete terms with the player and both sides' commitments are clear. dealTerms is then ONE or TWO sentences, written as an executive directive for the player's government (e.g. "Sign a bilateral free trade agreement with X cutting tariffs on 80% of goods over three years in exchange for ..."), including what each side gives. Otherwise dealReady is false and dealTerms is null.
- dealWithdrawn is true if you retract a previously agreed deal.
- category is the order category that best fits the deal or topic.`;

  // ---------- figures ----------
  const clean = (raw) => String(raw || '').replace(/\s*\(.*\)\s*$/, '').trim();
  Chat.figures = (code) => {
    const st = G.state;
    const owner = G.ownerOf(code);
    const n = st.nations[owner];
    const list = [];
    const royal = /King|Queen|Emperor|Emir|Sultan|Prince|Pope|Co-Prince|Captains Regent/.test(n.hos || '');
    if (n.hos) list.push({ id: 'hos', role: royal ? 'Head of State (monarch)' : 'Head of State', name: clean(n.hos), authority: true });
    if (n.hog) list.push({ id: 'hog', role: 'Head of Government', name: clean(n.hog), authority: true });
    list.push({ id: 'fm', role: 'Foreign Minister', name: '', authority: false });
    list.push({ id: 'def', role: 'Defense Minister', name: '', authority: false });
    list.push({ id: 'eco', role: 'Finance & Trade Minister', name: '', authority: false });
    list.push({ id: 'int', role: 'Intelligence Chief', name: '', authority: false });
    return { owner, nation: n, list };
  };
  const figLabel = (f, n) => (f.name || `${f.role} of ${n.name}`);

  const attitude = (t) => (t <= -7 ? 'Hostile' : t <= -3 ? 'Cold' : t <= -1 ? 'Guarded' : t === 0 ? 'Neutral' : t <= 3 ? 'Receptive' : t <= 6 ? 'Warm' : 'Trusting');
  Chat.attitude = attitude;

  Chat.get = (owner, fig) => {
    const st = G.state;
    st.chats = st.chats || {};
    const k = owner + ':' + fig;
    if (!st.chats[k]) {
      const t = U.clamp(Math.round(st.nations[owner].rel / 10), -10, 10);
      st.chats[k] = { code: owner, fig, trust: t, applied: t, msgs: [], deal: null };
    }
    return st.chats[k];
  };

  // ---------- open / close ----------
  Chat.openWith = (code, fig = 'hos') => {
    const st = G.state;
    if (!st || !st.nations[code]) return;
    const { owner } = Chat.figures(code);
    if (owner === st.playerCode) { U.toast('You cannot hold talks with your own government here.', 'err'); return; }
    if (S26.Summit) S26.Summit.hideDrawer();
    Chat.cur = { owner, fig };
    Chat.render();
    $('#chat-drawer').classList.add('open');
    setTimeout(() => $('#chat-input')?.focus(), 350);
  };
  Chat.close = () => { $('#chat-drawer').classList.remove('open'); Chat.cur = null; };

  // ---------- prompt ----------
  Chat.buildPrompt = (owner, f, chat, text) => {
    const st = G.state, P = st.playerCode;
    const n = st.nations[owner], pn = st.nations[P];
    const e = G.effective(owner), pe = G.effective(P);
    const blocs = G.blocsOf(owner).map((b) => b.short).join(', ') || 'none';
    const pblocs = G.blocsOf(P).map((b) => b.short).join(', ') || 'none';
    const un = G.unionOf(owner), pun = G.unionOf(P);
    const tens = st.tensions.filter((t) => t.parties.includes(owner) || t.parties.includes(P)).slice(0, 6).map((t) => `- ${t.title} (severity ${t.severity}): ${t.desc}`).join('\n') || '(none notable)';
    const hist = chat.msgs.filter((m) => m.r !== 's').slice(-14).map((m) => `${m.r === 'p' ? 'PLAYER' : 'YOU'}: ${m.t}`).join('\n') || '(this is the start of the conversation)';
    const recent = st.chronicle.slice(-2).map((c) => `${c.dateLabel}: ${String(c.summary).slice(0, 450)}`).join('\n') || '(campaign just began)';
    const iv = st.intel && st.intel[owner];
    const priv = iv ? `\nYOUR PRIVATE POSITION (the player's intelligence service has learned this; stay consistent with it, and if the player leverages one of these points precisely and credibly, react realistically: surprise, anger, or a concession)\nRed lines: ${iv.redLines.join(' | ')}\nVulnerabilities: ${iv.vulnerabilities.join(' | ')}\nWhat you want: ${iv.desiredConcessions.join(' | ')}\n` : '';
    const charter = un && (un.pillars || []).length ? ` (charter pillars: ${un.pillars.join(', ')})` : '';
    const ledger = G.ledgerBlock(st, [owner, P], 2600);
    const ledgerOwn = G.ledgerInvolving(st, owner).length ? ledger : '';
    const fac = st.factions && st.factions[owner] ? S26.FACTIONS.map((f) => `${f.short} ${Math.round(st.factions[owner][f.id])}%`).join(', ') : '';
    return `DATE: ${G.longDate(st)}

YOU ARE: ${f.role}${f.name ? ' ' + f.name : ''} of ${n.name}.
${f.authority ? 'You hold real authority to agree binding terms.' : 'You are an official: you can recommend, but cannot bind your government.'}
Your country: ${n.name} | government: ${n.gov} | head of state: ${n.hos}${n.hog ? ' | head of government: ' + n.hog : ''}
Power: GDP $${Math.round(e.gdp)}bn, military index ${Math.round(e.mil)}/100, domestic stability ${Math.round(n.stab)}/100
Blocs: ${blocs}${un ? ' | union: ' + un.name + ' (' + un.stage + ')' + charter : ''}
Your attitude toward the player's country (relation -100..100): ${Math.round(n.rel)}. Current personal trust in the player: ${chat.trust} on a scale of -10 (hostile) to +10 (trusting).

THE PLAYER leads ${pn.name}: ${st.meta.title} ${st.meta.leaderName}. Vision: ${st.meta.vision || 'unspecified'}.
Player power: GDP $${Math.round(pe.gdp)}bn, military index ${Math.round(pe.mil)}/100, stability ${Math.round(pn.stab)}/100, global influence ${Math.round(st.player.influence)}/100. Blocs: ${pblocs}${pun ? ' | union: ' + pun.name + ' (' + pun.stage + ')' : ''}
Territories administered by the player: ${G.realm(P).filter((c) => c !== P).map((c) => st.nations[c].name).join(', ') || 'none'}

${priv}${fac ? `\nYOUR DOMESTIC POLITICS (approval of your core factions, which constrain what you can concede): ${fac}\n` : ''}${ledgerOwn ? `\nSHARED HISTORY AND LEDGER (treaties, promises, favors and grudges between countries; you remember ALL of it, however long ago. Bring up relevant past favors, treaties and especially betrayals or broken promises by the player, naturally and in character)\n${ledgerOwn}\n` : ''}\nTENSIONS INVOLVING YOU OR THE PLAYER\n${tens}\n
RECENT WORLD EVENTS
${recent}

CONVERSATION SO FAR
${hist}

THE PLAYER NOW SAYS: ${text}

Reply in character as the JSON object.`;
  };

  // ---------- offline replies ----------
  Chat.offlineReply = (owner, f, chat, text) => {
    const t = text.toLowerCase();
    const n = G.state.nations[owner];
    let d = 0;
    if (/thank|friend|partner|respect|together|mutual|cooperat|peace/.test(t)) d += 1;
    if (/threat|or else|sanction|invade|war|attack|demand|ultimatum|punish/.test(t)) d -= 2;
    if (/insult|idiot|weak|pathetic/.test(t)) d -= 2;
    d = U.clamp(d, -3, 3);
    const trust = U.clamp(chat.trust + d, -10, 10);
    const deal = /propos|offer|agree|deal|treaty|pact|trade|invest|alliance|summit|exercise/.test(t);
    const lines = trust <= -3
      ? [`${n.name} does not respond to ultimatums. If you want a conversation, change your tone.`, 'We have heard this before. Our position has not changed.']
      : trust <= 2
        ? [`We will consider it, but ${n.name} needs to see concrete steps before any commitment.`, 'Interesting, though what are you prepared to offer in return?']
        : [`This is a constructive proposal. ${n.name} is open to working on it.`, 'We value this relationship. Let us move on to the details.'];
    const agreed = deal && trust >= 3 && f.authority;
    return {
      reply: U.pick(lines) + (f.authority ? '' : ' I will pass your message to the leadership.'),
      trustDelta: d, attitude: attitude(trust).toLowerCase(), dealReady: agreed,
      dealTerms: agreed ? `Pursue the arrangement discussed with ${figLabel(f, n)}: ${text.slice(0, 180)}` : null, dealWithdrawn: false, category: 'diplomacy',
    };
  };

  // ---------- send ----------
  Chat.send = async (text) => {
    text = String(text || '').trim();
    if (!text || Chat.busy || !Chat.cur) return;
    const st = G.state;
    const { owner, list, nation } = Chat.figures(Chat.cur.owner);
    const f = list.find((x) => x.id === Chat.cur.fig) || list[0];
    const chat = Chat.get(owner, f.id);
    chat.msgs.push({ r: 'p', t: text.slice(0, 1200), turn: st.turn });
    Chat.busy = true;
    Chat.render();
    try {
      let out;
      if (AI.settings.provider === 'offline') out = Chat.offlineReply(owner, f, chat, text);
      else {
        const raw = await AI.call(Chat.SYSTEM, Chat.buildPrompt(owner, f, chat, text), { maxTokens: 8192 });
        try { out = AI.parseJSON(raw); }
        catch (pe) { U.toast('Could not parse the reply as JSON: ' + pe.message, 'err'); out = { reply: String(raw).replace(/[{}"]/g, '').slice(0, 500), trustDelta: 0 }; }
      }
      const reply = String(out.reply || out.message || '').trim() || '(says nothing)';
      const d = U.clamp(Math.round(U.num(out.trustDelta)), -3, 3);
      chat.trust = U.clamp(chat.trust + d, -10, 10);
      chat.msgs.push({ r: 'f', t: reply.slice(0, 1500), turn: st.turn, d });
      if (out.dealWithdrawn) { chat.deal = null; chat.msgs.push({ r: 's', t: 'The agreed terms were withdrawn.' }); }
      else if (out.dealReady && out.dealTerms && f.authority) {
        const cat = CATS.includes(String(out.category).toLowerCase()) ? String(out.category).toLowerCase() : 'diplomacy';
        chat.deal = { terms: String(out.dealTerms).slice(0, 600), category: cat, sent: false, turn: st.turn };
        chat.msgs.push({ r: 's', t: 'Terms agreed. You can send them to your Command orders.' });
      }
      if (chat.msgs.length > MAX_MSGS) chat.msgs = chat.msgs.slice(-MAX_MSGS);
      G.save();
    } catch (e) {
      chat.msgs.pop();
      U.toast('Diplomatic channel failed: ' + e.message, 'err');
      Chat.pending = text;
    } finally {
      Chat.busy = false;
      Chat.render();
    }
  };

  Chat.sendDeal = () => {
    if (!Chat.cur) return;
    const { owner, list, nation } = Chat.figures(Chat.cur.owner);
    const f = list.find((x) => x.id === Chat.cur.fig) || list[0];
    const chat = Chat.get(owner, f.id);
    if (!chat.deal || chat.deal.sent) return;
    const text = `Following talks with ${figLabel(f, nation)}: ${chat.deal.terms}`;
    if (S26.UI.addOrder(chat.deal.category, text)) {
      chat.deal.sent = true;
      G.addLedger(G.state, { kind: 'promise', type: 'Negotiated deal', parties: [G.state.playerCode, owner], title: `Deal with ${figLabel(f, nation)}`, desc: chat.deal.terms, status: 'active' });
      chat.msgs.push({ r: 's', t: 'Deal added to your Turn Command queue.' });
      G.save();
      U.toast('Negotiated deal queued in your orders.', 'ok');
      Chat.render();
    }
  };

  // ---------- render ----------
  const SUGGEST = [
    'I would like to propose a bilateral trade agreement. What would you need to see?',
    'What is your government\'s position on the current regional tensions?',
    'Would you support closer defense cooperation between our countries?',
    'I want to be direct: escalation serves neither of us. What are your red lines?',
    'Let us hold a summit. What would make it worthwhile for you?',
  ];
  const SUGGEST_LABEL = ['Propose a trade pact', 'Ask their position', 'Seek defense cooperation'];

  Chat.render = () => {
    const el = $('#chat-drawer');
    if (!Chat.cur || !G.state) { el.innerHTML = ''; return; }
    const st = G.state;
    const { owner, list, nation } = Chat.figures(Chat.cur.owner);
    const f = list.find((x) => x.id === Chat.cur.fig) || list[0];
    const chat = Chat.get(owner, f.id);
    const t = chat.trust;
    const fillL = t >= 0 ? 50 : 50 + t * 5;
    const fillW = Math.abs(t) * 5;
    const col = t >= 3 ? 'var(--good)' : t <= -3 ? 'var(--bad)' : 'var(--warn)';
    const cr = st.crisis && !st.crisis.resolved && st.crisis.nations.includes(owner) ? st.crisis : null;
    const crisisStrip = cr
      ? `<div class="crisis-strip"><div class="cs-t"><b>${cr.kind === 'summit' ? 'Summit' : 'Crisis'}:</b> ${esc(cr.title)}</div><div class="cs-b">${cr.nations.filter((c) => c !== owner).map((c) => `<button class="chip" data-cnat="${c}">${esc(st.nations[c].name)}</button>`).join('')}<button class="btn gold small" id="chat-tocrisis">Back to decision</button></div></div>`
      : '';
    const iv = st.intel && st.intel[owner];
    const li = (a) => a.map((x) => `<li>${esc(x)}</li>`).join('');
    const intel = iv
      ? `<details class="intel-strip" open><summary>Intel file <small>turn ${iv.turn}</small></summary><div class="intel-grid"><div><b>Hidden red lines</b><ul>${li(iv.redLines)}</ul></div><div><b>Secret vulnerabilities</b><ul>${li(iv.vulnerabilities)}</ul></div><div><b>Desired concessions</b><ul>${li(iv.desiredConcessions)}</ul></div></div>${iv.assessment ? `<div class="intel-note">${esc(iv.assessment)}</div>` : ''}</details>`
      : `<div class="intel-strip none"><span>No intel on file.</span><button class="btn small" id="chat-intel" ${st.player.influence < 10 ? 'disabled' : ''}>Gather Leader Intel · 10 Influence</button></div>`;
    const bubbles = chat.msgs.map((m) => {
      if (m.r === 's') return `<div class="cm sys">${esc(m.t)}</div>`;
      const who = m.r === 'p' ? 'You' : esc(figLabel(f, nation));
      const delta = m.r === 'f' && m.d ? `<span class="cd ${m.d > 0 ? 'up' : 'down'}">${m.d > 0 ? '+' : '−'}${Math.abs(m.d)} trust</span>` : '';
      return `<div class="cm ${m.r === 'p' ? 'me' : 'them'}"><div class="cw">${who}${delta}</div>${esc(m.t)}</div>`;
    }).join('') || `<div class="cm sys">You are speaking with <b>${esc(figLabel(f, nation))}</b>. ${f.authority ? 'They can agree binding terms.' : 'They advise the government but cannot bind it.'} Open with a proposal, a request or a warning.</div>`;
    const typing = Chat.busy ? `<div class="cm them typing"><div class="cw">${esc(figLabel(f, nation))}</div><span></span><span></span><span></span></div>` : '';
    const deal = chat.deal
      ? `<div class="chat-deal"><div class="dt">${chat.deal.sent ? 'Deal queued in your orders' : 'Agreed terms'}</div><div class="dx">${esc(chat.deal.terms)}</div>${chat.deal.sent ? '' : '<button class="btn gold" id="chat-senddeal">Send Negotiated Deal to Orders</button>'}</div>`
      : `<div class="chat-deal quiet"><button class="btn" id="chat-senddeal" disabled>Send Negotiated Deal to Orders</button><div class="muted small">Reach agreement on concrete terms with a head of state or government to unlock this.</div></div>`;
    el.innerHTML = `
      <div class="chat-head">
        ${U.flagHTML(nation)}
        <div class="ch-id"><div class="ch-nm">${esc(figLabel(f, nation))}</div><div class="ch-sub">${esc(f.role)} · ${esc(nation.name)}</div></div>
        <button class="btn icon close" id="chat-close" aria-label="Close">&times;</button>
      </div>
      <div class="fig-tabs">${list.map((x) => `<button data-fig="${x.id}" class="${x.id === f.id ? 'on' : ''}" title="${esc(x.role)}">${esc(x.id === 'hos' || x.id === 'hog' ? (x.name || x.role).split(' ').slice(-1)[0] : x.role.replace(' Minister', '').replace(' & Trade', ''))}</button>`).join('')}</div>
      <div class="trust">
        <div class="trust-top"><span>Trust</span><b style="color:${col}">${t > 0 ? '+' : ''}${t} · ${attitude(t)}</b></div>
        <div class="trust-bar"><i class="mid"></i><i class="fill" style="left:${fillL}%;width:${fillW}%;background:${col}"></i></div>
        <div class="trust-scale"><span>−10</span><span>0</span><span>+10</span></div>
      </div>
      ${crisisStrip}
      ${intel}
      <div class="chat-log" id="chat-log">${bubbles}${typing}</div>
      ${chat.msgs.some((m) => m.r === 'p') ? '' : `<div class="chat-suggest">${SUGGEST_LABEL.map((s, i) => `<button class="chip" data-sg="${i}">${esc(s)}</button>`).join('')}</div>`}
      ${deal}
      <div class="chat-input"><textarea id="chat-input" class="input" rows="2" maxlength="1200" placeholder="Speak as ${esc(st.meta.title)} ${esc(st.meta.leaderName)}…" ${Chat.busy ? 'disabled' : ''}>${esc(Chat.pending || '')}</textarea><button class="btn primary" id="chat-send" ${Chat.busy ? 'disabled' : ''}>Send</button></div>`;
    Chat.pending = '';
    const log = $('#chat-log'); log.scrollTop = log.scrollHeight;
    $('#chat-close').onclick = Chat.close;
    $$('#chat-drawer [data-fig]').forEach((b) => b.onclick = () => { Chat.cur.fig = b.dataset.fig; Chat.render(); });
    $$('#chat-drawer [data-sg]').forEach((b) => b.onclick = () => { $('#chat-input').value = SUGGEST[+b.dataset.sg]; $('#chat-input').focus(); });
    const send = () => { const ta = $('#chat-input'); const v = ta.value; ta.value = ''; Chat.send(v); };
    $('#chat-send').onclick = send;
    $('#chat-input').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } };
    $$('#chat-drawer [data-cnat]').forEach((b) => b.onclick = () => { S26.UI.selectNation(b.dataset.cnat); Chat.openWith(b.dataset.cnat, 'hos'); });
    const tc = $('#chat-tocrisis'); if (tc) tc.onclick = () => { Chat.close(); S26.UI.openCrisis(false); };
    const gi = $('#chat-intel'); if (gi) gi.onclick = async () => { gi.disabled = true; await S26.UI.gatherIntel(owner); };
    const sd = $('#chat-senddeal'); if (sd && !sd.disabled) sd.onclick = Chat.sendDeal;
  };

  // summary of this turn's talks, fed to the turn simulation
  Chat.promptBlock = (state) => {
    const rows = [];
    Object.values(state.chats || {}).forEach((c) => {
      const msgs = c.msgs.filter((m) => m.r !== 's' && m.turn === state.turn);
      if (!msgs.length) return;
      const n = state.nations[c.code];
      if (!n) return;
      const figs = { hos: 'Head of State', hog: 'Head of Government', fm: 'Foreign Minister', def: 'Defense Minister', eco: 'Finance Minister', int: 'Intelligence Chief' };
      const tr = msgs.slice(-6).map((m) => `   ${m.r === 'p' ? 'Player' : 'Figure'}: ${m.t.slice(0, 220)}`).join('\n');
      const deal = c.deal ? ` | AGREED TERMS: "${c.deal.terms}" (${c.deal.sent ? 'queued as a player order this turn' : 'NOT queued as an order'})` : '';
      rows.push(`- Talks with the ${figs[c.fig] || c.fig} of ${n.name} (${c.code}) | personal trust ${c.trust}/10${deal}\n${tr}`);
    });
    return rows.join('\n').slice(0, 4500);
  };

  S26.Chat = Chat;
})();
