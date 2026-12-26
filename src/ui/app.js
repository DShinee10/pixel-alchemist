/**
 * Pixel Alchemist — Main Interactive UI Controller.
 * Connects gameEngine, botAI, pixelSprites, and RetroSFX.
 */

import { GEM_COLORS, ALL_TOKENS, GEM_META } from '../data/cards.js';
import {
  ACHIEVEMENTS,
  createGameRecord,
  recordEvents,
  recordWorldEvent,
  getEarnedAchievements
} from '../data/achievements.js';
import {
  createInitialState,
  getEffectivePayment,
  applyAction,
  getLegalActions,
  getTotalTokens,
  MAX_TOKENS_IN_HAND,
  MAX_RESERVED_CARDS
} from '../engine/gameEngine.js';
import {
  EVENT_INTERVAL,
  isEventRound,
  getScheduledEvent,
  getUpcomingEvent,
  applyScheduledEvent
} from '../engine/events.js';
import { chooseBotAction } from '../ai/botAI.js';
import { getGemSprite, getRecipeSprite, getPatronSprite, getCardFrameSprite, getIconSprite } from '../render/pixelSprites.js';
import { createCauldron } from '../render/cauldron.js';
import { createFx, centerOf } from '../render/fx.js';
import { sfx, music } from '../audio/sfx.js';

const STATS_KEY = 'pixel_alchemist_stats_v1';
const MUSIC_KEY = 'pixel_alchemist_music_v1';
const EVENTS_KEY = 'pixel_alchemist_events_v1';
const PROFILE_KEY = 'pixel_alchemist_achievements_v1';
const HINTS_PER_PLAYER = 3;
const HIGH_POINT_CRAFT = 3;
const BOT_THINK_MS = 650;
const EVENT_BANNER_MS = 2600;
const SHIMMER_MS = 6000; // keep in sync with the tier-3 shimmer in pixel.css

let state = null;
let pickedColors = []; // e.g. ['R', 'B', 'G'] or ['R', 'R']
let discardSelection = { R: 0, B: 0, G: 0, W: 0, P: 0, Y: 0 };
let logs = [];
let botBusy = false;
let pendingHandoff = false;
let hintsLeft = [HINTS_PER_PLAYER, HINTS_PER_PLAYER];
let activeHint = null; // recommended action currently highlighted on the board
let eventsOn = readSetting(EVENTS_KEY) !== 'off'; // World Events are on by default
let eventPending = false; // a World Event is about to resolve; input is locked
let gameRecord = createGameRecord(); // facts about this game, for achievements
let profile = loadProfile(); // { unlocked: { id: ISO date }, seenEvents: [id] }
let overlaysHeld = false; // keeps modals closed until flying tokens have landed
let shownMarketIds = {}; // last rendered card per market slot, to deal in new ones
const inflight = new Map(); // 'bank:R' | '0:R' | '1:R' -> tokens still in the air
const gameTimers = new Set(); // pending timeouts that must die with the current game

const els = {
  cauldron: document.getElementById('cauldron'),
  modeSelect: document.getElementById('mode-select'),
  btnSfx: document.getElementById('btn-sfx'),
  btnMusic: document.getElementById('btn-music'),
  btnHint: document.getElementById('btn-hint'),
  btnRules: document.getElementById('btn-rules'),
  btnNewGame: document.getElementById('btn-new-game'),
  turnBadge: document.getElementById('turn-badge'),
  finalRoundBadge: document.getElementById('final-round-badge'),
  turnHint: document.getElementById('turn-hint'),
  btnAchievements: document.getElementById('btn-achievements'),
  btnEvents: document.getElementById('btn-events'),
  eventForecast: document.getElementById('event-forecast'),
  eventBanner: document.getElementById('event-banner'),
  achievementsModal: document.getElementById('achievements-modal'),
  achievementsTitle: document.getElementById('achievements-title'),
  achievementsStats: document.getElementById('achievements-stats'),
  achievementsGrid: document.getElementById('achievements-grid'),
  btnCloseAchievements: document.getElementById('btn-close-achievements'),
  playersContainer: document.getElementById('players-container'),
  patronsContainer: document.getElementById('patrons-container'),
  bankContainer: document.getElementById('bank-container'),
  pickedReadout: document.getElementById('picked-readout'),
  btnClearPick: document.getElementById('btn-clear-pick'),
  btnConfirmTake: document.getElementById('btn-confirm-take'),
  marketContainer: document.getElementById('market-container'),
  logContainer: document.getElementById('log-container'),
  discardModal: document.getElementById('discard-modal'),
  discardDesc: document.getElementById('discard-desc'),
  discardGrid: document.getElementById('discard-grid'),
  btnConfirmDiscard: document.getElementById('btn-confirm-discard'),
  handoffModal: document.getElementById('handoff-modal'),
  handoffTitle: document.getElementById('handoff-title'),
  handoffDesc: document.getElementById('handoff-desc'),
  btnHandoffReady: document.getElementById('btn-handoff-ready'),
  rulesModal: document.getElementById('rules-modal'),
  btnCloseRules: document.getElementById('btn-close-rules'),
  victoryModal: document.getElementById('victory-modal'),
  victoryEmoji: document.getElementById('victory-emoji'),
  victoryTitle: document.getElementById('victory-title'),
  victorySummary: document.getElementById('victory-summary'),
  victoryStats: document.getElementById('victory-stats'),
  btnPlayAgain: document.getElementById('btn-play-again'),
  toastStack: document.getElementById('toast-stack')
};

const fx = createFx();
const cauldron = createCauldron(els.cauldron);

/** setTimeout that is cancelled automatically when a new game starts. */
function later(ms, fn) {
  const id = setTimeout(() => {
    gameTimers.delete(id);
    fn();
  }, ms);
  gameTimers.add(id);
}

function readSetting(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeSetting(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

function loadStats() {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    return raw ? JSON.parse(raw) : { wins: 0, games: 0 };
  } catch {
    return { wins: 0, games: 0 };
  }
}

function recordGameResult(didHumanWin) {
  if (state.mode !== 'bot') return;
  const st = loadStats();
  st.games += 1;
  if (didHumanWin) st.wins += 1;
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(st));
  } catch {}
  renderAchievementsButton();
}

function describeStats() {
  const st = loadStats();
  return `Đấu Bot: ${st.wins} thắng / ${st.games} ván`;
}

// =========================================================================
// ACHIEVEMENTS (bot games only)
// =========================================================================
function loadProfile() {
  try {
    const saved = JSON.parse(readSetting(PROFILE_KEY)) || {};
    return {
      unlocked: saved.unlocked && typeof saved.unlocked === 'object' ? saved.unlocked : {},
      seenEvents: Array.isArray(saved.seenEvents) ? saved.seenEvents : []
    };
  } catch {
    return { unlocked: {}, seenEvents: [] };
  }
}

function saveProfile() {
  writeSetting(PROFILE_KEY, JSON.stringify(profile));
}

