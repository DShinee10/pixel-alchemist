/**
 * Pure 2-Player Splendor Rules Engine for Pixel Alchemist.
 * Strictly honors SPEC.md Section 5 contracts.
 */

import {
  GEM_COLORS,
  ALL_TOKENS,
  TIER1_CARDS,
  TIER2_CARDS,
  TIER3_CARDS,
  PATRONS
} from '../data/cards.js';

export const MAX_TOKENS_IN_HAND = 10;
export const MAX_RESERVED_CARDS = 3;
export const WIN_POINTS_THRESHOLD = 15;
export const INITIAL_GEM_COUNT_2P = 4;
export const INITIAL_GOLD_COUNT = 5;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng(items, rng) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function cloneState(state) {
  return {
    ...state,
    bank: { ...state.bank },
    decks: {
      1: [...state.decks[1]],
      2: [...state.decks[2]],
      3: [...state.decks[3]]
    },
    market: {
      1: [...state.market[1]],
      2: [...state.market[2]],
      3: [...state.market[3]]
    },
    patrons: state.patrons.map(p => ({ ...p })),
    players: state.players.map(pl => ({
      ...pl,
      tokens: { ...pl.tokens },
      bonuses: { ...pl.bonuses },
      crafted: [...pl.crafted],
      reserved: [...pl.reserved],
      patrons: [...pl.patrons]
    }))
  };
}

function createEmptyTokens() {
  return { R: 0, B: 0, G: 0, W: 0, P: 0, Y: 0 };
}

function createEmptyBonuses() {
  return { R: 0, B: 0, G: 0, W: 0, P: 0 };
}

export function getTotalTokens(tokensObj) {
  if (!tokensObj) return 0;
  return ALL_TOKENS.reduce((sum, c) => sum + (tokensObj[c] || 0), 0);
}

export function createInitialState({
  mode = 'bot',
  difficulty = 'archmage',
  playerNames = null,
  seed = Date.now()
} = {}) {
  const parsedSeed = Number(seed);
  const safeSeed = Number.isFinite(parsedSeed) ? parsedSeed : 1337;
  const rng = mulberry32(safeSeed);
  const deck1 = shuffleWithRng(TIER1_CARDS, rng);
  const deck2 = shuffleWithRng(TIER2_CARDS, rng);
  const deck3 = shuffleWithRng(TIER3_CARDS, rng);
  const selectedPatrons = shuffleWithRng(PATRONS, rng)
    .slice(0, 3)
    .map(p => ({ ...p, claimedBy: null }));

  const names =
    playerNames && playerNames.length === 2
      ? playerNames
      : mode === 'pass_and_play'
        ? ['Pháp Sư 1', 'Pháp Sư 2']
        : ['Bạn', difficulty === 'archmage' ? 'Bot Đại Pháp Sư' : 'Bot Tập Sự'];

  return {
    mode,
    difficulty,
    seed: safeSeed,
    turnNumber: 1,
    currentPlayerIndex: 0,
    phase: 'ACTION', // 'ACTION' | 'DISCARD_TOKENS' | 'GAME_OVER'
    finalRoundTriggered: false,
    consecutivePasses: 0,
    winnerIndex: null, // 0 | 1 | 'DRAW' | null
    bank: {
      R: INITIAL_GEM_COUNT_2P,
      B: INITIAL_GEM_COUNT_2P,
      G: INITIAL_GEM_COUNT_2P,
      W: INITIAL_GEM_COUNT_2P,
      P: INITIAL_GEM_COUNT_2P,
      Y: INITIAL_GOLD_COUNT
    },
    decks: {
      1: deck1.slice(4),
      2: deck2.slice(4),
      3: deck3.slice(4)
    },
    market: {
      1: deck1.slice(0, 4),
      2: deck2.slice(0, 4),
      3: deck3.slice(0, 4)
    },
    patrons: selectedPatrons,
    players: [
      {
        index: 0,
        name: names[0],
        isBot: false,
        points: 0,
        tokens: createEmptyTokens(),
        bonuses: createEmptyBonuses(),
        crafted: [],
        reserved: [],
        patrons: []
      },
      {
        index: 1,
        name: names[1],
        isBot: mode === 'bot',
        points: 0,
        tokens: createEmptyTokens(),
        bonuses: createEmptyBonuses(),
        crafted: [],
        reserved: [],
        patrons: []
      }
    ]
  };
}

export function getEffectivePayment(player, card) {
  const pay = createEmptyTokens();
  let goldNeeded = 0;

  for (const color of GEM_COLORS) {
    const raw = card.cost[color] || 0;
    const discount = player.bonuses[color] || 0;
    const effective = Math.max(0, raw - discount);
    const held = player.tokens[color] || 0;
    if (held >= effective) {
      pay[color] = effective;
    } else {
      pay[color] = held;
      goldNeeded += effective - held;
    }
  }

  const canAfford = (player.tokens.Y || 0) >= goldNeeded;
  pay.Y = canAfford ? goldNeeded : 0;

  return { canAfford, pay, goldNeeded };
}

