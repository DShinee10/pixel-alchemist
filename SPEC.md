# Pixel Alchemist — Project Specification (`SPEC.md`)

> Single source of truth for the game rules, architecture and module contracts.

## 1. Overview
**Pixel Alchemist** is a 2D pixel-art web board game inspired by **Splendor** mechanics, re-themed as a cozy fantasy alchemy workshop.
- **Tech Stack:** Pure zero-build **HTML5 + Vanilla JS ES Modules (`type="module"`) + HTML5 Pixel Canvas (`image-rendering: pixelated`) + CSS Pixel Art + Web Audio 8-bit SFX**.
- **Why zero-build:** Runs directly via any static HTTP server (`python -m http.server`) and deploys cleanly to **GitHub Pages** with zero build dependencies.
- **Language:** Vietnamese UI (with clean English code identifiers/comments).

## 2. Game Rules (Full 2-Player Splendor Mechanics)
### Ingredients (Tokens)
5 elemental ingredients (4 each in 2-player mode) + 5 Gold Wilds:
- `R` — **Hỏa Tinh** (Fire Ember, `#ef4444`)
- `B` — **Giọt Sương** (Aqua Dew, `#3b82f6`)
- `G` — **Thảo Dược** (Forest Herb, `#22c55e`)
- `W` — **Bụi Trăng** (Moon Dust, `#e2e8f0`)
- `P` — **Đá Cổ** (Arcane Crystal, `#a855f7`)
- `Y` — **Tinh Chất Vàng** (Gold Wild, `#facc15`, 5 tokens) — substitutes for any missing ingredient color when crafting.

### Cards & Board
- **3 Recipe Tiers:**
  - Tier 1 (Cấp 1): 24 cards (0–1 pts, low cost)
  - Tier 2 (Cấp 2): 18 cards (1–3 pts, medium cost)
  - Tier 3 (Cấp 3): 12 cards (3–5 pts, high cost)
  - 4 face-up cards per tier on the market (auto-refilled from tier deck).
- **Patrons (Bậc Thầy Giả Kim — Nobles):**
  - Pool of 6 unique Patrons, 3 randomly revealed per match.
  - Each Patron grants **+3 Prestige Points** automatically at end of turn when a player's **permanent card bonuses** meet the Patron's requirements (max 1 Patron visit per turn).

### Turn Actions (Pick 1 per turn)
1. **Take 3 Different Ingredients:** Pick 3 distinct non-Gold colors that have ≥ 1 in the bank (or fewer if fewer than 3 colors remain in the bank).
2. **Take 2 Same Ingredients:** Pick 2 of a single non-Gold color ONLY if the bank has ≥ 4 of that color.
3. **Reserve a Recipe:** Reserve 1 face-up market card OR draw blind from a tier deck (max **3 reserved cards** per player). Also gain **1 Gold Wild (`Y`)** if available in the bank.
4. **Craft (Buy) a Recipe:** Pay the effective cost of a face-up market card OR one of your reserved cards.
   - `effectiveCost[color] = Math.max(0, card.cost[color] - player.bonuses[color])`
   - Any shortfall across colors can be covered by player's Gold Wild (`Y`) tokens.
   - Paid tokens return to the bank; player gains `card.points` and `+1` permanent bonus in `card.bonus`.

### End-of-Turn Rules
- **10-Token Hand Limit:** If a player ends their turn with `> 10` total tokens (including Gold), they MUST return excess tokens to the bank until they hold `10` (`state.phase === 'DISCARD_TOKENS'`).
- **Patron Visit:** Automatically award at most 1 eligible Patron (+3 pts).
- **Final Round & Victory:** When any player reaches **≥ 15 Prestige Points**, set `finalRoundTriggered = true`. Play continues until Player 2 finishes their equal turn. Winner = highest points; tiebreaker = fewest crafted cards; if still tied = draw.

## 3. Game Modes
1. **Solo vs Bot AI:**
   - `apprentice` (*Tập Sự*): Fast greedy heuristic.
   - `archmage` (*Đại Pháp Sư*): Lookahead scoring targeting Patrons, engine building, and smart Reserve blocking when opponent is close to buying a high-value card.
2. **Pass & Play (2P Local):** Two humans on one device with a clean privacy handoff overlay between turns (hiding blind-reserved cards if needed).

