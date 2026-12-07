/* AI turn engine: provider adapters (Gemini, OpenRouter, Ollama), prompt construction, JSON parsing */
(function () {
  const U = S26.U, G = S26.G;
  const SETTINGS_KEY = 's26.settings';
  const AI = {};

  AI.defaults = {
    provider: 'gemini',
    gemini: { key: '', model: 'gemini-3.8-flash' },
    openrouter: { key: '', model: 'deepseek/deepseek-r1:free' },
    ollama: { endpoint: 'http://localhost:11434', model: 'qwen2.5:14b' },
    temperature: 0.8,
    timeoutSec: 240,
    jsonMode: true,
  };
  AI.GEMINI_MODELS = [
    { id: 'gemini-3.8-flash', label: 'gemini-3.8-flash (Default: fast & smart)' },
    { id: 'gemini-4-hydrogen', label: 'gemini-4-hydrogen (Deep reasoning / summits)' },
    { id: 'gemini-3.5-flash-lite', label: 'gemini-3.5-flash-lite (Ultra-fast / high quota)' },
  ];
  // Anything outside the supported list (2.x, 1.5, old aliases) is migrated to the default.
  AI.migrateModel = (m) => (AI.GEMINI_MODELS.some((x) => x.id === m) ? m : AI.defaults.gemini.model);
  AI.load = () => {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'); } catch (e) { s = {}; }
    const d = AI.defaults;
    let migrated = false;
    if (s.gemini && s.gemini.model) { const m = AI.migrateModel(s.gemini.model); if (m !== s.gemini.model) { s.gemini.model = m; migrated = true; } }
    delete s.fallback;
    const lk = (window.S26_LOCAL && window.S26_LOCAL.geminiKey) || '';
    if (lk && !(s.gemini && s.gemini.key)) s.gemini = { ...s.gemini, key: lk };
    const out = { ...d, ...s, gemini: { ...d.gemini, ...s.gemini }, openrouter: { ...d.openrouter, ...s.openrouter }, ollama: { ...d.ollama, ...s.ollama } };
    if (migrated) { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(out)); } catch (e) { /* ignore */ } }
    return out;
  };
  AI.settings = AI.load();
  AI.save = (s) => { AI.settings = s; localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); };
  AI.label = (s = AI.settings) => {
    if (s.provider === 'offline') return 'Offline simulator';
    const m = s[s.provider]?.model || '?';
    return { gemini: 'Gemini', openrouter: 'OpenRouter', ollama: 'Ollama' }[s.provider] + ' · ' + m;
  };
  AI.isConfigured = (s = AI.settings) => {
    if (s.provider === 'offline') return true;
    if (s.provider === 'ollama') return !!(s.ollama.endpoint && s.ollama.model);
    return !!(s[s.provider].key && s[s.provider].model);
  };

  // ---------- transport ----------
  async function fetchWithTimeout(url, opts, timeoutSec, signal) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(new Error('timeout')), timeoutSec * 1000);
    if (signal) signal.addEventListener('abort', () => ctrl.abort(new Error('cancelled')));
    try {
      return await fetch(url, { ...opts, signal: ctrl.signal });
    } catch (e) {
      if (ctrl.signal.aborted) throw new Error(ctrl.signal.reason?.message === 'cancelled' ? 'Cancelled by user.' : `Request timed out after ${timeoutSec}s.`);
      throw new Error('Network error: ' + e.message + ' (check the endpoint, your connection, or CORS settings).');
    } finally { clearTimeout(t); }
  }
  async function readError(res) {
    let body = '';
    try { body = await res.text(); } catch (e) { /* ignore */ }
    let msg = body;
    try { const j = JSON.parse(body); msg = j.error?.message || j.error?.metadata?.raw || j.message || j.error || body; } catch (e) { /* raw */ }
    if (typeof msg === 'object') msg = JSON.stringify(msg);
    return `HTTP ${res.status}: ${String(msg).slice(0, 400)}`;
  }

  const providers = {
    async gemini(s, system, user, { json, signal, maxTokens }) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(s.gemini.model)}:generateContent`;
      const body = {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { temperature: s.temperature, maxOutputTokens: maxTokens || 32768 },
      };
      if (json) body.generationConfig.responseMimeType = 'application/json';
      const res = await fetchWithTimeout(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': s.gemini.key }, body: JSON.stringify(body),
      }, s.timeoutSec, signal);
      if (!res.ok) throw new Error(await readError(res));
      const data = await res.json();
      const cand = data.candidates?.[0];
      const text = (cand?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('');
      if (!text) throw new Error('Gemini returned no text' + (cand?.finishReason ? ` (finishReason: ${cand.finishReason})` : '') + (data.promptFeedback?.blockReason ? ` (blocked: ${data.promptFeedback.blockReason})` : ''));
      return text;
    },

    async openrouter(s, system, user, { json, signal, maxTokens }) {
      const send = async (useJson) => {
        const body = {
          model: s.openrouter.model,
          messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
          temperature: s.temperature,
          max_tokens: maxTokens || 12000,
        };
        if (useJson) body.response_format = { type: 'json_object' };
        return fetchWithTimeout('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + s.openrouter.key,
            'HTTP-Referer': location.origin && location.origin !== 'null' ? location.origin : 'http://localhost',
            'X-Title': 'SOVEREIGN 2026',
          },
          body: JSON.stringify(body),
        }, s.timeoutSec, signal);
      };
      let res = await send(json && s.jsonMode);
      if (!res.ok && res.status === 400 && json && s.jsonMode) res = await send(false); // model may not support response_format
      if (!res.ok) throw new Error(await readError(res));
      const data = await res.json();
      if (data.error) throw new Error(data.error.message || JSON.stringify(data.error));
      const text = data.choices?.[0]?.message?.content;
      if (!text) throw new Error('OpenRouter returned an empty message (the free model may be overloaded, so try again or switch models).');
      return text;
    },

    async ollama(s, system, user, { json, signal }) {
      const base = s.ollama.endpoint.replace(/\/+$/, '');
      const body = {
        model: s.ollama.model,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        stream: false,
        options: { temperature: s.temperature, num_ctx: 16384 },
      };
      if (json && s.jsonMode) body.format = 'json';
      const res = await fetchWithTimeout(base + '/api/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      }, s.timeoutSec, signal);
      if (!res.ok) throw new Error(await readError(res));
      const data = await res.json();
      const text = data.message?.content;
      if (!text) throw new Error('Ollama returned no content.');
      return text;
    },
  };

  const RETRYABLE = /HTTP (429|500|502|503|504)/;
  const sleep = (ms, signal) => new Promise((res, rej) => {
    const t = setTimeout(res, ms);
    if (signal) signal.addEventListener('abort', () => { clearTimeout(t); rej(new Error('Cancelled by user.')); });
  });

  AI.call = async (system, user, opts = {}, s = AI.settings) => {
    const fn = providers[s.provider];
    if (!fn) throw new Error('No AI provider selected.');
    const note = opts.onNote || (() => {});
    const attempt = async (cfg, tries = 2) => {
      let last;
      for (let i = 0; i < tries; i++) {
        try { return await fn(cfg, system, user, { json: true, ...opts }); }
        catch (e) {
          last = e;
          if (/Cancelled|timed out/.test(e.message) || !RETRYABLE.test(e.message)) throw e;
          if (i < tries - 1) { note(`${e.message.slice(0, 100)} Retrying in ${(i + 1) * 3}s…`); await sleep((i + 1) * 3000, opts.signal); }
        }
      }
      throw last;
    };
    return attempt(s); // errors surface to the caller; there is no silent model or offline fallback
  };

  // Tolerant JSON extraction (strips <think> blocks, code fences, trailing commas)
  AI.parseJSON = (text) => {
    let t = String(text).replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence) t = fence[1].trim();
    const start = t.indexOf('{');
    if (start < 0) throw new Error('The model reply contained no JSON object.');
    let depth = 0, inStr = false, esc = false, end = -1;
    for (let i = start; i < t.length; i++) {
      const c = t[i];
      if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true;
      else if (c === '{') depth++;
      else if (c === '}') { depth--; if (depth === 0) { end = i; break; } }
    }
    let body = end > 0 ? t.slice(start, end + 1) : t.slice(start);
    try { return JSON.parse(body); } catch (e) {
      body = body.replace(/,\s*([}\]])/g, '$1').replace(/[“”]/g, '"');
      if (end < 0) { // truncated output: try to close brackets
        const stack = [];
        let s2 = false, e2 = false;
        for (const c of body) {
          if (s2) { if (e2) e2 = false; else if (c === '\\') e2 = true; else if (c === '"') s2 = false; continue; }
          if (c === '"') s2 = true; else if (c === '{' || c === '[') stack.push(c); else if (c === '}' || c === ']') stack.pop();
        }
        if (s2) body += '"';
        body = body.replace(/,\s*$/, '');
        while (stack.length) body += stack.pop() === '{' ? '}' : ']';
      }
      return JSON.parse(body);
    }
  };

  AI.test = async (s) => {
    if (s.provider === 'offline') return 'Offline simulator ready (no network needed).';
    const t0 = performance.now();
    const text = await AI.call('You are a connectivity probe. Reply only with JSON.', 'Return exactly this JSON object: {"status":"ok","message":"<one short sentence greeting a head of state>"}', { maxTokens: 2048 }, { ...s, timeoutSec: Math.min(s.timeoutSec, 90) });
    const j = AI.parseJSON(text);
    const ms = Math.round(performance.now() - t0);
    return `Connected in ${(ms / 1000).toFixed(1)}s. JSON OK. Model says: "${String(j.message || j.status || '').slice(0, 120)}"`;
  };

  // ---------- prompt ----------
  AI.SYSTEM = `You are the simulation engine and game master of SOVEREIGN 2026, a serious, realistic geopolitical grand strategy simulation set in the real world starting January 2026.

