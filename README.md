# 🧪 Pixel Alchemist — 2D Pixel Board Game

> A cozy 2D pixel-art web board game inspired by **Splendor (2-Player Rules)**, re-themed as a fantasy alchemy workshop. Zero build step — pure HTML5, ES Modules, procedural 2D Pixel Canvas sprites, and 8-bit Web Audio SFX.

## 🎮 [Play online](https://dshinee10.github.io/pixel-alchemist/)
Runs in any modern browser on desktop or mobile, nothing to install.

[![Pixel Alchemist Gameplay](./docs/screenshot.jpg)](https://dshinee10.github.io/pixel-alchemist/)

## ✨ Features
- **Full 2-Player Splendor Mechanics:**
  - **5 Elemental Ingredients** (*Hỏa Tinh, Giọt Sương, Thảo Dược, Bụi Trăng, Đá Cổ* — 4 each) + **5 Gold Wilds** (*Tinh Chất Vàng*).
  - **54 Balanced Alchemy Recipes** across 3 tiers (24 Tier 1, 18 Tier 2, 12 Tier 3) + **6 Alchemist Patrons** (+3 Prestige Points each).
  - All 4 actions: **Take 3 Different**, **Take 2 Same (bank ≥ 4)**, **Reserve Market or Blind Deck (max 3 + Gold Wild)**, and **Craft** with permanent discounts & Gold Wild substitution.
  - Strict **10-token hand limit** discard modal, automatic Patron visits, **Final Round** at ≥ 15 Prestige Points, and fewest-crafted-cards tiebreaker.
- **2 Game Modes:**
  - 🤖 **Solo vs Bot AI:** *Tập Sự* (Greedy) & *Đại Pháp Sư* (Strategic lookahead, Patron synergy, Gold-preserving discards, and 1-turn opponent threat Reserve blocking — beats *Tập Sự* 5/5 in automated tests).
  - 👥 **Pass & Play (2P Local):** Two players on one device with a clean turn-handoff overlay.
- **World Events (optional):** every 4 rounds one of 7 announced events shakes up the table; switch them off for the original rules.
- **12 Achievements** to unlock in bot games, saved in the browser.
- **Retro 2D Pixel Presentation:** Procedural crisp `image-rendering: pixelated` sprites and procedural 8-bit chiptune Web Audio SFX (zero external assets).

## 🚀 Run Locally
No `npm` or build tools needed — serve directly with Python (or any static server):

```bash
python -m http.server 8765
```
Then open:
- Game: `http://localhost:8765/index.html`
- Automated Test Suite (11 tests, including 30 full Bot-vs-Bot matches): `http://localhost:8765/tests/test_suite.html`

## 📂 Structure
```text
pixel-alchemist/
├── index.html
├── styles/pixel.css
├── src/
│   ├── data/cards.js          # 54 alchemy recipes + 6 Patrons
│   ├── engine/gameEngine.js   # Pure 2P Splendor rules engine
│   ├── ai/botAI.js            # Apprentice & Archmage Bot AI
│   ├── render/pixelSprites.js # Procedural 2D pixel sprite generator
│   ├── audio/sfx.js           # Procedural 8-bit Web Audio SFX
│   └── ui/app.js              # Game UI controller & Pass & Play handoff
├── tests/test_suite.html      # Browser-runnable unit & Bot-vs-Bot test suite
└── docs/screenshot.jpg
```
