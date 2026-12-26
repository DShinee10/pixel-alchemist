/**
 * Pixel Alchemist — Main Interactive UI Controller.
 * Connects gameEngine, botAI, pixelSprites, and RetroSFX.
 */

import { GEM_COLORS, ALL_TOKENS, GEM_META } from '../data/cards.js';
import {
  createInitialState,
  getEffectivePayment,
  applyAction,
  getTotalTokens,
  MAX_TOKENS_IN_HAND,
  MAX_RESERVED_CARDS
} from '../engine/gameEngine.js';
import { chooseBotAction } from '../ai/botAI.js';
import { getGemSprite, getRecipeSprite, getPatronSprite } from '../render/pixelSprites.js';
import { sfx } from '../audio/sfx.js';

const STATS_KEY = 'pixel_alchemist_stats_v1';

let state = null;
let pickedColors = []; // e.g. ['R', 'B', 'G'] or ['R', 'R']
let discardSelection = { R: 0, B: 0, G: 0, W: 0, P: 0, Y: 0 };
let logs = [];
let botBusy = false;
let pendingHandoff = false;

const els = {
  brandLogo: document.getElementById('brand-logo'),
  modeSelect: document.getElementById('mode-select'),
  btnSfx: document.getElementById('btn-sfx'),
  btnRules: document.getElementById('btn-rules'),
  btnNewGame: document.getElementById('btn-new-game'),
  turnBadge: document.getElementById('turn-badge'),
  finalRoundBadge: document.getElementById('final-round-badge'),
  turnHint: document.getElementById('turn-hint'),
  statsPill: document.getElementById('stats-pill'),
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
  btnPlayAgain: document.getElementById('btn-play-again'),
  toastStack: document.getElementById('toast-stack')
};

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
  renderStats();
}

function renderStats() {
  const st = loadStats();
  els.statsPill.textContent = `🏆 Đấu Bot: ${st.wins} thắng / ${st.games} ván`;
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
  logs = [];
  els.victoryModal.classList.add('hidden');
  els.discardModal.classList.add('hidden');
  els.handoffModal.classList.add('hidden');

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
        sfx.patron();
        addLog(`👑 ${prevPlayerName} được Bậc Thầy "${ev.patronName}" ghé thăm (+${ev.points} điểm)!`, true);
        showToast(`👑 ${ev.patronName} ghé thăm (+3 điểm)!`);
        break;
      case 'FINAL_ROUND':
        addLog(`⚡ ${prevPlayerName} chạm ${ev.points} điểm! VÒNG CUỐI BẮT ĐẦU!`, true);
        showToast('⚡ Đã chạm 15 điểm — Vòng cuối!');
        break;
      case 'GAME_OVER':
        sfx.victory();
        showVictoryModal();
        break;
    }
  }
}

function dispatchAction(action) {
  const actor = state.players[state.currentPlayerIndex];
  const prevIdx = state.currentPlayerIndex;
  const res = applyAction(state, action);
  if (!res.ok) {
    sfx.error();
    showToast(`⚠️ ${res.error}`);
    return false;
  }

  state = res.state;
  pickedColors = [];
  handleEvents(res.events, actor.name);

  if (state.phase === 'DISCARD_TOKENS') {
    resetDiscardSelection();
    renderAll();
    if (state.players[state.currentPlayerIndex].isBot) {
      scheduleBotMove();
    }
    return true;
  }

  if (state.phase === 'GAME_OVER') {
    renderAll();
    return true;
  }

  // Pass & Play handoff screen when active player changes
  if (state.mode === 'pass_and_play' && state.currentPlayerIndex !== prevIdx) {
    pendingHandoff = true;
    renderAll();
    return true;
  }

  renderAll();

  if (state.players[state.currentPlayerIndex].isBot) {
    scheduleBotMove();
  }
  return true;
}

function scheduleBotMove() {
  if (botBusy || state.phase === 'GAME_OVER') return;
  botBusy = true;
  renderTurnStrip();
  setTimeout(() => {
    botBusy = false;
    if (!state || state.phase === 'GAME_OVER') return;
    const current = state.players[state.currentPlayerIndex];
    if (!current.isBot) return;
    const action = chooseBotAction(state, state.difficulty);
    if (action) {
      dispatchAction(action);
    }
  }, 550);
}