/** Unlock whatever the current game has just earned and announce it. */
function checkAchievements() {
  const earned = getEarnedAchievements(gameRecord, state);
  const fresh = ACHIEVEMENTS.filter(a => earned.includes(a.id) && !profile.unlocked[a.id]);
  if (fresh.length === 0) return;
  for (const a of fresh) profile.unlocked[a.id] = new Date().toISOString();
  saveProfile();
  renderAchievementsButton();
  // Plain setTimeout: the announcement should survive a quick "Ván mới"
  setTimeout(() => {
    sfx.achievement();
    fresh.forEach(showAchievementToast);
  }, fx.remaining() + 500);
}

function countUnlocked() {
  return ACHIEVEMENTS.filter(a => profile.unlocked[a.id]).length;
}

function renderAchievementsButton() {
  els.btnAchievements.textContent = `🏆 Thành tựu ${countUnlocked()}/${ACHIEVEMENTS.length}`;
  els.btnAchievements.title = describeStats();
}

function showAchievementToast({ name, desc, icon }) {
  const el = document.createElement('div');
  el.className = 'toast achievement-toast';
  el.innerHTML = `
    <img class="pixelated" src="${getIconSprite(icon)}" alt="" />
    <div>
      <div class="achievement-label">Mở khóa thành tựu!</div>
      <div>${name}</div>
      <div class="achievement-desc">${desc}</div>
    </div>
  `;
  els.toastStack.appendChild(el);
  setTimeout(() => el.remove(), 5200);
}

function renderAchievementsModal() {
  els.achievementsTitle.textContent = `🏆 Thành tựu (${countUnlocked()}/${ACHIEVEMENTS.length})`;
  els.achievementsStats.textContent = `${describeStats()}. Thành tựu chỉ tính khi đấu Bot.`;
  els.achievementsGrid.innerHTML = ACHIEVEMENTS.map(a => {
    const date = profile.unlocked[a.id];
    const status = date
      ? `✔ ${new Date(date).toLocaleDateString('vi-VN')}`
      : a.progress ? `Tiến độ ${a.progress(profile)}` : '🔒 Chưa mở';
    return `
      <li class="achievement ${date ? 'unlocked' : 'locked'}">
        <img class="pixelated" src="${getIconSprite(a.icon)}" alt="" />
        <div>
          <div class="achievement-name">${a.name}</div>
          <div class="achievement-desc">${a.desc}</div>
          <div class="achievement-status">${status}</div>
        </div>
      </li>
    `;
  }).join('');
}

function setAchievementsOpen(open) {
  sfx.click();
  if (open) renderAchievementsModal();
  els.achievementsModal.classList.toggle('hidden', !open);
}

function showToast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  els.toastStack.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

function addLog(text, important = false) {
  logs.unshift({ text, important });
  if (logs.length > 40) logs.pop();
}

function parseModeSelection() {
  const val = els.modeSelect.value;
  if (val === 'pass_and_play') return { mode: 'pass_and_play', difficulty: 'archmage' };
  const [, diff] = val.split(':');
  return { mode: 'bot', difficulty: diff || 'archmage' };
}

function startNewGame() {
  const { mode, difficulty } = parseModeSelection();
  state = createInitialState({ mode, difficulty, seed: Date.now() });
  pickedColors = [];
  resetDiscardSelection();
  botBusy = false;
  pendingHandoff = false;
  hintsLeft = [HINTS_PER_PLAYER, HINTS_PER_PLAYER];
  activeHint = null;
  overlaysHeld = false;
  eventPending = false;
  gameRecord = createGameRecord(profile.seenEvents);
  els.eventBanner.classList.add('hidden');
  shownMarketIds = {};
  logs = [];
  gameTimers.forEach(clearTimeout);
  gameTimers.clear();
  inflight.clear();
  fx.clear();
  cauldron.reset();

  addLog(`🧪 Bắt đầu ván mới (${mode === 'bot' ? `Đấu Bot ${difficulty === 'archmage' ? 'Đại Pháp Sư' : 'Tập Sự'}` : '2 Người Chung Máy'})!`, true);
  renderAll();
}

function resetDiscardSelection() {
  discardSelection = { R: 0, B: 0, G: 0, W: 0, P: 0, Y: 0 };
}

function formatColorsList(colors) {
  return colors.map(c => GEM_META[c].short).join(', ');
}

function handleEvents(events, prevPlayerName) {
  for (const ev of events) {
    switch (ev.type) {
      case 'TAKE_DIFFERENT':
        sfx.takeGem();
        addLog(`${prevPlayerName} lấy 3 nguyên liệu: ${formatColorsList(ev.colors)}.`);
        break;
      case 'TAKE_SAME':
        sfx.takeGem();
        addLog(`${prevPlayerName} lấy 2 ${GEM_META[ev.color].name}.`);
        break;
      case 'RESERVE_MARKET':
        sfx.reserve();
        addLog(`${prevPlayerName} giữ thẻ "${ev.card.name}"${ev.gotGold ? ' (+1 Tinh Chất Vàng)' : ''}.`);
        break;
      case 'RESERVE_DECK':
        sfx.reserve();
        addLog(`${prevPlayerName} rút úp giữ 1 thẻ Tầng ${ev.tier}${ev.gotGold ? ' (+1 Tinh Chất Vàng)' : ''}.`);
        break;
      case 'CRAFT':
        sfx.craft();
        addLog(
          `✨ ${prevPlayerName} chế tạo "${ev.card.name}" (+${ev.card.points}đ, giảm giá ${GEM_META[ev.card.bonus].short})${ev.fromReserved ? ' [từ Đã Giữ]' : ''}!`,
          ev.card.points >= 3
        );
        break;
      case 'DISCARDED': {
        const parts = ALL_TOKENS.filter(c => (ev.tokens[c] || 0) > 0).map(c => `${ev.tokens[c]} ${GEM_META[c].short}`);
        addLog(`⚖️ ${prevPlayerName} trả về kho: ${parts.join(', ')}.`);
        break;
      }
      case 'PATRON_CLAIMED':
        addLog(`👑 ${prevPlayerName} được Bậc Thầy "${ev.patronName}" ghé thăm (+${ev.points} điểm)!`, true);
        showToast(`👑 ${ev.patronName} ghé thăm (+3 điểm)!`);
        break;
      case 'FINAL_ROUND':
        addLog(`⚡ ${prevPlayerName} chạm ${ev.points} điểm! VÒNG CUỐI BẮT ĐẦU!`, true);
        showToast('⚡ Đã chạm 15 điểm — Vòng cuối!');
        break;
      case 'PASS':
        addLog(`⏭️ ${prevPlayerName} bỏ lượt (không còn nước đi hợp lệ).`);
        break;
      case 'GAME_OVER':
        recordGameResult(state.winnerIndex === 0);
        break;
    }
  }
}

// =========================================================================
// TURN ANIMATION
// The engine state is always applied and rendered first; animations only play
// on top of it, so skipping them never changes the outcome of a turn.
// =========================================================================
const tokenKey = (owner, color) => `${owner}:${color}`;