export function getLegalActions(state) {
  if (state.phase === 'GAME_OVER') return [];
  const player = state.players[state.currentPlayerIndex];

  if (state.phase === 'DISCARD_TOKENS') {
    const excess = getTotalTokens(player.tokens) - MAX_TOKENS_IN_HAND;
    const actions = [];
    const buildDiscardCombos = (colorIdx, remaining, current) => {
      if (remaining === 0) {
        actions.push({ type: 'DISCARD_TOKENS', tokens: { ...current } });
        return;
      }
      if (colorIdx >= ALL_TOKENS.length) return;
      const color = ALL_TOKENS[colorIdx];
      const maxTake = Math.min(player.tokens[color] || 0, remaining);
      for (let take = 0; take <= maxTake; take++) {
        if (take > 0) current[color] = take;
        else delete current[color];
        buildDiscardCombos(colorIdx + 1, remaining - take, current);
      }
      delete current[color];
    };
    if (excess > 0) buildDiscardCombos(0, excess, {});
    return actions;
  }

  const actions = [];

  // 1. Craft from Market
  for (const tier of [1, 2, 3]) {
    state.market[tier].forEach((card, index) => {
      if (card && getEffectivePayment(player, card).canAfford) {
        actions.push({ type: 'CRAFT_MARKET', tier, index });
      }
    });
  }

  // 2. Craft from Reserved
  player.reserved.forEach((card, index) => {
    if (card && getEffectivePayment(player, card).canAfford) {
      actions.push({ type: 'CRAFT_RESERVED', index });
    }
  });

  // 3. Take 3 Different (or fewer when <3 non-gold colors exist in bank)
  const availColors = GEM_COLORS.filter(c => state.bank[c] > 0);
  const takeCount = Math.min(3, availColors.length);
  if (takeCount > 0) {
    const pickCombos = (start, chosen) => {
      if (chosen.length === takeCount) {
        actions.push({ type: 'TAKE_DIFFERENT', colors: [...chosen] });
        return;
      }
      for (let i = start; i < availColors.length; i++) {
        chosen.push(availColors[i]);
        pickCombos(i + 1, chosen);
        chosen.pop();
      }
    };
    pickCombos(0, []);
  }

  // 4. Take 2 Same (bank >= 4)
  for (const color of GEM_COLORS) {
    if (state.bank[color] >= 4) {
      actions.push({ type: 'TAKE_SAME', color });
    }
  }

  // 5. Reserve Market or Deck (max 3 reserved)
  if (player.reserved.length < MAX_RESERVED_CARDS) {
    for (const tier of [1, 2, 3]) {
      state.market[tier].forEach((card, index) => {
        if (card) actions.push({ type: 'RESERVE_MARKET', tier, index });
      });
      if (state.decks[tier].length > 0) {
        actions.push({ type: 'RESERVE_DECK', tier });
      }
    }
  }

  // Deadlock fallback: allow PASS only if no other legal move exists
  if (actions.length === 0) {
    actions.push({ type: 'PASS' });
  }

  return actions;
}

function resolveEndOfTurn(next, events) {
  const player = next.players[next.currentPlayerIndex];

  // 1. Check 10-token hand limit first
  if (getTotalTokens(player.tokens) > MAX_TOKENS_IN_HAND) {
    next.phase = 'DISCARD_TOKENS';
    events.push({
      type: 'NEED_DISCARD',
      playerIndex: player.index,
      excess: getTotalTokens(player.tokens) - MAX_TOKENS_IN_HAND
    });
    return;
  }

  // 2. Patron visit (automatic, max 1 per turn)
  for (const patron of next.patrons) {
    if (patron.claimedBy !== null) continue;
    const qualifies = Object.entries(patron.req).every(
      ([color, reqAmt]) => (player.bonuses[color] || 0) >= reqAmt
    );
    if (qualifies) {
      patron.claimedBy = player.index;
      player.patrons.push(patron);
      player.points += patron.points;
      events.push({
        type: 'PATRON_CLAIMED',
        playerIndex: player.index,
        patronName: patron.name,
        points: patron.points
      });
      break;
    }
  }

  // 3. Final Round trigger check
  if (player.points >= WIN_POINTS_THRESHOLD && !next.finalRoundTriggered) {
    next.finalRoundTriggered = true;
    events.push({
      type: 'FINAL_ROUND',
      playerIndex: player.index,
      points: player.points
    });
  }

  // 4. Check Game Over (after Player 2 finishes equal turn OR mutual deadlock stalemate)
  if ((next.finalRoundTriggered && next.currentPlayerIndex === 1) || (next.consecutivePasses || 0) >= 2) {
    next.phase = 'GAME_OVER';
    const [p0, p1] = next.players;
    if (p0.points > p1.points) next.winnerIndex = 0;
    else if (p1.points > p0.points) next.winnerIndex = 1;
    else if (p0.crafted.length < p1.crafted.length) next.winnerIndex = 0;
    else if (p1.crafted.length < p0.crafted.length) next.winnerIndex = 1;
    else next.winnerIndex = 'DRAW';

    events.push({
      type: 'GAME_OVER',
      winnerIndex: next.winnerIndex
    });
    return;
  }

  // 5. Advance to next player
  next.phase = 'ACTION';
  if (next.currentPlayerIndex === 1) {
    next.currentPlayerIndex = 0;
    next.turnNumber += 1;
  } else {
    next.currentPlayerIndex = 1;
  }
}