// =========================================================================
// HUMAN INTERACTIONS
// =========================================================================
function isHumanControlAllowed() {
  if (!state || botBusy || pendingHandoff) return false;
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

function onConfirmTake() {
  if (!isHumanControlAllowed()) return;
  const action = getPendingTakeAction();
  if (!action) return;
  dispatchAction(action);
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
  } else if (botBusy || cur.isBot) {
    els.turnHint.textContent = `🤖 ${cur.name} đang tính toán nước đi...`;
  } else if (state.phase === 'DISCARD_TOKENS') {
    const excess = getTotalTokens(cur.tokens) - MAX_TOKENS_IN_HAND;
    els.turnHint.textContent = `⚖️ Bạn đang cầm quá 10 viên — hãy trả lại ${excess} viên về kho.`;
  } else {
    els.turnHint.textContent = 'Chọn 1 hành động: Lấy nguyên liệu, Giữ thẻ (nhận Vàng), hoặc Chế tạo công thức.';
  }
}

function renderPlayers() {
  const activeIdx = state.currentPlayerIndex;
  const humanTurn = isHumanControlAllowed();

  els.playersContainer.innerHTML = state.players.map((pl, idx) => {
    const totalTok = getTotalTokens(pl.tokens);
    const isActive = idx === activeIdx && state.phase !== 'GAME_OVER';
    const showPrivateReserved =
      state.mode === 'bot' ? !pl.isBot : (idx === activeIdx && !pendingHandoff);

    const tokenRow = ALL_TOKENS.map(c => {
      const held = pl.tokens[c] || 0;
      const bonus = c !== 'Y' ? (pl.bonuses[c] || 0) : 0;
      return `
        <span class="token-pill" title="${GEM_META[c].name}: ${held} đang cầm${c !== 'Y' ? `, +${bonus} giảm giá vĩnh viễn` : ''}">
          <img class="pixelated" src="${getGemSprite(c, 2)}" alt="${c}" />
          <span>${held}</span>
          ${bonus > 0 ? `<span class="bonus-tag">+${bonus}</span>` : ''}
        </span>
      `;
    }).join('');

    let reservedHtml = '';
    if (pl.reserved.length > 0) {
      reservedHtml = `
        <div class="reserved-strip">
          <div style="font-size:11px; color:var(--text-muted); font-weight:700;">📌 Công thức đã giữ (${pl.reserved.length}/${MAX_RESERVED_CARDS}):</div>
          ${pl.reserved.map((card, rIdx) => {
            const hideBlind = card.isBlindReserved && !showPrivateReserved;
            if (hideBlind) {
              return `<div class="reserved-item"><span>🔒 Thẻ úp Tầng ${card.tier}</span><span style="color:var(--text-muted);">Ẩn</span></div>`;
            }
            const pay = getEffectivePayment(pl, card);
            const canCraftNow = humanTurn && isActive && pay.canAfford;
            const costSummary = GEM_COLORS
              .filter(c => (card.cost[c] || 0) > 0)
              .map(c => `${GEM_META[c].short}:${Math.max(0, card.cost[c] - (pl.bonuses[c] || 0))}`)
              .join(' ');
            return `
              <div class="reserved-item ${pay.canAfford ? 'craftable' : ''}">
                <div style="min-width:0;">
                  <div style="font-weight:800; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                    ⭐${card.points} ${card.name} (${GEM_META[card.bonus].short})
                  </div>
                  <div style="font-size:11px; color:var(--text-muted);">${costSummary || 'Miễn phí!'}${pay.goldNeeded > 0 ? ` (+${pay.goldNeeded} Vàng)` : ''}</div>
                </div>
                ${isActive && !pl.isBot ? `<button class="pixel-btn ${canCraftNow ? 'success' : ''}" data-craft-reserved="${rIdx}" ${canCraftNow ? '' : 'disabled'}>Chế tạo</button>` : ''}
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    return `
      <div class="player-card ${isActive ? 'active-turn' : ''}">
        <div class="player-head">
          <div>
            <div class="player-name">${pl.isBot ? '🤖' : '🧙'} ${pl.name}</div>
            <div style="font-size:11px; color:var(--text-muted);">Đã chế: ${pl.crafted.length} • Nguyên liệu: ${totalTok}/${MAX_TOKENS_IN_HAND}</div>
          </div>
          <div class="player-pts">⭐ ${pl.points}</div>
        </div>
        <div class="token-mini-row">${tokenRow}</div>
        ${reservedHtml}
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
      <span class="cost-chip">
        <img class="pixelated" src="${getGemSprite(c, 2)}" alt="${c}" />
        <span>×${amt}</span>
      </span>
    `).join('');
    const claimedLabel = p.claimedBy !== null
      ? `<div style="font-size:11px; color:var(--gold); font-weight:700;">Thuộc: ${state.players[p.claimedBy].name}</div>`
      : `<div class="cost-list" style="justify-content:center;">${reqHtml}</div>`;

    return `
      <div class="patron-card ${p.claimedBy !== null ? 'claimed' : ''}">
        <img class="pixelated portrait" src="${getPatronSprite(p.accent, 3)}" alt="${p.name}" />
        <div style="font-weight:800; font-size:12px;">${p.name}</div>
        <div style="color:var(--gold); font-weight:900; font-size:12px;">+${p.points} Điểm</div>
        ${claimedLabel}
      </div>
    `;
  }).join('');
}