/** Token count to display: tokens still flying are not counted until they land. */
function visibleCount(owner, color) {
  const held = owner === 'bank' ? state.bank[color] : state.players[owner].tokens[color];
  return Math.max(0, (held || 0) - (inflight.get(tokenKey(owner, color)) || 0));
}

/** Expand engine events into single-token moves between the bank and a player. */
function getTokenMoves(events) {
  const moves = [];
  const push = (color, amount, from, to) => {
    for (let i = 0; i < amount; i++) moves.push({ color, from, to });
  };
  for (const ev of events) {
    if (ev.type === 'TAKE_DIFFERENT') ev.colors.forEach(c => push(c, 1, 'bank', ev.playerIndex));
    if (ev.type === 'TAKE_SAME') push(ev.color, 2, 'bank', ev.playerIndex);
    if (ev.gotGold) push('Y', 1, 'bank', ev.playerIndex);
    if (ev.type === 'CRAFT') ALL_TOKENS.forEach(c => push(c, ev.payment[c] || 0, ev.playerIndex, 'bank'));
    if (ev.type === 'DISCARDED') ALL_TOKENS.forEach(c => push(c, ev.tokens[c] || 0, ev.playerIndex, 'bank'));
  }
  return moves;
}

/** Keep tokens out of the displayed totals until landToken() releases them. */
function holdTokens(moves) {
  for (const { to, color } of moves) {
    const key = tokenKey(to, color);
    inflight.set(key, (inflight.get(key) || 0) + 1);
  }
}

function rectOf(selector) {
  const el = document.querySelector(selector);
  return el ? el.getBoundingClientRect() : null;
}

/** Screen position of the card an action targets (read before it leaves the board). */
function getActionCardRect(action, playerIndex) {
  if (action.type === 'CRAFT_MARKET') return rectOf(`[data-market-slot="${action.tier}:${action.index}"]`);
  if (action.type === 'CRAFT_RESERVED') return rectOf(`[data-reserved-slot="${playerIndex}:${action.index}"]`);
  return null;
}

function landToken({ color, to }) {
  const key = tokenKey(to, color);
  inflight.set(key, Math.max(0, (inflight.get(key) || 0) - 1));
  const el = document.querySelector(`[data-count="${key}"]`);
  if (!el) return;
  el.textContent = visibleCount(to, color);
  el.classList.remove('bump');
  void el.offsetWidth; // restart the CSS animation
  el.classList.add('bump');
}

function flyTokens(moves) {
  const stagger = Math.min(90, 540 / Math.max(1, moves.length));
  moves.forEach((move, i) => {
    const from = rectOf(`[data-token-anchor="${tokenKey(move.from, move.color)}"]`);
    const to = rectOf(`[data-token-anchor="${tokenKey(move.to, move.color)}"]`);
    if (move.from === 'bank') later(i * stagger, () => cauldron.pour(move.color));
    if (!from || !to) {
      landToken(move);
      return;
    }
    fx.fly({
      sprite: getGemSprite(move.color, 3),
      from: centerOf(from),
      to: centerOf(to),
      delay: i * stagger,
      trail: GEM_META[move.color].color,
      onLand: () => landToken(move)
    });
  });
}

function animateTurn(events, moves, cardRect) {
  flyTokens(moves);

  for (const ev of events) {
    if (ev.type === 'CRAFT') {
      cauldron.splash();
      if (ev.card.points >= HIGH_POINT_CRAFT && cardRect) {
        fx.burst({
          ...centerOf(cardRect),
          colors: [GEM_META[ev.card.bonus].color, '#facc15', '#fef9c3', '#ffffff'],
          count: ev.card.points * 16,
          speed: 200 + ev.card.points * 30
        });
      }
    }
    if (ev.type === 'PATRON_CLAIMED') {
      const patron = state.patrons.find(p => p.name === ev.patronName);
      later(fx.remaining() + 80, () => {
        sfx.patron();
        const rect = rectOf(`[data-patron="${patron.id}"]`);
        if (rect) {
          fx.burst({
            ...centerOf(rect),
            colors: [GEM_META[patron.accent].color, '#facc15', '#fef9c3'],
            count: 70,
            speed: 320
          });
        }
      });
    }
    if (ev.type === 'GAME_OVER') later(fx.remaining() + 700, celebrateGameOver);
  }
}

function celebrateGameOver() {
  sfx.victory();
  const w = window.innerWidth;
  const h = window.innerHeight;
  const botWon = state.mode === 'bot' && state.winnerIndex === 1;
  if (botWon || state.winnerIndex === 'DRAW') {
    fx.burst({ x: w / 2, y: h * 0.4, colors: ['#6d28d9', '#a78bfa', '#94a3b8'], count: 60, speed: 300 });
    return;
  }
  const colors = ALL_TOKENS.map(c => GEM_META[c].color);
  for (let i = 0; i < 8; i++) {
    later(i * 280, () => fx.burst({
      x: w * (0.15 + Math.random() * 0.7),
      y: h * (0.15 + Math.random() * 0.35),
      colors: i % 2 ? colors : ['#facc15', '#fef9c3', colors[i % 5]],
      count: 70,
      speed: 420,
      gravity: 360,
      life: 1.3
    }));
  }
}

function dispatchAction(action) {
  const actor = state.players[state.currentPlayerIndex];
  const roundBefore = state.turnNumber;
  const cardRect = getActionCardRect(action, actor.index);
  const res = applyAction(state, action);
  if (!res.ok) {
    sfx.error();
    showToast(`⚠️ ${res.error}`);
    return false;
  }

  state = res.state;
  pickedColors = [];
  activeHint = null;
  resetDiscardSelection();
  gameRecord = recordEvents(gameRecord, state, res.events);
  handleEvents(res.events, actor.name);
  eventPending = eventsOn
    && state.phase === 'ACTION'
    && state.turnNumber > roundBefore
    && isEventRound(state.turnNumber);

  // Pass & Play handoff screen when active player changes
  if (state.mode === 'pass_and_play' && state.phase !== 'GAME_OVER' && state.currentPlayerIndex !== actor.index) {
    pendingHandoff = true;
  }

  const moves = getTokenMoves(res.events);
  holdTokens(moves);

  overlaysHeld = true;
  renderAll();
  animateTurn(res.events, moves, cardRect);

  checkAchievements();

  const settleMs = fx.remaining();
  if (eventPending) {
    later(settleMs + 250, resolveWorldEvent); // releases the overlays itself
  } else {
    later(settleMs + (state.phase === 'GAME_OVER' ? 700 : settleMs > 0 ? 150 : 0), releaseOverlays);
  }

  if (state.phase !== 'GAME_OVER' && state.players[state.currentPlayerIndex].isBot) {
    scheduleBotMove(settleMs + 250);
  }
  return true;
}

function releaseOverlays() {
  overlaysHeld = false;
  renderOverlays();
}

