# SOVEREIGN 2026

A browser-based geopolitical grand strategy game set in the real world of 2026. You run any nation and issue free-form executive orders. Each turn, an AI model you supply simulates how the world reacts. It is plain HTML/CSS/JS with no build step.

## Run it

```powershell
cd D:\Main\vsc\soverign-2026
python -m http.server 8080
```
Then open http://localhost:8080.

You can also double-click `index.html`, since the map data is bundled as a script and doesn't need fetching. A local server is still the more reliable option, particularly for Ollama.

## AI engine (gear icon, top right)

| Provider | What you need |
|---|---|
| **Google Gemini** (free tier) | A key from https://aistudio.google.com/apikey · model `gemini-4-hydrogen` (default, deep reasoning), `gemini-3.8-flash` (faster) or `gemini-3.5-flash-lite` (high quota) |
| **OpenRouter** | A key from https://openrouter.ai/keys · any `:free` model, e.g. `deepseek/deepseek-r1:free` |
| **Local Ollama** | `$env:OLLAMA_ORIGINS="*"; ollama serve`, then `ollama pull qwen2.5:14b` |
| **Offline** | Nothing. A built-in rule-based simulator for trying out the interface |

Click **Test Connection** before you play. API keys are stored only in your browser's `localStorage`.

## Default API key
To preload your own Gemini key, copy `js/local-config.example.js` to `js/local-config.js` and fill it in. That file is gitignored, so the key is never committed. A key saved in Settings takes priority.

## Unions
The **Union** tab tracks deep integration in three stages: Bloc (0-34%), Confederation (35-69%) and Federation (70%+). The AI reports changes in `unionUpdates`. A stage can advance by one step per turn and only once the integration threshold is met. Federation-stage members are drawn with dashed internal borders under one union name.

## Leader chat
In any nation's Dossier, press **Speak with Leader** (or pick a minister) to open a 1-on-1 chat. The figure replies in character, a Trust meter (-10 to +10) tracks their attitude, and once a head of state or government agrees concrete terms you can press **Send Negotiated Deal to Orders**. Talks held this turn are also sent to the turn simulation, and the trust you build nudges that nation's relations when the turn resolves.

## Calendar, charters, crises and covert ops
- **Calendar:** exact dates (Jan 1, 2026). Time only moves when you press Execute Turn, then the calendar rolls forward while the turn's headlines appear. Click to skip.
- **Flag & Charter:** in the Union tab, press Edit Flag & Charter (it also opens automatically when your union forms or advances a stage). Name, motto, flag, map color and 2-3 pillars are sent to the AI each turn.
- **Crises & summits:** now and then a crisis or emergency summit appears at the start of a turn, with three responses and a Message Involved Leaders shortcut. Pick "Decide later" to negotiate first; the card stays in the Command tab.
- **Intelligence & Covert Ops:** in a foreign Dossier. Intel (10 Influence) fills the chat header with the leader's red lines, vulnerabilities and wants. Influence ops (15) and covert ops (25) are queued as orders; removing one refunds the Influence.

## Factions, ledger and rival moves
- **Domestic factions:** your nation and 13 major powers have four factions (Security, Business, Traditional, Urban) with approval ratings. Bars appear in the Command tab and Dossier. If two of yours fall below 20% a domestic crisis (protests, parliamentary revolt or coup attempt) forces a concession or crackdown; ignoring it costs stability.
- **Ledger:** treaties, promises (including deals from leader chats), favors and grudges are saved in `worldLedger` and sent to both the turn prompt and every leader chat. They are listed in the World tab and under "Shared History" in a Dossier.
- **Rival moves:** every turn 2-3 powers act on their own initiative (counter-alliances, rival deals, drills, backing coups). They appear in the report and the chronicle.

## Summits, chokepoints and history
- **Summit room:** press Convene Regional Summit in the Union tab or a Dossier. Pick 2-4 leaders and an agenda. Each round the leaders answer you and each other, with a live Sign / Hesitant / Reject stance, until you call a vote. A treaty needs at least two signers; it goes into the ledger and your orders. One round costs one AI request.
- **Chokepoints overlay:** the fourth map toggle shows Hormuz, Bab-el-Mandeb, Suez, Bosporus, Gibraltar, Malacca and Panama with an Open / Contested / Blockaded status. Being tied to the holding states gives small passive Influence and GDP bonuses; contested or blockaded straits cause global supply shocks. Click a marker for access and quick orders.
- **History:** the top-bar History button opens yearly chapters built from the campaign timeline, and a Generate Full Historical Retrospective button that asks the AI for a Wikipedia-style article.

## Gemini models
The default is `gemini-3.8-flash`. Saved settings with any older model name are migrated to it on startup. If a call fails (429, 5xx, bad JSON) the game retries transient errors, then shows the exact error with **Retry** and **Switch Model** buttons. It never silently falls back to the offline simulator; that only runs when you pick Offline in Settings.

## Files

```
index.html          layout & modals
css/style.css       war-room theme
data/world.js       Natural Earth 1:50m borders (generated by tools/build-geo.js)
js/data.js          2026 baseline: leaders, stats, blocs, rivalries, tensions, order templates
js/state.js         campaign creation, sovereignty/realm logic, save/load/export/import
js/map.js           Leaflet map + 3 overlays + legend
js/ai.js            Gemini / OpenRouter / Ollama adapters, prompt builder, tolerant JSON parser
js/engine.js        turn resolution, validation & clamping, offline simulator
js/ui.js            top bar, dossier, command console, chronicle, modals
js/chat.js          1-on-1 leader chat drawer and deal handoff
js/flags.js         union flag SVG generator
js/extras.js        calendar roll, charter designer, crises, intel and covert ops, factions, ledger views
js/chokepoints.js   chokepoint data, status, bonuses and map overlay
js/summit.js        multi-leader summit room
js/history.js       yearly chapters and the AI retrospective
vendor/leaflet/     Leaflet 1.9.4
```

## Notes
- Baseline data reflects the world as of **1 January 2026** and is approximate. Edit the table in `js/data.js` to change it.
- **Undo Turn** keeps one level of history. For alternate timelines, **Export** a campaign and **Import** it later as a branch.
- Mergers ("merge" territorial changes) create a single state on the map. The core nation is renamed and absorbs the others, and their stats add up in the realm totals.