### Optional layers (both modes)
- **World Events (*Sự kiện*):** Toggleable, on by default. At the start of every 4th round one of 7 announced events rearranges the table (tokens, market cards or Patrons). Events never change the rules in Section 2, never run in the final round, and always conserve tokens, cards and the 10-token hand limit. With events off the game is exactly the Section 2 rules.
- **Achievements (*Thành tựu*):** 12 badges stored in `localStorage`, earned by the human in bot games only.

## 4. Architecture & File Layout
```text
D:\pixel-alchemist\
├── SPEC.md                 # Shared spec (this file)
├── index.html              # Main app entry
├── styles/
│   └── pixel.css           # Crisp retro 2D pixel styling & animations
├── src/
│   ├── data/
│   │   ├── cards.js        # Balanced 54 recipe cards + 6 Patrons + gem metadata
│   │   └── achievements.js # Achievement definitions + pure per-game tracking
│   ├── engine/
│   │   ├── gameEngine.js   # Pure immutable-friendly Splendor rules engine
│   │   └── events.js       # Optional World Events (pure, seeded)
│   ├── ai/
│   │   └── botAI.js        # 2-level Bot AI (apprentice + archmage)
│   ├── render/
│   │   ├── pixelSprites.js # Procedural 16x16 / 24x24 crisp pixel art canvas sprites
│   │   ├── cauldron.js     # Animated header cauldron
│   │   └── fx.js           # Flying tokens + particle bursts overlay
│   ├── audio/
│   │   └── sfx.js          # Web Audio API 8-bit chiptune sound effects
│   └── ui/
│       └── app.js          # Main UI controller, modals, animations, local stats
└── tests/
    └── test_suite.html     # Browser-runnable unit tests for engine & AI
```

## 5. Module Contracts (STRICT — Do Not Break)
- `src/data/cards.js` exports: `GEM_COLORS` (`['R','B','G','W','P']`), `ALL_TOKENS` (`['R','B','G','W','P','Y']`), `GEM_META`, `TIER1_CARDS`, `TIER2_CARDS`, `TIER3_CARDS`, `PATRONS`.
- `src/engine/gameEngine.js` exports:
  - `createInitialState({ mode, difficulty, playerNames, seed })`
  - `getEffectivePayment(player, card)` -> `{ canAfford, pay: {R,B,G,W,P,Y}, goldNeeded }`
  - `getLegalActions(state)` -> list of legal moves
  - `applyAction(state, action)` -> `{ ok, state, events, error }`
  - `getTotalTokens(tokensObj)`
  - Action shapes:
    - `{ type: 'TAKE_DIFFERENT', colors: ['R','B','G'] }`
    - `{ type: 'TAKE_SAME', color: 'R' }`
    - `{ type: 'RESERVE_MARKET', tier: 1|2|3, index: 0..3 }`
    - `{ type: 'RESERVE_DECK', tier: 1|2|3 }`
    - `{ type: 'CRAFT_MARKET', tier: 1|2|3, index: 0..3 }`
    - `{ type: 'CRAFT_RESERVED', index: 0..2 }`
    - `{ type: 'DISCARD_TOKENS', tokens: { R: 1, ... } }`
- `src/ai/botAI.js` exports:
  - `chooseBotAction(state, difficulty = 'archmage')` -> valid action accepted by `applyAction` (including `DISCARD_TOKENS` when `state.phase === 'DISCARD_TOKENS'`).
- `src/engine/events.js` exports (optional layer; `gameEngine.js` and `botAI.js` do not know about it):
  - `GAME_EVENTS`, `EVENT_INTERVAL`, `TAX_THRESHOLD`, `isEventRound(turnNumber)`
  - `getScheduledEvent(seed, round)` -> `{ event, round, tier, forecast }`
  - `getUpcomingEvent(seed, turnNumber)` -> the same plus `roundsLeft`
  - `applyScheduledEvent(state)` -> `{ state, event, moves: [{ color, from, to }], summary }`, where `from`/`to` is `'bank'` or a player index. Call it once, when a new event round starts in the `ACTION` phase.
- `src/data/achievements.js` exports: `ACHIEVEMENTS`, `createGameRecord(seenEvents)`, `recordEvents(record, state, events)`, `recordWorldEvent(record, eventId)`, `getEarnedAchievements(record, state)` -> ids.