function renderBank() {
  const humanTurn = isHumanControlAllowed();
  els.bankContainer.innerHTML = ALL_TOKENS.map(c => {
    const count = state.bank[c];
    const pickedCount = pickedColors.filter(x => x === c).length;
    const isGold = c === 'Y';
    const disabled = !humanTurn || isGold || count <= 0;

    return `
      <button class="bank-gem-btn ${pickedCount > 0 ? 'selected' : ''}" data-bank-gem="${c}" ${disabled ? 'disabled' : ''}>
        <img class="pixelated" src="${getGemSprite(c, 3)}" alt="${GEM_META[c].name}" />
        <div style="font-weight:800; font-size:12px;">${GEM_META[c].name}</div>
        <div style="font-size:11px; color:var(--text-muted);">
          Còn <strong>${count}</strong>${pickedCount > 0 ? ` • Chọn ${pickedCount}` : isGold ? ' (Giữ thẻ)' : ''}
        </div>
      </button>
    `;
  }).join('');

  els.bankContainer.querySelectorAll('[data-bank-gem]').forEach(btn => {
    btn.addEventListener('click', () => onClickBankGem(btn.dataset.bankGem));
  });

  const pending = getPendingTakeAction();
  els.btnConfirmTake.disabled = !humanTurn || !pending;
  els.btnClearPick.style.display = pickedColors.length > 0 ? 'inline-flex' : 'none';
  els.pickedReadout.textContent = pickedColors.length > 0
    ? `Đang chọn: ${formatColorsList(pickedColors)}`
    : 'Đang chọn: chưa chọn';
}