// =========================================================================
// WORLD EVENTS (optional, see src/engine/events.js)
// =========================================================================
function resolveWorldEvent() {
  const patronsBefore = new Set(state.patrons.map(p => p.id));
  const { state: next, event, moves, summary } = applyScheduledEvent(state);
  state = next;
  eventPending = false;

  if (state.mode === 'bot') {
    gameRecord = recordWorldEvent(gameRecord, event.id);
    profile.seenEvents = gameRecord.seenEvents;
    saveProfile();
  }

  holdTokens(moves);
  addLog(`🎲 ${event.name}: ${summary}`, true);
  sfx.worldEvent();
  renderAll();
  flyTokens(moves);
  cauldron.splash();
  showEventBanner(event, summary);

  const newcomer = state.patrons.find(p => !patronsBefore.has(p.id));
  const rect = newcomer && rectOf(`[data-patron="${newcomer.id}"]`);
  if (rect) {
    fx.burst({ ...centerOf(rect), colors: [GEM_META[newcomer.accent].color, '#fef9c3'], count: 40, speed: 240 });
  }
  checkAchievements();

  // In Pass & Play both players get to read the banner before the handoff screen
  later(state.mode === 'pass_and_play' ? EVENT_BANNER_MS : fx.remaining(), releaseOverlays);
}

function showEventBanner(event, summary) {
  els.eventBanner.innerHTML = `
    <img class="pixelated" src="${getIconSprite(event.icon)}" alt="" />
    <div>
      <div class="event-banner-name">${event.name}</div>
      <div>${summary}</div>
    </div>
  `;
  els.eventBanner.classList.remove('hidden');
  later(EVENT_BANNER_MS, () => els.eventBanner.classList.add('hidden'));
}

function renderEventPanel() {
  els.btnEvents.textContent = eventsOn ? 'Đang bật' : 'Đang tắt';
  els.btnEvents.setAttribute('aria-pressed', String(eventsOn));
  if (!eventsOn) {
    els.eventForecast.innerHTML = '<div class="event-off">Đang chơi theo luật gốc, không có biến cố nào.</div>';
    return;
  }
  if (state.finalRoundTriggered) {
    els.eventForecast.innerHTML = '<div class="event-off">Đã vào vòng cuối, không còn sự kiện nào nữa.</div>';
    return;
  }
  // While an event is resolving, keep announcing that one instead of the next
  const { event, forecast, roundsLeft = 0 } = eventPending
    ? getScheduledEvent(state.seed, state.turnNumber)
    : getUpcomingEvent(state.seed, state.turnNumber);
  const pips = Array.from({ length: EVENT_INTERVAL }, (_, i) =>
    `<i class="${i < EVENT_INTERVAL - roundsLeft ? 'on' : ''}"></i>`).join('');
  els.eventForecast.innerHTML = `
    <img class="pixelated" src="${getIconSprite(event.icon)}" alt="" />
    <div>
      <div class="event-name">${event.name}</div>
      <div class="event-when"><span class="event-pips" aria-hidden="true">${pips}</span>${roundsLeft > 0 ? `Sau ${roundsLeft} vòng` : 'Đang diễn ra!'}</div>
    </div>
    <p>${forecast}</p>
  `;
}

function setEventsOn(on) {
  sfx.click();
  eventsOn = on;
  writeSetting(EVENTS_KEY, on ? 'on' : 'off');
  renderEventPanel();
}

function scheduleBotMove(minDelay = 0) {
  if (botBusy || state.phase === 'GAME_OVER') return;
  botBusy = true;
  renderTurnStrip();
  later(Math.max(BOT_THINK_MS, minDelay), () => {
    botBusy = false;
    if (state.phase === 'GAME_OVER') return;
    if (!state.players[state.currentPlayerIndex].isBot) return;
    const action = chooseBotAction(state, state.difficulty);
    if (action) dispatchAction(action);
  });
}

// =========================================================================
// HUMAN INTERACTIONS
// =========================================================================
function isHumanControlAllowed() {
  if (!state || botBusy || pendingHandoff || eventPending) return false;
  if (state.phase !== 'ACTION') return false;
  return !state.players[state.currentPlayerIndex].isBot;
}

function onClickBankGem(color) {
  if (!isHumanControlAllowed() || color === 'Y') return;
  if (state.bank[color] <= 0) {
    sfx.error();
    return;
  }

  sfx.click();
  // Clicking the single already-picked color toggles a Take-2-Same if bank >= 4
  if (pickedColors.length === 1 && pickedColors[0] === color) {
    if (state.bank[color] >= 4) {
      pickedColors.push(color);
    } else {
      pickedColors = [];
      showToast('Cần ít nhất 4 viên trong kho để lấy 2 viên cùng màu.');
    }
  } else if (pickedColors.includes(color)) {
    pickedColors = pickedColors.filter(c => c !== color);
  } else {
    // Switching from 2-same to distinct
    if (pickedColors.length === 2 && pickedColors[0] === pickedColors[1]) {
      pickedColors = [];
    }
    if (pickedColors.length < 3) {
      pickedColors.push(color);
    }
  }
  renderBank();
}

function getPendingTakeAction() {
  if (pickedColors.length === 0) return null;
  if (pickedColors.length === 2 && pickedColors[0] === pickedColors[1]) {
    if (state.bank[pickedColors[0]] >= 4) {
      return { type: 'TAKE_SAME', color: pickedColors[0] };
    }
    return null;
  }
  const avail = GEM_COLORS.filter(c => state.bank[c] > 0).length;
  const required = Math.min(3, avail);
  if (pickedColors.length === required && new Set(pickedColors).size === required) {
    return { type: 'TAKE_DIFFERENT', colors: [...pickedColors] };
  }
  return null;
}

/** The engine only offers PASS when nothing else is legal. */
function isPassForced() {
  const legal = getLegalActions(state);
  return legal.length === 1 && legal[0].type === 'PASS';
}

function onConfirmTake() {
  if (!isHumanControlAllowed()) return;
  const action = isPassForced() ? { type: 'PASS' } : getPendingTakeAction();
  if (action) {
    dispatchAction(action);
  } else if (pickedColors.length > 0) {
    sfx.error();
    showToast('Hãy chọn đủ 3 màu khác nhau, hoặc 2 viên cùng màu.');
  }
}

function onClearPick() {
  if (pickedColors.length === 0) return;
  sfx.click();
  pickedColors = [];
  renderBank();
}