export function applyAction(state, action) {
  if (!state || !action || !action.type) {
    return { ok: false, state, events: [], error: 'Hành động không hợp lệ.' };
  }
  if (state.phase === 'GAME_OVER') {
    return { ok: false, state, events: [], error: 'Ván đấu đã kết thúc.' };
  }

  const next = cloneState(state);
  const player = next.players[next.currentPlayerIndex];
  const events = [];

  // Phase: DISCARD_TOKENS
  if (next.phase === 'DISCARD_TOKENS') {
    if (action.type !== 'DISCARD_TOKENS' || !action.tokens) {
      return { ok: false, state, events: [], error: 'Bạn phải trả bớt nguyên liệu về tối đa 10 viên.' };
    }
    const excess = getTotalTokens(player.tokens) - MAX_TOKENS_IN_HAND;
    let totalReturned = 0;
    for (const color of ALL_TOKENS) {
      const amt = action.tokens[color] || 0;
      if (!Number.isInteger(amt) || amt < 0 || amt > (player.tokens[color] || 0)) {
        return { ok: false, state, events: [], error: 'Số lượng trả lại không hợp lệ.' };
      }
      totalReturned += amt;
    }
    if (totalReturned !== excess) {
      return { ok: false, state, events: [], error: `Cần trả đúng ${excess} viên nguyên liệu.` };
    }
    for (const color of ALL_TOKENS) {
      const amt = action.tokens[color] || 0;
      if (amt > 0) {
        player.tokens[color] -= amt;
        next.bank[color] += amt;
      }
    }
    events.push({ type: 'DISCARDED', playerIndex: player.index, tokens: { ...action.tokens } });
    resolveEndOfTurn(next, events);
    return { ok: true, state: next, events, error: null };
  }

  // Phase: ACTION
  switch (action.type) {
    case 'TAKE_DIFFERENT': {
      const colors = action.colors;
      if (!Array.isArray(colors) || colors.length === 0 || colors.length > 3) {
        return { ok: false, state, events: [], error: 'Chọn tối đa 3 màu khác nhau.' };
      }
      const unique = new Set(colors);
      if (unique.size !== colors.length) {
        return { ok: false, state, events: [], error: 'Các màu phải khác nhau.' };
      }
      const availCount = GEM_COLORS.filter(c => next.bank[c] > 0).length;
      const expected = Math.min(3, availCount);
      if (colors.length !== expected) {
        return { ok: false, state, events: [], error: `Hãy chọn đủ ${expected} màu khác nhau đang có trong kho.` };
      }
      for (const c of colors) {
        if (!GEM_COLORS.includes(c) || next.bank[c] <= 0) {
          return { ok: false, state, events: [], error: `Nguyên liệu ${c} không còn trong kho.` };
        }
      }
      for (const c of colors) {
        next.bank[c] -= 1;
        player.tokens[c] += 1;
      }
      events.push({ type: 'TAKE_DIFFERENT', playerIndex: player.index, colors: [...colors] });
      break;
    }

    case 'TAKE_SAME': {
      const color = action.color;
      if (!GEM_COLORS.includes(color)) {
        return { ok: false, state, events: [], error: 'Màu nguyên liệu không hợp lệ.' };
      }
      if (next.bank[color] < 4) {
        return { ok: false, state, events: [], error: 'Chỉ được lấy 2 viên cùng màu khi kho còn tối thiểu 4 viên.' };
      }
      next.bank[color] -= 2;
      player.tokens[color] += 2;
      events.push({ type: 'TAKE_SAME', playerIndex: player.index, color });
      break;
    }

    case 'RESERVE_MARKET': {
      const { tier, index } = action;
      if (![1, 2, 3].includes(tier)) return { ok: false, state, events: [], error: 'Tầng không hợp lệ.' };
      if (!Number.isInteger(index) || index < 0 || index >= next.market[tier].length) {
        return { ok: false, state, events: [], error: 'Vị trí thẻ không hợp lệ.' };
      }
      if (player.reserved.length >= MAX_RESERVED_CARDS) {
        return { ok: false, state, events: [], error: 'Đã giữ tối đa 3 công thức.' };
      }
      const card = next.market[tier][index];
      if (!card) return { ok: false, state, events: [], error: 'Ô thẻ trống.' };

      player.reserved.push(card);
      next.market[tier][index] = next.decks[tier].length > 0 ? next.decks[tier].pop() : null;

      let gotGold = false;
      if (next.bank.Y > 0) {
        next.bank.Y -= 1;
        player.tokens.Y += 1;
        gotGold = true;
      }
      events.push({ type: 'RESERVE_MARKET', playerIndex: player.index, card, gotGold });
      break;
    }

    case 'RESERVE_DECK': {
      const { tier } = action;
      if (![1, 2, 3].includes(tier)) return { ok: false, state, events: [], error: 'Tầng không hợp lệ.' };
      if (player.reserved.length >= MAX_RESERVED_CARDS) {
        return { ok: false, state, events: [], error: 'Đã giữ tối đa 3 công thức.' };
      }
      if (next.decks[tier].length === 0) {
        return { ok: false, state, events: [], error: 'Chồng bài tầng này đã hết.' };
      }
      const card = next.decks[tier].pop();
      player.reserved.push({ ...card, isBlindReserved: true });

      let gotGold = false;
      if (next.bank.Y > 0) {
        next.bank.Y -= 1;
        player.tokens.Y += 1;
        gotGold = true;
      }
      events.push({ type: 'RESERVE_DECK', playerIndex: player.index, tier, card, gotGold });
      break;
    }

    case 'CRAFT_MARKET': {
      const { tier, index } = action;
      if (![1, 2, 3].includes(tier)) return { ok: false, state, events: [], error: 'Tầng không hợp lệ.' };
      if (!Number.isInteger(index) || index < 0 || index >= next.market[tier].length) {
        return { ok: false, state, events: [], error: 'Vị trí thẻ không hợp lệ.' };
      }
      const card = next.market[tier][index];
      if (!card) return { ok: false, state, events: [], error: 'Không có thẻ tại ô này.' };

      const payment = getEffectivePayment(player, card);
      if (!payment.canAfford) {
        return { ok: false, state, events: [], error: 'Không đủ nguyên liệu để chế tạo.' };
      }

      for (const c of ALL_TOKENS) {
        player.tokens[c] -= payment.pay[c];
        next.bank[c] += payment.pay[c];
      }
      player.crafted.push(card);
      player.bonuses[card.bonus] += 1;
      player.points += card.points;
      next.market[tier][index] = next.decks[tier].length > 0 ? next.decks[tier].pop() : null;

      events.push({ type: 'CRAFT', playerIndex: player.index, card, payment: payment.pay, fromReserved: false });
      break;
    }

    case 'CRAFT_RESERVED': {
      const { index } = action;
      if (!Number.isInteger(index) || index < 0 || index >= player.reserved.length) {
        return { ok: false, state, events: [], error: 'Vị trí thẻ đã giữ không hợp lệ.' };
      }
      const card = player.reserved[index];
      if (!card) return { ok: false, state, events: [], error: 'Thẻ đã giữ không tồn tại.' };

      const payment = getEffectivePayment(player, card);
      if (!payment.canAfford) {
        return { ok: false, state, events: [], error: 'Không đủ nguyên liệu để chế tạo thẻ đã giữ.' };
      }

      for (const c of ALL_TOKENS) {
        player.tokens[c] -= payment.pay[c];
        next.bank[c] += payment.pay[c];
      }
      player.reserved.splice(index, 1);
      player.crafted.push(card);
      player.bonuses[card.bonus] += 1;
      player.points += card.points;

      events.push({ type: 'CRAFT', playerIndex: player.index, card, payment: payment.pay, fromReserved: true });
      break;
    }

    case 'PASS': {
      const legal = getLegalActions(state);
      if (legal.length !== 1 || legal[0].type !== 'PASS') {
        return { ok: false, state, events: [], error: 'Chỉ được bỏ lượt khi không còn nước đi hợp lệ.' };
      }
      next.consecutivePasses = (next.consecutivePasses || 0) + 1;
      events.push({ type: 'PASS', playerIndex: player.index });
      resolveEndOfTurn(next, events);
      return { ok: true, state: next, events, error: null };
    }

    default:
      return { ok: false, state, events: [], error: `Hành động chưa hỗ trợ: ${action.type}` };
  }

  next.consecutivePasses = 0;
  resolveEndOfTurn(next, events);
  return { ok: true, state: next, events, error: null };
}