function renderMarket() {
  const curPlayer = state.players[state.currentPlayerIndex];
  const humanTurn = isHumanControlAllowed();
  const canReserveMore = humanTurn && curPlayer.reserved.length < MAX_RESERVED_CARDS;

  els.marketContainer.innerHTML = [3, 2, 1].map(tier => {
    const deckLeft = state.decks[tier].length;
    const deckBtn = `
      <button class="deck-card" data-reserve-deck="${tier}" ${canReserveMore && deckLeft > 0 ? '' : 'disabled'}>
        <div style="font-size:14px; font-weight:900; color:var(--gold);">TẦNG ${tier}</div>
        <div style="font-size:11px; color:var(--text-muted);">Còn ${deckLeft} lá</div>
        <div style="font-size:11px; color:var(--info); font-weight:700;">📌 Rút úp (+Vàng)</div>
      </button>
    `;

    const cardsHtml = state.market[tier].map((card, idx) => {
      if (!card) {
        return `<div class="recipe-card" style="opacity:0.35; align-items:center; justify-content:center;">Trống</div>`;
      }
      const meta = GEM_META[card.bonus];
      const payment = getEffectivePayment(curPlayer, card);
      const canCraft = humanTurn && payment.canAfford;

      const costChips = GEM_COLORS
        .filter(c => (card.cost[c] || 0) > 0)
        .map(c => {
          const raw = card.cost[c];
          const eff = Math.max(0, raw - (curPlayer.bonuses[c] || 0));
          const discounted = eff < raw;
          const met = (curPlayer.tokens[c] || 0) >= eff;
          return `
            <span class="cost-chip ${met ? 'met' : ''} ${discounted ? 'discounted' : ''}" title="${GEM_META[c].name}: gốc ${raw}, sau giảm giá ${eff}">
              <img class="pixelated" src="${getGemSprite(c, 2)}" alt="${c}" />
              <span>${eff}${discounted ? '*' : ''}</span>
            </span>
          `;
        }).join('');

      return `
        <div class="recipe-card ${canCraft ? 'craftable' : ''}" style="border-top-color:${meta.color};">
          <div class="recipe-top">
            <span class="recipe-pts">${card.points > 0 ? `⭐ ${card.points}` : '•'}</span>
            <span class="token-pill" title="Giảm giá vĩnh viễn +1 ${meta.name}">
              <img class="pixelated" src="${getGemSprite(card.bonus, 2)}" alt="${card.bonus}" />
              <span>+1</span>
            </span>
          </div>

          <div class="recipe-art-row">
            <img class="pixelated" src="${getRecipeSprite(card.iconType, card.bonus, 3)}" alt="${card.name}" />
            <div class="recipe-name">${card.name}</div>
          </div>

          <div class="cost-list">${costChips || '<span class="cost-chip met">Miễn phí!</span>'}</div>

          <div class="recipe-actions">
            <button class="pixel-btn ${canCraft ? 'success' : ''}" data-craft-market="${tier}:${idx}" ${canCraft ? '' : 'disabled'}>Chế tạo</button>
            <button class="pixel-btn" data-reserve-market="${tier}:${idx}" ${canReserveMore ? '' : 'disabled'} title="Giữ thẻ này (+1 Tinh Chất Vàng nếu còn)">Giữ</button>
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

function renderDiscardModal() {
  const cur = state.players[state.currentPlayerIndex];
  const shouldShow = state.phase === 'DISCARD_TOKENS' && !cur.isBot;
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
    b.addEventListener('click', () => {
      discardSelection[b.dataset.discInc] += 1;
      renderDiscardModal();
    });
  });

  els.btnConfirmDiscard.disabled = selectedTotal !== excess;
}

function renderHandoffModal() {
  els.handoffModal.classList.toggle('hidden', !pendingHandoff);
  if (!pendingHandoff) return;
  const cur = state.players[state.currentPlayerIndex];
  els.handoffTitle.textContent = `👥 Đến lượt ${cur.name}!`;
  els.handoffDesc.textContent = 'Hãy chuyển máy cho người chơi tiếp theo rồi bấm nút bên dưới để mở bàn giả kim.';
}

function showVictoryModal() {
  const [p0, p1] = state.players;
  if (state.winnerIndex === 'DRAW') {
    els.victoryEmoji.textContent = '🤝';
    els.victoryTitle.textContent = 'HÒA CÂN TÀI!';
    els.victorySummary.textContent = `Cả hai cùng đạt ${p0.points} điểm và chế tạo đúng ${p0.crafted.length} công thức.`;
    recordGameResult(false);
  } else {
    const winner = state.players[state.winnerIndex];
    const isHumanWin = state.mode === 'bot' ? state.winnerIndex === 0 : true;
    els.victoryEmoji.textContent = isHumanWin ? '🏆' : '💀';
    els.victoryTitle.textContent = state.mode === 'bot'
      ? (state.winnerIndex === 0 ? 'BẠN ĐÃ CHIẾN THẮNG!' : 'BOT ĐÃ CHIẾN THẮNG!')
      : `${winner.name.toUpperCase()} CHIẾN THẮNG!`;
    els.victorySummary.textContent =
      `${p0.name}: ${p0.points} điểm (${p0.crafted.length} thẻ) • ${p1.name}: ${p1.points} điểm (${p1.crafted.length} thẻ).`;
    recordGameResult(state.winnerIndex === 0);
  }
  els.victoryModal.classList.remove('hidden');
}

function renderAll() {
  renderStats();
  renderTurnStrip();
  renderPlayers();
  renderPatrons();
  renderBank();
  renderMarket();
  renderLogs();
  renderDiscardModal();
  renderHandoffModal();
}

// =========================================================================
// WIRE STATIC CONTROLS & BOOT
// =========================================================================
els.brandLogo.src = getRecipeSprite('elixir', 'P', 3);

els.btnNewGame.addEventListener('click', () => {
  sfx.click();
  startNewGame();
});
els.modeSelect.addEventListener('change', () => {
  sfx.click();
  startNewGame();
});
els.btnSfx.addEventListener('click', () => {
  sfx.enabled = !sfx.enabled;
  els.btnSfx.textContent = sfx.enabled ? '🔊 Âm thanh' : '🔇 Tắt tiếng';
  if (sfx.enabled) sfx.click();
});
els.btnRules.addEventListener('click', () => {
  sfx.click();
  els.rulesModal.classList.remove('hidden');
});
els.btnCloseRules.addEventListener('click', () => {
  sfx.click();
  els.rulesModal.classList.add('hidden');
});
els.btnClearPick.addEventListener('click', () => {
  sfx.click();
  pickedColors = [];
  renderBank();
});
els.btnConfirmTake.addEventListener('click', onConfirmTake);
els.btnConfirmDiscard.addEventListener('click', () => {
  dispatchAction({ type: 'DISCARD_TOKENS', tokens: { ...discardSelection } });
});
els.btnHandoffReady.addEventListener('click', () => {
  sfx.click();
  pendingHandoff = false;
  renderAll();
});
els.btnPlayAgain.addEventListener('click', () => {
  sfx.click();
  startNewGame();
});

startNewGame();