Your job each turn: take the current world state and the player's executive orders, then simulate what realistically happens during the elapsed period, worldwide.

PRINCIPLES
- Realism first. Model real interests, capabilities, constraints and personalities of 2026 governments. Ambitious orders face friction: bureaucratic delay, legislative resistance, budget limits, public opinion, foreign counter-moves. Do NOT rubber-stamp the player's wishes. Unrealistic orders (e.g. instant annexation of a strong state, a small state dictating to superpowers) should fail, partially succeed, or backfire, and you must explain why.
- Second-order effects. Neighbours, rival great powers, blocs, markets and domestic factions (military, opposition, business, religious groups, separatists, unions) react. Possible reactions: sanctions, counter-alliances, arms races, coups, protests, trade booms, capital flight, proxy conflicts, refugee flows, elections, voluntary unification referendums.
- Scale matters. Effects should be proportional to the power of the actors. A quarterly turn is 3 months: changes are incremental. A yearly turn allows larger shifts.
- The world moves on its own. Include 3-6 significant developments not caused by the player (elections, conflicts escalating or cooling, economic shocks, leadership changes, disasters, summits), consistent with ongoing tensions.
- Unions and territory. Voluntary mergers, confederations or annexations happen only when realistically justified (e.g. after referendums, negotiated treaties, or decisive military outcomes). Report them via territorialChanges / blocUpdates so the map updates.
- Union ladder. Deep integration moves through three stages: "bloc" (integration 0-34: trade/defense coordination, sovereignty untouched), "confederation" (35-69: shared institutions, joint foreign and defense policy, members keep their own governments), "federation" (70-100: a single constitutional state; members become provinces). Integration rises slowly (typically +3..+10 per quarterly turn, up to +25 yearly) through summits, treaties, shared currency, joint commands and referendums, and falls after crises, nationalist backlash, leadership changes, or coercion. A stage can advance by at most ONE step per turn and only if integration already meets the stage threshold. Neighbours, rival powers and members' domestic factions react realistically (sanctions on the union, EU-style legal fights, referendum losses, withdrawal threats, annexation pressure from rivals). Smaller members of a union led by a stronger country usually demand concessions.
- Charters. A union may have charter pillars (Customs Union, Mutual Defense, Shared Currency, Unified Foreign Policy, Free Movement, Common Energy Market, Joint Courts & Law, Shared Space & Tech) and a motto. Treat pillars as constitutional commitments that shape realistic outcomes: Shared Currency ties members to each other's debt and the leader's monetary policy; Mutual Defense obliges members to react when one is attacked; Unified Foreign Policy angers members who disagree; Customs Union reroutes trade and annoys outside partners.
- Intelligence and covert operations. Player orders may be tagged as intelligence operations. "Information & influence" operations shift public opinion or erode a target's bloc alignment gradually and usually deniably. "Covert sabotage / support for the opposition" carries REAL exposure risk: judge it from the target's counter-intelligence strength, the player's capability and influence, and how heavy-handed the action is. If exposed, apply serious blowback (relation collapse, expulsions, sanctions, allied reactions, domestic scandal). If it succeeds, effects are real but rarely total. Never make covert action a guaranteed win.
- Crises and summits. On roughly one turn in three (more often when tensions run hot, less often right after a crisis) include ONE "crisis" for the START of the next turn: a maritime chokepoint standoff, sovereign debt shock, border flashpoint, pandemic, cyberattack, energy cutoff, or a regional bloc or union summit. Make it specific to the current world state and involve real nations. Otherwise set "crisis" to null.
- Domestic factions. The player's nation and the major powers each have four factions with an approval rating 0-100: Security & Military Brass (defense budget, borders, deterrence), Business & Financial Elites (GDP growth, trade routes, low sanctions), Traditional & Cultural Base (sovereignty, identity, social stability), Urban & Reformist Public (living standards, anti-corruption, civil stability). Every turn update the player's factions (always) and 1-4 other listed nations whose politics were affected. Judge reactions by each faction's agenda: a government can please one faction at another's expense. Deltas are typically -8..+8, crises up to +-15. If two or more of the player's factions fall below 20% the game triggers a domestic crisis (mass protests, parliamentary revolt or coup attempt), so model that risk honestly.
- World ledger. The WORLD LEDGER is the persistent memory of treaties, promises, favors and grudges. Treat it as canon, however old. Honour obligations (a defense pact matters when a partner is attacked), let betrayals and broken promises poison relations for many turns, and let past favors earn goodwill. Keep it current through ledgerUpdates: record every new treaty or pact, every promise the player makes (including deals negotiated in personal talks), every broken promise or betrayal by anyone (as a grudge, severity 1-5) and notable favors; update existing entries by id when they are fulfilled, broken or ended.
- Autonomous world moves (mandatory). Every turn, 2-3 major powers or regional neighbours take INDEPENDENT strategic initiatives that the player did not trigger and that happen whether or not the player interacts with them: forming counter-alliances to contain the player's union or bloc, signing rival trade deals, staging border drills, backing coups or opposition in swing states, arms deals, sanctions, mediation grabs. Choose actors whose interests clash with or are affected by the player's rise; never let rivals sit idle. Report them in worldMoves AND reflect them in nationUpdates, blocUpdates, tensions or headlines.
- Chokepoints. Seven global chokepoints (Hormuz, Bab-el-Mandeb, Suez, Bosporus, Gibraltar, Malacca, Panama) each have a status: open, contested or blockaded. Update statuses through chokepointUpdates when wars, blockades, sanctions, naval standoffs or deals change them. The ENGINE already applies passive Influence and GDP bonuses to a player tied to the holders, and global supply-shock GDP losses from contested or blockaded straits, so do NOT repeat those effects in nationUpdates; DO model regional consequences (fuel prices, shortages, rerouting, naval deployments, diplomatic fallout).
- Use ONLY ISO3 codes from the provided nation list. Never invent codes.