/** Ask the Archmage AI for the best move and highlight it on the board. */
function onRequestHint() {
  if (!isHumanControlAllowed()) return;
  const playerIndex = state.currentPlayerIndex;
  // Asking again on the same turn re-shows the current hint for free.
  if (!activeHint) {
    if (hintsLeft[playerIndex] <= 0) return;
    const action = chooseBotAction(state, 'archmage');
    if (!action) return;
    activeHint = action;
    hintsLeft[playerIndex] -= 1;
    gameRecord = { ...gameRecord, hintsUsed: gameRecord.hintsUsed + 1 };
  }
  sfx.click();
  renderTurnStrip();
  renderPlayers();
  renderBank();
  renderMarket();
  document.querySelector('.hinted')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function isHinted(type, fields = {}) {
  return activeHint !== null
    && activeHint.type === type
    && Object.entries(fields).every(([key, value]) => activeHint[key] === value);
}

function hintedGemCount(color) {
  if (isHinted('TAKE_SAME', { color })) return 2;
  return isHinted('TAKE_DIFFERENT') && activeHint.colors.includes(color) ? 1 : 0;
}

function describeHint(action) {
  switch (action.type) {
    case 'TAKE_DIFFERENT': return `lấy ${formatColorsList(action.colors)}`;
    case 'TAKE_SAME': return `lấy 2 viên ${GEM_META[action.color].name}`;
    case 'CRAFT_MARKET': return `chế tạo "${state.market[action.tier][action.index].name}" (Tầng ${action.tier})`;
    case 'CRAFT_RESERVED': return `chế tạo thẻ đã giữ "${state.players[state.currentPlayerIndex].reserved[action.index].name}"`;
    case 'RESERVE_MARKET': return `giữ thẻ "${state.market[action.tier][action.index].name}" (Tầng ${action.tier})`;
    case 'RESERVE_DECK': return `rút úp 1 thẻ Tầng ${action.tier}`;
    default: return 'bỏ lượt (không còn nước đi nào khác)';
  }
}

function onCraftMarket(tier, index) {
  if (!isHumanControlAllowed()) return;
  dispatchAction({ type: 'CRAFT_MARKET', tier, index });
}

function onReserveMarket(tier, index) {
  if (!isHumanControlAllowed()) return;
  dispatchAction({ type: 'RESERVE_MARKET', tier, index });
}

function onReserveDeck(tier) {
  if (!isHumanControlAllowed()) return;
  dispatchAction({ type: 'RESERVE_DECK', tier });
}

function onCraftReserved(index) {
  if (!isHumanControlAllowed()) return;
  dispatchAction({ type: 'CRAFT_RESERVED', index });
}

// =========================================================================
// RENDERERS
// =========================================================================
function renderTurnStrip() {
  const cur = state.players[state.currentPlayerIndex];
  els.turnBadge.textContent = `LƯỢT ${state.turnNumber} • ${cur.name.toUpperCase()}`;
  els.finalRoundBadge.style.display = state.finalRoundTriggered ? 'inline-block' : 'none';

  if (state.phase === 'GAME_OVER') {
    els.turnHint.textContent = 'Ván đấu đã kết thúc!';
  } else if (eventPending) {
    els.turnHint.textContent = '🎲 Có biến! Một sự kiện sắp xảy ra...';
  } else if (botBusy || cur.isBot) {
    els.turnHint.textContent = `🤖 ${cur.name} đang tính toán nước đi...`;
  } else if (state.phase === 'DISCARD_TOKENS') {
    const excess = getTotalTokens(cur.tokens) - MAX_TOKENS_IN_HAND;
    els.turnHint.textContent = `⚖️ Bạn đang cầm quá 10 viên — hãy trả lại ${excess} viên về kho.`;
  } else if (activeHint) {
    els.turnHint.textContent = `💡 Đại Pháp Sư khuyên: ${describeHint(activeHint)}.`;
  } else {
    els.turnHint.textContent = 'Chọn 1 hành động: Lấy nguyên liệu, Giữ thẻ (nhận Vàng), hoặc Chế tạo công thức.';
  }
  els.turnHint.title = els.turnHint.textContent;
  els.turnHint.classList.toggle('is-advice', activeHint !== null);

  // Against a bot the counter always belongs to the human player
  const hintOwner = state.mode === 'bot' ? 0 : state.currentPlayerIndex;
  els.btnHint.textContent = `💡 Gợi ý (${hintsLeft[hintOwner]}/${HINTS_PER_PLAYER})`;
  els.btnHint.disabled = !isHumanControlAllowed() || (hintsLeft[hintOwner] <= 0 && !activeHint);
}

function renderReservedSlot(card, slotIndex, { player, isActive, humanTurn, showPrivate }) {
  if (!card) return '<div class="reserved-slot empty">Trống</div>';

  const slotAttr = `data-reserved-slot="${player.index}:${slotIndex}"`;
  if (card.isBlindReserved && !showPrivate) {
    return `
      <div class="reserved-slot tier-${card.tier} face-down" ${slotAttr} title="Thẻ úp Tầng ${card.tier}">
        <span class="reserved-lock">🔒</span>
        <span class="reserved-name">Úp • Tầng ${card.tier}</span>
      </div>
    `;
  }

  const { canAfford, goldNeeded } = getEffectivePayment(player, card);
  const canCraftNow = humanTurn && isActive && canAfford;
  const costs = GEM_COLORS
    .map(c => ({ c, need: Math.max(0, (card.cost[c] || 0) - (player.bonuses[c] || 0)) }))
    .filter(({ need }) => need > 0);
  const costHtml = costs.map(({ c, need }) => `
    <span class="${(player.tokens[c] || 0) >= need ? 'met' : ''}"><img class="pixelated" src="${getGemSprite(c, 1)}" alt="${GEM_META[c].short}" />${need}</span>
  `).join('');
  const costText = costs.map(({ c, need }) => `${GEM_META[c].short} ${need}`).join(', ') || 'miễn phí';
  const title = `${card.name} — ${card.points} điểm, giảm giá ${GEM_META[card.bonus].name}. Cần: ${costText}`
    + `${goldNeeded > 0 ? ` (thiếu ${goldNeeded}, bù bằng Vàng)` : ''}`;
  const hinted = isActive && isHinted('CRAFT_RESERVED', { index: slotIndex });
  const classes = `reserved-slot tier-${card.tier} ${canAfford ? 'craftable' : ''} ${hinted ? 'hinted' : ''}`;
  const body = `
    <span class="reserved-top">
      <img class="pixelated" src="${getRecipeSprite(card.iconType, card.bonus, 2)}" alt="" />
      <span class="reserved-pts">⭐${card.points}</span>
      <img class="pixelated reserved-bonus" src="${getGemSprite(card.bonus, 1)}" alt="+1 ${GEM_META[card.bonus].short}" />
    </span>
    <span class="reserved-cost">${costHtml || 'Miễn phí!'}</span>
    <span class="reserved-name">${canCraftNow ? '⚒️ Chế tạo' : card.name}</span>
  `;
  return canCraftNow
    ? `<button class="${classes}" ${slotAttr} data-craft-reserved="${slotIndex}" title="Chế tạo ${title}">${body}</button>`
    : `<div class="${classes}" ${slotAttr} title="${title}">${body}</div>`;
}

function renderPlayers() {
  const activeIdx = state.currentPlayerIndex;
  const humanTurn = isHumanControlAllowed();

  els.playersContainer.innerHTML = state.players.map((pl, idx) => {
    const totalTok = getTotalTokens(pl.tokens);
    const isActive = idx === activeIdx && state.phase !== 'GAME_OVER';
    const showPrivate =
      state.mode === 'bot' ? !pl.isBot : (idx === activeIdx && !pendingHandoff);

    const tokenRow = ALL_TOKENS.map(c => {
      const held = pl.tokens[c] || 0;
      const bonus = c !== 'Y' ? (pl.bonuses[c] || 0) : 0;
      return `
        <span class="token-pill" title="${GEM_META[c].name}: ${held} đang cầm${c !== 'Y' ? `, +${bonus} giảm giá vĩnh viễn` : ''}">
          <img class="pixelated" src="${getGemSprite(c, 1)}" alt="${c}" data-token-anchor="${idx}:${c}" />
          <span data-count="${idx}:${c}">${visibleCount(idx, c)}</span>
          ${bonus > 0 ? `<span class="bonus-tag">+${bonus}</span>` : ''}
        </span>
      `;
    }).join('');

    // Always three slots, so reserving a card never shifts the board below
    const reservedHtml = Array.from({ length: MAX_RESERVED_CARDS }, (_, slot) =>
      renderReservedSlot(pl.reserved[slot], slot, { player: pl, isActive, humanTurn, showPrivate })
    ).join('');

    return `
      <div class="player-card ${isActive ? 'active-turn' : ''}">
        <div class="player-head">
          <div class="player-name">${pl.isBot ? '🤖' : '🧙'} ${pl.name}</div>
          <div class="player-meta" title="Đã chế tạo ${pl.crafted.length} thẻ, đang cầm ${totalTok}/${MAX_TOKENS_IN_HAND} nguyên liệu">Chế ${pl.crafted.length} • Tay ${totalTok}/${MAX_TOKENS_IN_HAND}</div>
          <div class="player-pts">⭐ ${pl.points}</div>
        </div>
        <div class="token-mini-row">${tokenRow}</div>
        <div class="reserved-strip" aria-label="Công thức đã giữ (${pl.reserved.length}/${MAX_RESERVED_CARDS})">${reservedHtml}</div>
      </div>
    `;
  }).join('');

  els.playersContainer.querySelectorAll('[data-craft-reserved]').forEach(btn => {
    btn.addEventListener('click', () => onCraftReserved(Number(btn.dataset.craftReserved)));
  });
}

function renderPatrons() {
  els.patronsContainer.innerHTML = state.patrons.map(p => {
    const reqHtml = Object.entries(p.req).map(([c, amt]) => `
      <span class="cost-chip" title="Cần ${amt} giảm giá vĩnh viễn ${GEM_META[c].name}">
        <img class="pixelated" src="${getGemSprite(c, 1)}" alt="${c}" />
        <span>×${amt}</span>
      </span>
    `).join('');
    const owner = p.claimedBy !== null ? state.players[p.claimedBy] : null;

    return `
      <div class="patron-card ${owner ? 'claimed' : ''}" data-patron="${p.id}" style="--accent:${GEM_META[p.accent].color};">
        <img class="pixelated portrait" src="${getPatronSprite(p.accent, 1)}" alt="" />
        <div class="patron-side">
          <div class="patron-pts">+${p.points} Điểm</div>
          ${owner ? `<div class="patron-owner">✔ ${owner.name}</div>` : reqHtml}
        </div>
        <div class="patron-name">${p.name}</div>
      </div>
    `;
  }).join('');
}

function renderBank() {
  const humanTurn = isHumanControlAllowed();
  els.bankContainer.innerHTML = ALL_TOKENS.map((c, i) => {
    const pickedCount = pickedColors.filter(x => x === c).length;
    const isGold = c === 'Y';
    const disabled = !humanTurn || isGold || state.bank[c] <= 0;
    const hintCount = hintedGemCount(c);

    return `
      <button class="bank-gem-btn ${pickedCount > 0 ? 'selected' : ''} ${hintCount > 0 ? 'hinted' : ''}" data-bank-gem="${c}" ${disabled ? 'disabled' : ''}>
        ${isGold ? '' : `<kbd class="gem-key" aria-hidden="true">${i + 1}</kbd>`}
        <img class="pixelated" src="${getGemSprite(c, 1)}" alt="" data-token-anchor="bank:${c}" />
        <span class="gem-text">
          <span class="gem-name">${GEM_META[c].name}</span>
          <span class="gem-stock">Còn <strong data-count="bank:${c}">${visibleCount('bank', c)}</strong>${pickedCount > 0 ? ` • Chọn ${pickedCount}` : isGold ? ' (Giữ thẻ)' : ''}</span>
        </span>
        ${hintCount > 0 ? `<span class="hint-tag">💡×${hintCount}</span>` : ''}
      </button>
    `;
  }).join('');

  els.bankContainer.querySelectorAll('[data-bank-gem]').forEach(btn => {
    btn.addEventListener('click', () => onClickBankGem(btn.dataset.bankGem));
  });

  const passForced = humanTurn && isPassForced();
  els.btnConfirmTake.textContent = passForced ? 'Bỏ lượt' : 'Lấy nguyên liệu';
  els.btnConfirmTake.disabled = !humanTurn || !(passForced || getPendingTakeAction());
  els.btnConfirmTake.classList.toggle('hinted', isHinted('PASS'));
  els.btnClearPick.style.display = pickedColors.length > 0 ? 'inline-flex' : 'none';
  els.pickedReadout.textContent = pickedColors.length > 0
    ? `Đang chọn: ${formatColorsList(pickedColors)}`
    : 'Đang chọn: chưa chọn';
}

function renderMarket() {
  const curPlayer = state.players[state.currentPlayerIndex];
  const humanTurn = isHumanControlAllowed();
  const canReserveMore = humanTurn && curPlayer.reserved.length < MAX_RESERVED_CARDS;

  // Re-rendering replaces the card nodes, so resume the shimmer mid-cycle
  els.marketContainer.style.setProperty('--shimmer-delay', `${-Math.round(performance.now() % SHIMMER_MS)}ms`);

  els.marketContainer.innerHTML = [3, 2, 1].map(tier => {
    const deckLeft = state.decks[tier].length;
    const deckHinted = isHinted('RESERVE_DECK', { tier });
    const deckBtn = `
      <button class="deck-card tier-${tier} ${deckHinted ? 'hinted' : ''}" data-reserve-deck="${tier}" ${canReserveMore && deckLeft > 0 ? '' : 'disabled'}>
        <span class="deck-title">TẦNG ${tier}</span>
        <span class="deck-count">Còn ${deckLeft} lá</span>
        <span class="deck-action">📌 Rút úp (+Vàng)</span>
      </button>
    `;

    const cardsHtml = state.market[tier].map((card, idx) => {
      const slot = `${tier}:${idx}`;
      if (!card) {
        shownMarketIds[slot] = null;
        return '<div class="recipe-card empty">Trống</div>';
      }
      const isNew = shownMarketIds[slot] !== card.id;
      shownMarketIds[slot] = card.id;

      const meta = GEM_META[card.bonus];
      const payment = getEffectivePayment(curPlayer, card);
      const canCraft = humanTurn && payment.canAfford;
      const craftHinted = isHinted('CRAFT_MARKET', { tier, index: idx });
      const reserveHinted = isHinted('RESERVE_MARKET', { tier, index: idx });

      const costChips = GEM_COLORS
        .filter(c => (card.cost[c] || 0) > 0)
        .map(c => {
          const raw = card.cost[c];
          const eff = Math.max(0, raw - (curPlayer.bonuses[c] || 0));
          const discounted = eff < raw;
          const met = (curPlayer.tokens[c] || 0) >= eff;
          return `
            <span class="cost-chip ${met ? 'met' : ''} ${discounted ? 'discounted' : ''}" title="${GEM_META[c].name}: gốc ${raw}, sau giảm giá ${eff}">
              <img class="pixelated" src="${getGemSprite(c, 1)}" alt="${c}" />
              <span>${eff}${discounted ? '*' : ''}</span>
            </span>
          `;
        }).join('');

      return `
        <div class="recipe-card tier-${tier} ${canCraft ? 'craftable' : ''} ${isNew ? 'dealt' : ''} ${craftHinted || reserveHinted ? 'hinted' : ''}"
          data-market-slot="${slot}" style="--bonus:${meta.color}; --frame:var(--frame-${tier}-${card.bonus}); --slot:${idx};">
          <div class="recipe-top">
            <span class="recipe-pts">${card.points > 0 ? `⭐ ${card.points}` : '•'}</span>
            <span class="token-pill" title="Giảm giá vĩnh viễn +1 ${meta.name}">
              <img class="pixelated" src="${getGemSprite(card.bonus, 1)}" alt="${card.bonus}" />
              <span>+1</span>
            </span>
          </div>

          <div class="recipe-art-row">
            <img class="pixelated" src="${getRecipeSprite(card.iconType, card.bonus, 1)}" alt="" />
            <div class="recipe-name">${card.name}</div>
          </div>

          <div class="cost-list">${costChips || '<span class="cost-chip met">Miễn phí!</span>'}</div>

          <div class="recipe-actions">
            <button class="pixel-btn ${canCraft ? 'success' : ''} ${craftHinted ? 'hinted' : ''}" data-craft-market="${slot}" ${canCraft ? '' : 'disabled'}>Chế tạo</button>
            <button class="pixel-btn ${reserveHinted ? 'hinted' : ''}" data-reserve-market="${slot}" ${canReserveMore ? '' : 'disabled'} title="Giữ thẻ này (+1 Tinh Chất Vàng nếu còn)">Giữ</button>
          </div>
        </div>
      `;
    }).join('');

    return `<div class="tier-row">${deckBtn}${cardsHtml}</div>`;
  }).join('');

  els.marketContainer.querySelectorAll('[data-reserve-deck]').forEach(btn => {
    btn.addEventListener('click', () => onReserveDeck(Number(btn.dataset.reserveDeck)));
  });
  els.marketContainer.querySelectorAll('[data-craft-market]').forEach(btn => {
    btn.addEventListener('click', () => {
      const [tier, idx] = btn.dataset.craftMarket.split(':').map(Number);
      onCraftMarket(tier, idx);
    });
  });
  els.marketContainer.querySelectorAll('[data-reserve-market]').forEach(btn => {
    btn.addEventListener('click', () => {
      const [tier, idx] = btn.dataset.reserveMarket.split(':').map(Number);
      onReserveMarket(tier, idx);
    });
  });
}

function renderLogs() {
  els.logContainer.innerHTML = logs
    .map(l => `<div class="log-entry ${l.important ? 'important' : ''}">${l.text}</div>`)
    .join('');
}

function addToDiscard(color) {
  const held = state.players[state.currentPlayerIndex].tokens;
  const excess = getTotalTokens(held) - MAX_TOKENS_IN_HAND;
  if (discardSelection[color] >= held[color] || getTotalTokens(discardSelection) >= excess) return;
  discardSelection[color] += 1;
  renderDiscardModal();
}

function onConfirmDiscard() {
  dispatchAction({ type: 'DISCARD_TOKENS', tokens: { ...discardSelection } });
}

function onHandoffReady() {
  sfx.click();
  pendingHandoff = false;
  renderAll();
}

function renderDiscardModal() {
  const cur = state.players[state.currentPlayerIndex];
  const shouldShow = state.phase === 'DISCARD_TOKENS' && !cur.isBot && !overlaysHeld;
  els.discardModal.classList.toggle('hidden', !shouldShow);
  if (!shouldShow) return;

  const excess = getTotalTokens(cur.tokens) - MAX_TOKENS_IN_HAND;
  const selectedTotal = getTotalTokens(discardSelection);
  els.discardDesc.textContent = `${cur.name} đang giữ ${getTotalTokens(cur.tokens)} nguyên liệu. Hãy chọn đúng ${excess} viên trả về kho (đã chọn: ${selectedTotal}/${excess}).`;

  els.discardGrid.innerHTML = ALL_TOKENS.map(c => {
    const held = cur.tokens[c] || 0;
    const sel = discardSelection[c] || 0;
    return `
      <div class="discard-tile">
        <img class="pixelated" width="28" height="28" src="${getGemSprite(c, 3)}" alt="${c}" />
        <div style="font-size:11px; font-weight:800;">${GEM_META[c].short} (${held})</div>
        <div class="discard-controls">
          <button class="pixel-btn" data-disc-dec="${c}" ${sel <= 0 ? 'disabled' : ''}>-</button>
          <span style="font-weight:900; min-width:16px; text-align:center;">${sel}</span>
          <button class="pixel-btn" data-disc-inc="${c}" ${sel >= held || selectedTotal >= excess ? 'disabled' : ''}>+</button>
        </div>
      </div>
    `;
  }).join('');

  els.discardGrid.querySelectorAll('[data-disc-dec]').forEach(b => {
    b.addEventListener('click', () => {
      discardSelection[b.dataset.discDec] = Math.max(0, discardSelection[b.dataset.discDec] - 1);
      renderDiscardModal();
    });
  });
  els.discardGrid.querySelectorAll('[data-disc-inc]').forEach(b => {
    b.addEventListener('click', () => addToDiscard(b.dataset.discInc));
  });

  els.btnConfirmDiscard.disabled = selectedTotal !== excess;
}

function renderHandoffModal() {
  const shouldShow = pendingHandoff && !overlaysHeld;
  els.handoffModal.classList.toggle('hidden', !shouldShow);
  if (!shouldShow) return;
  const cur = state.players[state.currentPlayerIndex];
  els.handoffTitle.textContent = `👥 Đến lượt ${cur.name}!`;
  els.handoffDesc.textContent = 'Hãy chuyển máy cho người chơi tiếp theo rồi bấm nút bên dưới để mở bàn giả kim.';
}

function renderVictoryModal() {
  const shouldShow = state.phase === 'GAME_OVER' && !overlaysHeld;
  els.victoryModal.classList.toggle('hidden', !shouldShow);
  if (!shouldShow) return;
  els.victoryStats.textContent = state.mode === 'bot' ? describeStats() : '';

  const [p0, p1] = state.players;
  if (state.winnerIndex === 'DRAW') {
    els.victoryEmoji.textContent = '🤝';
    els.victoryTitle.textContent = 'HÒA CÂN TÀI!';
    els.victorySummary.textContent = `Cả hai cùng đạt ${p0.points} điểm và chế tạo đúng ${p0.crafted.length} công thức.`;
  } else {
    const winner = state.players[state.winnerIndex];
    const isHumanWin = state.mode === 'bot' ? state.winnerIndex === 0 : true;
    els.victoryEmoji.textContent = isHumanWin ? '🏆' : '💀';
    els.victoryTitle.textContent = state.mode === 'bot'
      ? (state.winnerIndex === 0 ? 'BẠN ĐÃ CHIẾN THẮNG!' : 'BOT ĐÃ CHIẾN THẮNG!')
      : `${winner.name.toUpperCase()} CHIẾN THẮNG!`;
    els.victorySummary.textContent =
      `${p0.name}: ${p0.points} điểm (${p0.crafted.length} thẻ) • ${p1.name}: ${p1.points} điểm (${p1.crafted.length} thẻ).`;
  }
}

function renderOverlays() {
  renderDiscardModal();
  renderHandoffModal();
  renderVictoryModal();
}

function renderAll() {
  renderAchievementsButton();
  renderEventPanel();
  renderTurnStrip();
  renderPlayers();
  renderPatrons();
  renderBank();
  renderMarket();
  renderLogs();
  renderOverlays();
}

// =========================================================================
// WIRE STATIC CONTROLS & BOOT
// =========================================================================
for (const tier of [1, 2, 3]) {
  for (const color of ALL_TOKENS) {
    document.documentElement.style.setProperty(`--frame-${tier}-${color}`, `url(${getCardFrameSprite(tier, color)})`);
  }
}
fx.preload(ALL_TOKENS.map(c => getGemSprite(c, 3)));

function onNewGameClick() {
  sfx.click();
  startNewGame();
}

function setRulesOpen(open) {
  sfx.click();
  els.rulesModal.classList.toggle('hidden', !open);
}

els.btnNewGame.addEventListener('click', onNewGameClick);
els.btnPlayAgain.addEventListener('click', onNewGameClick);
els.modeSelect.addEventListener('change', () => {
  els.modeSelect.blur(); // give the number keys back to the bank
  onNewGameClick();
});
els.btnSfx.addEventListener('click', () => {
  sfx.enabled = !sfx.enabled;
  els.btnSfx.textContent = sfx.enabled ? '🔊 Âm thanh' : '🔇 Tắt tiếng';
  els.btnSfx.setAttribute('aria-pressed', String(sfx.enabled));
  if (sfx.enabled) sfx.click();
});
els.btnRules.addEventListener('click', () => setRulesOpen(true));
els.btnCloseRules.addEventListener('click', () => setRulesOpen(false));
els.btnHint.addEventListener('click', onRequestHint);
els.btnEvents.addEventListener('click', () => setEventsOn(!eventsOn));
els.btnAchievements.addEventListener('click', () => setAchievementsOpen(true));
els.btnCloseAchievements.addEventListener('click', () => setAchievementsOpen(false));
els.btnClearPick.addEventListener('click', onClearPick);
els.btnConfirmTake.addEventListener('click', onConfirmTake);
els.btnConfirmDiscard.addEventListener('click', onConfirmDiscard);
els.btnHandoffReady.addEventListener('click', onHandoffReady);

// ---- Background music (off by default, independent of SFX) ----
let musicOn = false;

function setMusic(on) {
  musicOn = on;
  if (on) music.start();
  else music.stop();
  els.btnMusic.textContent = on ? '🎵 Nhạc: Bật' : '🎵 Nhạc: Tắt';
  els.btnMusic.setAttribute('aria-pressed', String(on));
  writeSetting(MUSIC_KEY, on ? 'on' : 'off');
}

els.btnMusic.addEventListener('click', () => setMusic(!musicOn));

if (readSetting(MUSIC_KEY) === 'on') {
  // Browsers block audio until the first gesture, so restore it then
  els.btnMusic.textContent = '🎵 Nhạc: Bật';
  els.btnMusic.setAttribute('aria-pressed', 'true');
  musicOn = true;
  const startOnGesture = () => {
    document.removeEventListener('pointerdown', startOnGesture);
    document.removeEventListener('keydown', startOnGesture);
    if (musicOn) music.start();
  };
  document.addEventListener('pointerdown', startOnGesture);
  document.addEventListener('keydown', startOnGesture);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) music.stop();
  else if (musicOn && navigator.userActivation?.hasBeenActive !== false) music.start();
});

