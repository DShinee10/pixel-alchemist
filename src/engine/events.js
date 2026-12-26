/**
 * Optional "World Events" for Pixel Alchemist.
 *
 * Every EVENT_INTERVAL rounds something happens to the table before the round
 * starts. Events only rearrange what is already in the game (tokens, cards,
 * Patrons); they never change a rule, so gameEngine.js and botAI.js work
 * unmodified and tokens are always conserved.
 *
 * Everything is derived from the game seed, so upcoming events can be
 * announced ahead of time and a seed always replays the same way.
 */

import { GEM_COLORS, GEM_META, PATRONS } from '../data/cards.js';
import { getTotalTokens, MAX_TOKENS_IN_HAND } from './gameEngine.js';

export const EVENT_INTERVAL = 4;
export const TAX_THRESHOLD = 6;
const TAX_AMOUNT = 2;
const TIERS = [1, 2, 3];

// =========================================================================
// SMALL HELPERS
// =========================================================================
function createRng(seed, salt) {
  let a = (Math.imul((seed >>> 0) ^ 0x9e3779b9, 2654435761) + Math.imul(salt, 40503)) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (items, rng) => items[Math.floor(rng() * items.length)];

function cloneTable(state) {
  return {
    ...state,
    bank: { ...state.bank },
    decks: { 1: [...state.decks[1]], 2: [...state.decks[2]], 3: [...state.decks[3]] },
    market: { 1: [...state.market[1]], 2: [...state.market[2]], 3: [...state.market[3]] },
    patrons: state.patrons.map(p => ({ ...p })),
    players: state.players.map(pl => ({ ...pl, tokens: { ...pl.tokens } }))
  };
}

/** Move one token; returns false when the bank or the hand limit forbids it. */
function giveToken(table, player, color, moves) {
  if (table.bank[color] <= 0 || getTotalTokens(player.tokens) >= MAX_TOKENS_IN_HAND) return false;
  table.bank[color] -= 1;
  player.tokens[color] += 1;
  moves.push({ color, from: 'bank', to: player.index });
  return true;
}

function returnToken(table, player, color, moves) {
  player.tokens[color] -= 1;
  table.bank[color] += 1;
  moves.push({ color, from: player.index, to: 'bank' });
}

const mostHeldGem = player =>
  GEM_COLORS.reduce((best, c) => (player.tokens[c] > player.tokens[best] ? c : best));

/** Whoever is behind is served first when the bank runs short; ties favor the second player. */
const trailingFirst = players => [...players].sort((a, b) => a.points - b.points || b.index - a.index);

/** Swap a face-up card for the next one in its deck; the old card goes to the bottom. */
function replaceMarketCard(table, tier, slot) {
  const old = table.market[tier][slot];
  if (!old || table.decks[tier].length === 0) return false;
  table.market[tier][slot] = table.decks[tier].pop();
  table.decks[tier].unshift(old);
  return true;
}

const listGems = colors => colors.map(c => GEM_META[c].short).join(' + ');

function describeGifts(table, moves) {
  const lines = table.players
    .map(pl => ({ pl, colors: moves.filter(m => m.to === pl.index).map(m => m.color) }))
    .filter(({ colors }) => colors.length > 0)
    .map(({ pl, colors }) => `${pl.name} nhận ${listGems(colors)}`);
  return lines.length > 0 ? `${lines.join('; ')}.` : 'Kho đã cạn hoặc tay đã đầy, không ai nhận được gì.';
}

// =========================================================================
// EVENTS — `forecast` is shown in advance, `apply` mutates a cloned table and
// returns the sentence describing what actually happened.
// =========================================================================
export const GAME_EVENTS = Object.freeze([
  {
    id: 'star_rain',
    name: 'Mưa Sao Băng',
    icon: 'star',
    forecast: () => 'Mỗi người nhận 1 Tinh Chất Vàng.',
    apply(table, { moves }) {
      trailingFirst(table.players).forEach(pl => giveToken(table, pl, 'Y', moves));
      return describeGifts(table, moves);
    }
  },
  {
    id: 'market_day',
    name: 'Phiên Chợ Mới',
    icon: 'stall',
    forecast: tier => `Toàn bộ thẻ Tầng ${tier} trên chợ được thay mới.`,
    apply(table, { tier }) {
      // Never redraw a card that has just been put back
      const fresh = Math.min(table.market[tier].length, table.decks[tier].length);
      let replaced = 0;
      for (let slot = 0; slot < fresh; slot++) {
        if (replaceMarketCard(table, tier, slot)) replaced++;
      }
      return replaced > 0 ? `Tầng ${tier} vừa bày ${replaced} thẻ mới.` : `Tầng ${tier} đã hết thẻ mới, chợ giữ nguyên.`;
    }
  },
  {
    id: 'new_patron',
    name: 'Khách Quý Ghé Thăm',
    icon: 'crown',
    forecast: () => 'Một Bậc Thầy mới đến thay người đã được mời, hoặc người khó mời nhất.',
    apply(table, { rng }) {
      const met = new Set([...table.patrons, ...table.players.flatMap(pl => pl.patrons)].map(p => p.id));
      const newcomers = PATRONS.filter(p => !met.has(p.id));
      if (newcomers.length === 0) return 'Mọi Bậc Thầy đều đã ghé qua, không có khách mới.';

      const missing = (patron, pl) => Object.entries(patron.req)
        .reduce((sum, [c, need]) => sum + Math.max(0, need - (pl.bonuses[c] || 0)), 0);
      // Claimed Patrons leave first; otherwise the one furthest from both players
      const difficulty = p => (p.claimedBy !== null ? Infinity : Math.min(...table.players.map(pl => missing(p, pl))));
      const slot = table.patrons.reduce((best, p, i) => (difficulty(p) > difficulty(table.patrons[best]) ? i : best), 0);
      const leaving = table.patrons[slot];
      const arriving = pick(newcomers, rng);
      table.patrons[slot] = { ...arriving, claimedBy: null };
      return `${arriving.name} đến thay ${leaving.name}.`;
    }
  },
  {
    id: 'guild_tax',
    name: 'Thuế Hội Giả Kim',
    icon: 'scales',
    forecast: () => `Ai cầm từ ${TAX_THRESHOLD} viên trở lên phải nộp lại ${TAX_AMOUNT} viên (không tính Vàng).`,
    apply(table, { moves }) {
      const lines = [];
      for (const pl of table.players) {
        if (getTotalTokens(pl.tokens) < TAX_THRESHOLD) continue;
        const paid = [];
        for (let i = 0; i < TAX_AMOUNT; i++) {
          const color = mostHeldGem(pl);
          returnToken(table, pl, color, moves);
          paid.push(color);
        }
        lines.push(`${pl.name} nộp ${listGems(paid)}`);
      }
      return lines.length > 0 ? `${lines.join('; ')}.` : `Không ai cầm từ ${TAX_THRESHOLD} viên, Hội ra về tay trắng.`;
    }
  },
  {
    id: 'black_cat',
    name: 'Mèo Đen Nghịch Ngợm',
    icon: 'cat',
    forecast: () => 'Mỗi tầng chợ bị đổi 1 thẻ ngẫu nhiên.',
    apply(table, { rng }) {
      const replaced = TIERS.filter(tier => {
        const slots = table.market[tier].flatMap((card, slot) => (card ? [slot] : []));
        return slots.length > 0 && replaceMarketCard(table, tier, pick(slots, rng));
      });
      return replaced.length > 0
        ? `Mèo đánh đổ 1 thẻ ở Tầng ${replaced.join(', ')}.`
        : 'Các chồng bài đã hết, mèo bỏ đi.';
    }
  },
  {
    id: 'kind_witch',
    name: 'Phù Thủy Tốt Bụng',
    icon: 'hat',
    forecast: () => 'Người ít điểm hơn nhận 2 viên ngẫu nhiên. Hòa điểm thì mỗi người 1 viên.',
    apply(table, { rng, moves }) {
      const [behind, ahead] = trailingFirst(table.players);
      const giveRandom = pl => {
        const available = GEM_COLORS.filter(c => table.bank[c] > 0);
        if (available.length > 0) giveToken(table, pl, pick(available, rng), moves);
      };
      giveRandom(behind);
      giveRandom(behind.points === ahead.points ? ahead : behind);
      return describeGifts(table, moves);
    }
  },
  {
    id: 'swap_meet',
    name: 'Hội Đổi Đồ',
    icon: 'swap',
    forecast: () => 'Mỗi người đổi 1 viên có nhiều nhất lấy 1 viên mình đang thiếu nhất.',
    apply(table, { moves }) {
      const lines = [];
      for (const pl of trailingFirst(table.players)) {
        const spare = mostHeldGem(pl);
        const wanted = GEM_COLORS
          .filter(c => table.bank[c] > 0 && pl.tokens[c] < pl.tokens[spare])
          .sort((a, b) => pl.tokens[a] + pl.bonuses[a] - pl.tokens[b] - pl.bonuses[b])[0];
        if (!wanted) continue;
        returnToken(table, pl, spare, moves);
        giveToken(table, pl, wanted, moves);
        lines.push(`${pl.name} đổi ${GEM_META[spare].short} lấy ${GEM_META[wanted].short}`);
      }
      return lines.length > 0 ? `${lines.join('; ')}.` : 'Không ai có gì để đổi.';
    }
  }
].map(Object.freeze));

// =========================================================================
// SCHEDULE
// =========================================================================
export function isEventRound(turnNumber) {
  return turnNumber > 0 && turnNumber % EVENT_INTERVAL === 0;
}

/** The event planned for a given event round. All events appear once before any repeats. */
export function getScheduledEvent(seed, round) {
  const order = [...GAME_EVENTS];
  const orderRng = createRng(seed, 0);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(orderRng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const event = order[(round / EVENT_INTERVAL - 1) % order.length];
  const tier = pick(TIERS, createRng(seed, round));
  return { event, round, tier, forecast: event.forecast(tier) };
}

/** The next event strictly after `turnNumber`, for the forecast panel. */
export function getUpcomingEvent(seed, turnNumber) {
  const round = (Math.floor(turnNumber / EVENT_INTERVAL) + 1) * EVENT_INTERVAL;
  return { ...getScheduledEvent(seed, round), roundsLeft: round - turnNumber };
}

/**
 * Resolve the event scheduled for the current round. Pure: returns a new state.
 * `moves` uses the same { color, from, to } shape as token animations.
 */
export function applyScheduledEvent(state) {
  const { event, tier } = getScheduledEvent(state.seed, state.turnNumber);
  const next = cloneTable(state);
  const moves = [];
  const summary = event.apply(next, { tier, moves, rng: createRng(state.seed, state.turnNumber + 1000) });
  return { state: next, event, moves, summary };
}