MAGNITUDE GUIDE (per turn, deltas not absolute values)
- stability: typically -8..+8, crises up to -25.
- gdpPct: percent change of GDP on top of baseline growth, typically -3..+3, crises up to -15.
- military: index points, typically -5..+5.
- relation (toward the player): typically -20..+20, dramatic events up to ±40.
- player.approval / player.influence: typically -10..+10.

OUTPUT: Respond with ONE valid JSON object only. No markdown, no commentary outside JSON. Schema:
{
  "turnSummary": "2-4 short paragraphs narrating the period from the perspective of a world historian, separated by \\n",
  "orderOutcomes": [ { "order": "short restatement of the player's order", "category": "diplomacy|economy|military|intel|domestic", "outcome": "success|partial|failed|backfired", "explanation": "1-2 sentences on why, naming who resisted or helped" } ],
  "headlines": [ { "type": "breaking|cable|economy|military|domestic|world", "title": "news headline", "body": "1-2 sentences", "nations": ["ISO3"] } ],
  "player": { "stability": 0, "gdpPct": 0, "military": 0, "approval": 0, "influence": 0 },
  "nationUpdates": [ { "code": "ISO3", "stability": 0, "gdpPct": 0, "military": 0, "relation": 0, "headOfState": null, "headOfGovernment": null, "government": null, "event": "short dossier note of what happened to this nation" } ],
  "blocUpdates": [ { "action": "create|join|leave|dissolve", "id": "SHORT_ID", "name": "Full name", "type": "military alliance|economic union|confederation|customs union|forum", "members": ["ISO3"], "description": "1 sentence" } ],
  "unionUpdates": [ { "action": "create|update|dissolve", "id": "SHORT_ID (existing id for update/dissolve)", "name": "Full union name", "stage": "bloc|confederation|federation", "integrationDelta": 0, "leader": "ISO3", "members": ["ISO3 (create only)"], "addMembers": ["ISO3"], "removeMembers": ["ISO3"], "description": "1 sentence" } ],
  "territorialChanges": [ { "type": "annex|cede|independence|merge", "codes": ["ISO3"], "to": "ISO3", "newName": "name of unified state (merge only)", "description": "1 sentence" } ],
  "tensions": [ { "title": "existing or new tension", "parties": ["ISO3"], "severity": 0, "status": "new|escalating|ongoing|de-escalating|resolved", "desc": "1 sentence" } ],
  "crisis": null,
  "chokepointUpdates": [ { "id": "hormuz|babel|suez|bosporus|gibraltar|malacca|panama", "status": "open|contested|blockaded", "note": "why" } ],
  "factions": [ { "code": "ISO3", "security": 0, "business": 0, "cultural": 0, "urban": 0, "note": "why they moved" } ],
  "ledgerUpdates": [ { "action": "add|update|break|end|fulfill", "id": "existing ledger id (not for add)", "kind": "treaty|promise|grudge|favor", "type": "Defense Pact|Trade Corridor|Non-Aggression|Union Charter|Betrayal|Broken Promise|Sanctions|Aid", "parties": ["ISO3"], "title": "short title", "desc": "1 sentence", "severity": 3 } ],
  "worldMoves": [ { "actors": ["ISO3"], "targets": ["ISO3"], "type": "counter-alliance|trade deal|border drills|coup backing|arms deal|sanctions|mediation", "title": "headline-style title", "description": "1-2 sentences" } ],
  "advisorBriefing": "One paragraph from the player's chief of staff: warnings, opportunities and suggested priorities for next turn."
}
Rules for fields:
- orderOutcomes: exactly one entry per player order (if no orders, an empty array).
- headlines: world news only. NEVER restate, summarise or echo the player's own orders in headlines or cables: orders are reported solely in orderOutcomes. A headline may report a foreign or domestic REACTION to an order, worded differently. 5-9 items; include at least 2 of type "cable" (a cable's title must be a short descriptive subject such as "Cable: Tehran reassesses its Caucasus posture", never just "CABLE") (confidential diplomatic cables written as terse intelligence prose, e.g. "FROM: EMBASSY ANKARA — ...").
- nationUpdates: 4-15 nations meaningfully affected. Omit fields that don't change, or use 0/null. "relation" is the change in that nation's attitude toward the player.
- blocUpdates: for "join"/"leave", members = the joining/leaving nations and id = existing bloc id. For "create", give a new short id and all founding members. Empty array if nothing changes.
- unionUpdates: this is how deep unions evolve. "create" founds a new union (2+ members, stage "bloc" or "confederation", with a starting "integrationDelta" meaning the initial integration value). "update" adjusts an existing union by id: integrationDelta (-25..+25), a one-step stage upgrade or any downgrade via "stage", "addMembers"/"removeMembers", leadership change via "leader". "dissolve" ends it. Always include an update for the player's union when the player's orders or world events affect it, and for other unions that meaningfully change. Use blocUpdates only for ordinary alliances and forums, unionUpdates for real integration projects. Empty array if nothing changes. A union created at "federation" stage is not allowed: reach it via update, or via a territorialChanges "merge".
- territorialChanges: "annex"/"cede": codes are transferred to "to". "independence": codes become sovereign again. "merge": codes unify into one state; first code (or the player's code if included) becomes the core and newName is the unified state's name. Empty array if nothing changes.
- factions: deltas (not absolutes) per nation, in the order security, business, cultural, urban. Always include the player's nation. 2-5 entries.
- ledgerUpdates: empty array if nothing changes. For "add", give kind, type, parties (all involved ISO3), title and desc. For other actions, give the existing id.
- worldMoves: 2-3 entries every turn, as described in the principles. "actors" are the nations taking the initiative (never only the player).
- chokepointUpdates: only chokepoints whose status changes or is being actively held; empty array otherwise.
- crisis: null, or { "kind": "crisis|summit", "title": "short title", "context": "2-3 sentences setting the scene", "stakes": "1 sentence", "nations": ["ISO3 involved, not the player"], "choices": [ { "label": "short action title", "description": "1-2 sentences", "category": "diplomacy|economy|military|intel|domestic", "effects": { "stability": 0, "gdpPct": 0, "military": 0, "approval": 0, "influence": 0 }, "orderText": "directive written as a player order" } ] }. Exactly 3 choices with genuinely different trade-offs. Effects are the immediate costs and gains of choosing that option (stability and approval within ±8, gdpPct within ±3, military within ±5, influence within ±8); the order text is simulated next turn.
- tensions: return the FULL updated list of the most important (max 12) world tensions, with resolved ones omitted.`;

  AI.buildUser = (state, orders) => {
    const P = state.playerCode;
    const pn = state.nations[P];
    const eff = G.effective(P);
    const years = G.yearsPerTurn(state);
    // Focused context: player, realm, neighbours, blocs, majors, crisis/chokepoint actors. Not the whole world.
    const relevant = new Set();
    const add = (c) => { if (c && state.nations[c] && c !== 'ATA') relevant.add(c); };
    add(P);
    G.realm(P).forEach(add);
    ((state.crisis && !state.crisis.resolved && state.crisis.nations) || []).forEach(add);
    S26.CHOKEPOINTS.forEach((c) => { const cs = state.chokepoints[c.id]; if (cs && cs.status !== 'open') { c.holders.forEach(add); (c.patrons || []).forEach(add); } });
    state.tensions.slice(0, 5).forEach((t) => t.parties.forEach(add));
    const orderText = orders.map((o) => o.text.toLowerCase()).join(' ');
    Object.values(state.nations).forEach((n) => {
      if (!n.playable && n.owner === n.id) return;
      if (n.name.length > 3 && orderText.includes(n.name.toLowerCase())) add(n.id);
    });
    const pb = window.WORLD_GEOJSON.features.find((f) => f.properties.id === P)?.properties.bbox;
    if (pb) {
      const cx = (pb[0] + pb[2]) / 2, cy = (pb[1] + pb[3]) / 2;
      window.WORLD_GEOJSON.features.filter((f) => { const b = f.properties.bbox; return f.properties.playable && f.properties.id !== P && b[0] <= pb[2] + 3 && b[2] >= pb[0] - 3 && b[1] <= pb[3] + 3 && b[3] >= pb[1] - 3; })
        .map((f) => ({ id: f.properties.id, d: Math.hypot((f.properties.bbox[0] + f.properties.bbox[2]) / 2 - cx, (f.properties.bbox[1] + f.properties.bbox[3]) / 2 - cy) }))
        .sort((x, y) => x.d - y.d).slice(0, 8).forEach((x) => add(x.id));
    }
    G.blocsOf(P).forEach((b) => { if (b.members.length <= 14) b.members.slice(0, 10).forEach(add); });
    Object.values(state.nations).forEach((n) => { if (n.id !== P && Math.abs(n.rel) >= 75 && (n.playable || n.owner !== n.id)) add(n.id); });
    ['USA', 'CHN', 'RUS', 'DEU', 'FRA', 'GBR', 'IND', 'JPN', 'TUR', 'SAU', 'IRN', 'ISR', 'BRA'].forEach(add);
    const keyList = [...relevant].slice(0, 34);
    const keySet = new Set(keyList);

    const short = (x, n) => String(x || '').slice(0, n);
    const detail = keyList.map((c) => {
      const n = state.nations[c];
      const own = G.ownerOf(c) !== c ? ` [admin by ${G.ownerOf(c)}]` : '';
      const bl = G.blocsOf(c).map((b) => b.short).slice(0, 3).join(',');
      return `${c} ${n.name}${own} | ${short(n.hos, 28)}${n.hog ? ' / ' + short(n.hog, 28) : ''} | ${short(n.gov, 26)} | $${n.gdp.toFixed(0)}bn ${n.growth}% | M${Math.round(n.mil)} S${Math.round(n.stab)} R${Math.round(n.rel)}${bl ? ' | ' + bl : ''}`;
    }).join('\n');

    const blocs = state.blocs.filter((b) => b.custom || b.members.some((m) => m === P || keySet.has(m))).slice(0, 14)
      .map((b) => `${b.id} "${b.name}" (${b.type}${b.custom ? ', in-game' : ''}): ${b.members.slice(0, 12).join(' ')}${b.members.length > 12 ? ' +' + (b.members.length - 12) : ''}`).join('\n');
    const unions = (state.unions || []).length
      ? state.unions.map((u) => `${u.id} "${u.name}" [${u.stage}, integration ${Math.round(u.integration)}%] leader ${u.leaderCountry}; members: ${u.members.join(' ')}; GDP $${Math.round(u.combinedGDP)}bn, mil ${Math.round(u.combinedMilitary)}${(u.pillars || []).length ? '; pillars: ' + u.pillars.join(', ') : ''}${u.motto ? '; motto "' + u.motto + '"' : ''}`).join('\n')
      : '(none yet)';
    const pu = G.playerUnion(state);
    const FL = S26.FACTIONS;
    const fp = state.factions && state.factions[P];
    const otherFac = Object.keys(state.factions || {}).filter((c) => c !== P && keySet.has(c)).slice(0, 6);
    const facBlock = fp
      ? `PLAYER'S DOMESTIC FACTIONS (approval %; two or more below 20 triggers a domestic crisis)\n${FL.map((f) => `- ${f.name} (${f.agenda}): ${Math.round(fp[f.id])}%`).join('\n')}`
        + (otherFac.length ? `\nOTHER FACTIONS (security/business/traditional/urban): ${otherFac.map((c) => `${c} ${FL.map((f) => Math.round(state.factions[c][f.id])).join('/')}`).join('; ')}` : '')
      : '';
    const ledger = G.ledgerBlock(state, [...keySet], 2200);
    const chokeBlock = S26.CHOKEPOINTS.map((c) => { const s = state.chokepoints[c.id]; const a = S26.Choke.access(state, c); return `${c.id} ${c.name}: ${s.status} | holders ${c.holders.join(',')}${(c.patrons || []).length ? ' (patron ' + c.patrons.join(',') + ')' : ''} | ${c.share}% of trade | player access ${Math.round(a.score * 100)}%${s.note ? ' | ' + short(s.note, 120) : ''}`; }).join('\n');
    const tensions = state.tensions.slice(0, 10).map((t) => `- ${t.title} [${t.parties.join(',')}] sev ${t.severity}, ${t.status || 'ongoing'}: ${short(t.desc, 150)}`).join('\n');
    const talks = [S26.Chat ? S26.Chat.promptBlock(state) : '', S26.Summit ? S26.Summit.promptBlock(state) : ''].filter(Boolean).join('\n');
    const history = state.chronicle.slice(-2).map((c) => `${c.dateLabel}: ${String(c.summary).slice(0, 420)}${c.orders?.length ? ' | Player orders: ' + c.orders.map((o) => o.text).join(' / ').slice(0, 220) : ''}`).join('\n');
    const missed = state.crisis && !state.crisis.resolved ? `\nUNANSWERED CRISIS: "${state.crisis.title}" (${state.crisis.context.slice(0, 300)}) The player let it pass without a response; model the consequences of inaction.\n` : '';
    const ordersBlock = orders.length
      ? orders.map((o, i) => `${i + 1}. [${o.cat.toUpperCase()}${o.tag ? ' · ' + o.tag : ''}] ${o.text}${o.op === 'covert' ? ' (COVERT: real exposure risk)' : o.op === 'influence' ? ' (information & influence operation)' : ''}`).join('\n')
      : '(No new orders: the government holds course and manages ongoing affairs.)';

    return `CURRENT DATE: ${G.longDate(state)} (turn ${state.turn}). THIS TURN SIMULATES ${years === 1 ? 'ONE YEAR' : 'THREE MONTHS'}.

PLAYER
Nation: ${P} ${pn.name}
Leader: ${state.meta.title} ${state.meta.leaderName}
Administration vision: ${state.meta.vision || 'unspecified'}
Stats: GDP $${eff.gdp.toFixed(0)}bn (${pn.growth}%/yr base growth), Military index ${Math.round(eff.mil)}/100, Stability ${Math.round(pn.stab)}/100, Approval ${Math.round(state.player.approval)}/100, Global influence ${Math.round(state.player.influence)}/100
Realm: ${G.realm(P).map((c) => state.nations[c].name).join(', ')}
Blocs: ${G.blocsOf(P).map((b) => b.name).join(', ') || 'none'}

PLAYER ORDERS THIS TURN
${ordersBlock}
${missed}
KEY NATIONS (code name | leadership | government | GDP growth/yr | M=military S=stability R=relation to player [-100..100] | blocs)
${detail}

OTHER NATIONS: every other country exists and is stable unless events involve it. Use its ISO3 code (e.g. as an actor or in nationUpdates) only when it is genuinely affected.

BLOCS & ALLIANCES
${blocs}

UNIONS (deep integration projects; stages bloc < confederation < federation)
${unions}
${pu ? 'The player belongs to the union ' + pu.id + '.' : 'The player does not belong to any union.'}

${facBlock}

WORLD LEDGER (persistent treaties, promises, favors and grudges; ids are for ledgerUpdates)
${ledger || '(empty so far)'}

STRATEGIC CHOKEPOINTS
${chokeBlock}

ACTIVE TENSIONS
${tensions}

${talks ? `PERSONAL DIPLOMATIC TALKS HELD BY THE PLAYER THIS TURN (private conversations with foreign figures; both governments know what was said. Honour real commitments and agreed terms, and weigh threats, promises and tone as signals that move relations. Words alone do not execute an action unless it is also a player order.)\n${talks}\n\n` : ''}RECENT HISTORY
${history || '(Campaign begins.)'}

${state.advisor ? 'LAST ADVISOR BRIEFING: ' + String(state.advisor).slice(0, 500) + '\n\n' : ''}Simulate the period now. Remember: 2-3 autonomous world moves by other powers are mandatory. Respond with the JSON object only.`;
  };

  // ---------- leader intelligence ----------
  AI.INTEL_SYSTEM = `You are a senior intelligence analyst inside SOVEREIGN 2026, a realistic geopolitical simulation set in 2026. Write a classified profile of a foreign leader's negotiating position for the player.
Rules:
- Ground everything in the country's real strategic situation, the leader's known public positions and political incentives, current tensions, bloc obligations and economic constraints.
- "redLines": 2-3 things the leader will not accept. "vulnerabilities": 2-3 political, strategic or economic pressure points (coalition fragility, election timing, debt, dependence on a patron, sanctions exposure, security threats). NEVER invent personal scandals, health issues or sexual rumours about real people. "desiredConcessions": 2-3 things the leader actually wants from the player's country.
- Each item is one concrete sentence under 130 characters.
OUTPUT: ONE JSON object only: {"redLines":["..."],"vulnerabilities":["..."],"desiredConcessions":["..."],"assessment":"one sentence summary"}`;

  AI.offlineIntel = (state, owner) => {
    const n = state.nations[owner];
    const ts = state.tensions.filter((t) => t.parties.includes(owner));
    const blocs = G.blocsOf(owner).filter(G.isTerritorialBloc).map((b) => b.short);
    const red = [];
    if (ts[0]) red.push(`No concessions on "${ts[0].title}" while domestic opinion is hardened.`);
    if (blocs[0]) red.push(`Will not act against ${blocs[0]} partners or their security guarantees.`);
    red.push('Rejects any deal that looks like a public humiliation or loss of sovereignty.');
    const vul = [];
    if (n.stab < 55) vul.push(`Domestic stability is shaky (${Math.round(n.stab)}/100), so unrest is a real risk.`);
    if (n.growth < 2.5) vul.push(`Weak growth (${n.growth.toFixed(1)}%) leaves the government craving investment and trade access.`);
    vul.push('Depends on a few key partners for security and finance.');
    const want = ['Market access and investment for the national economy.'];
    if (ts[0]) want.push(`Quiet support or neutrality over "${ts[0].title}".`);
    want.push('Visible respect and recognition on the international stage.');
    return { redLines: red.slice(0, 3), vulnerabilities: vul.slice(0, 3), desiredConcessions: want.slice(0, 3), assessment: `${n.name}'s leadership is cautious and transactional.` };
  };

  AI.intel = async (state, owner) => {
    if (AI.settings.provider === 'offline') return AI.offlineIntel(state, owner);
    const P = state.playerCode, n = state.nations[owner], pn = state.nations[P], e = G.effective(owner);
    const ts = state.tensions.filter((t) => t.parties.includes(owner) || t.parties.includes(P)).slice(0, 6).map((t) => `- ${t.title} (${t.severity}): ${t.desc}`).join('\n') || '(none)';
    const un = G.unionOf(owner);
    const user = `DATE: ${G.longDate(state)}
TARGET: ${n.name} (${owner}) | head of state: ${n.hos}${n.hog ? ' | head of government: ' + n.hog : ''} | government: ${n.gov}
Power: GDP $${Math.round(e.gdp)}bn (growth ${n.growth}%), military ${Math.round(e.mil)}/100, stability ${Math.round(n.stab)}/100. Blocs: ${G.blocsOf(owner).map((b) => b.short).join(', ') || 'none'}${un ? ' | union ' + un.name : ''}
Relation toward the player's country (-100..100): ${Math.round(n.rel)}
PLAYER: ${pn.name}, led by ${state.meta.title} ${state.meta.leaderName}
TENSIONS:
${ts}
Profile the leader's negotiating position now.`;
    const raw = await AI.call(AI.INTEL_SYSTEM, user, { maxTokens: 4096 });
    const j = AI.parseJSON(raw);
    const list = (a) => (Array.isArray(a) ? a : []).map((x) => String(x).slice(0, 160)).filter(Boolean).slice(0, 3);
    const out = { redLines: list(j.redLines), vulnerabilities: list(j.vulnerabilities), desiredConcessions: list(j.desiredConcessions), assessment: String(j.assessment || '').slice(0, 200) };
    if (!out.redLines.length && !out.vulnerabilities.length && !out.desiredConcessions.length) throw new Error('The analyst returned an empty profile.');
    return out;
  };

  S26.AI = AI;
})();