// ---- Keyboard: 1-5 pick gems, Enter confirm, Esc clear ----
function getDigit(e) {
  // Physical digit keys first: Vietnamese layouts type accents on that row
  const code = /^Digit([1-6])$/.exec(e.code);
  if (code) return Number(code[1]);
  return /^[1-6]$/.test(e.key) ? Number(e.key) : null;
}

document.addEventListener('keydown', e => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target instanceof Element && e.target.closest('select, input, textarea')) return;

  const openModal = document.querySelector('.modal-backdrop:not(.hidden)');
  const focused = document.activeElement;
  // Let Enter activate a focused button natively, unless a modal covers it
  const nativeEnter = focused?.matches('button') && !focused.disabled && (!openModal || openModal.contains(focused));
  const isEnter = e.key === 'Enter' && !nativeEnter;
  const isEscape = e.key === 'Escape';
  const digit = getDigit(e);
  if (!isEnter && !isEscape && digit === null) return;

  if (isEnter) e.preventDefault();
  if (digit !== null && focused?.matches('button')) focused.blur();

  switch (openModal) {
    case els.rulesModal:
      if (isEscape) setRulesOpen(false);
      break;
    case els.achievementsModal:
      if (isEscape) setAchievementsOpen(false);
      break;
    case els.handoffModal:
      if (isEnter) onHandoffReady();
      break;
    case els.victoryModal:
      if (isEnter) onNewGameClick();
      break;
    case els.discardModal:
      if (digit !== null) addToDiscard(ALL_TOKENS[digit - 1]);
      else if (isEscape) {
        resetDiscardSelection();
        renderDiscardModal();
      } else if (!els.btnConfirmDiscard.disabled) onConfirmDiscard();
      break;
    default:
      if (digit !== null && digit <= GEM_COLORS.length) onClickBankGem(GEM_COLORS[digit - 1]);
      else if (isEnter) onConfirmTake();
      else if (isEscape) onClearPick();
  }
});

startNewGame();
