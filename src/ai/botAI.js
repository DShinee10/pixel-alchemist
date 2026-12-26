/**
 * Pixel Alchemist — Bot AI
 *
 * Pure ES module. No external dependencies.
 *
 * Public API:
 *   chooseBotAction(state, difficulty = 'archmage')
 *
 * Guarantees:
 * - Returns an action from getLegalActions(state) whenever one exists.
 * - Handles mandatory DISCARD_TOKENS phases.
 * - Never discards Gold when a lower-Gold discard is possible.
 * - Does not mutate the supplied state.
 * - Does not inspect unrevealed deck cards or opponent blind reserves.
 * - Uses deterministic tie-breaking.
 *
 * Returns null only when the engine provides no legal actions.
 */

import {
  GEM_COLORS,
  ALL_TOKENS
} from '../data/cards.js';

import {
  getEffectivePayment,
  getLegalActions,
  getTotalTokens
} from '../engine/gameEngine.js';

const WIN_POINTS = 15;
const HAND_LIMIT = 10;
const RESERVE_LIMIT = 3;
const TIERS = [1, 2, 3];

const CRAFT_TYPES = new Set([
  'CRAFT_MARKET',
  'CRAFT_RESERVED'
]);

const TAKE_TYPES = new Set([
  'TAKE_DIFFERENT',
  'TAKE_SAME'
]);

const RESERVE_TYPES = new Set([
  'RESERVE_MARKET',
  'RESERVE_DECK'
]);

/**
 * Select the highest-scoring existing action.
 * Equal scores preserve the engine's original action order.
 */
function bestAction(actions, evaluate) {
  let best = actions[0] || null;
  let bestScore = -Infinity;

  for (const action of actions) {
    const score = evaluate(action);

    if (Number.isFinite(score) && score > bestScore) {
      best = action;
      bestScore = score;
    }
  }

  return best;
}

function getMarketCards(state) {
  const result = [];

  for (const tier of TIERS) {
    state.market[tier].forEach((card, index) => {
      if (card) {
        result.push({
          card,
          tier,
          index,
          reserved: false
        });
      }
    });
  }

  return result;
}

function getTargets(state, player) {
  const targets = getMarketCards(state);

  player.reserved.forEach((card, index) => {
    if (card) {
      targets.push({
        card,
        index,
        reserved: true
      });
    }
  });

  return targets;
}

function getActionCard(state, player, action) {
  switch (action.type) {
    case 'CRAFT_MARKET':
    case 'RESERVE_MARKET':
      return state.market[action.tier][action.index];

    case 'CRAFT_RESERVED':
      return player.reserved[action.index];

    default:
      return null;
  }
}

function marketKey(tier, index) {
  return `${tier}:${index}`;
}

function withTokens(player, tokens) {
  return {
    ...player,
    tokens
  };
}

function subtractTokens(tokens, payment) {
  const next = { ...tokens };

  for (const color of ALL_TOKENS) {
    next[color] = (next[color] || 0) - (payment[color] || 0);
  }

  return next;
}

function tokensAfterTake(tokens, action) {
  const next = { ...tokens };

  if (action.type === 'TAKE_DIFFERENT') {
    for (const color of action.colors) {
      next[color] = (next[color] || 0) + 1;
    }
  } else if (action.type === 'TAKE_SAME') {
    next[action.color] = (next[action.color] || 0) + 2;
  }

  return next;
}

function tokensAfterReserve(tokens, bank) {
  return {
    ...tokens,
    Y: (tokens.Y || 0) + (bank.Y > 0 ? 1 : 0)
  };
}

function sameTokens(a, b) {
  return ALL_TOKENS.every(
    color => (a[color] || 0) === (b[color] || 0)
  );
}

function effectiveCost(player, card) {
  let total = 0;

  for (const color of GEM_COLORS) {
    total += Math.max(
      0,
      (card.cost[color] || 0) - (player.bonuses[color] || 0)
    );
  }

  return total;
}

/**
 * Number of additional tokens needed after discounts and Gold.
 */
function missingTokens(player, card) {
  const payment = getEffectivePayment(player, card);

  return Math.max(
    0,
    payment.goldNeeded - (player.tokens.Y || 0)
  );
}

function afterCraft(player, card) {
  const payment = getEffectivePayment(player, card);

  return {
    ...player,
    tokens: subtractTokens(player.tokens, payment.pay),
    bonuses: {
      ...player.bonuses,
      [card.bonus]: (player.bonuses[card.bonus] || 0) + 1
    },
    points: player.points + card.points,
    crafted: [...player.crafted, card]
  };
}

/**
 * Match the engine's first-eligible Patron rule.
 */
function eligiblePatron(patrons, bonuses) {
  return patrons.find(patron => {
    if (patron.claimedBy !== null) return false;

    return Object.entries(patron.req).every(
      ([color, required]) => (bonuses[color] || 0) >= required
    );
  }) || null;
}

function patronDistance(patron, bonuses) {
  let distance = 0;

  for (const [color, required] of Object.entries(patron.req)) {
    distance += Math.max(0, required - (bonuses[color] || 0));
  }

  return distance;
}

/**
 * Reward bonuses that advance one or more available Patrons.
 * Nearby Patrons receive substantially greater weight.
 */
function patronProgress(patrons, player, bonus) {
  let score = 0;

  for (const patron of patrons) {
    if (patron.claimedBy !== null) continue;

    const required = patron.req[bonus] || 0;
    const owned = player.bonuses[bonus] || 0;

    if (owned >= required) continue;

    const distance = patronDistance(patron, player.bonuses);

    if (distance === 1) {
      score += 12;
    } else if (distance === 2) {
      score += 9;
    } else if (distance === 3) {
      score += 6;
    } else {
      score += 3;
    }
  }

  return score;
}

/**
 * Estimate how useful a permanent discount will be across
 * the visible market and the bot's reserved cards.
 */
function discountValue(player, targets, bonus, excludedCard) {
  let demand = 0;

  for (const target of targets) {
    const card = target.card;

    if (card === excludedCard) continue;

    const remaining =
      (card.cost[bonus] || 0) - (player.bonuses[bonus] || 0);

    if (remaining <= 0) continue;

    const distance = missingTokens(player, card);

    demand +=
      (target.reserved ? 1.7 : 1) *
      (1 + card.points * 0.18) /
      (1 + distance * 0.24);
  }

  // Permanent bonuses have greater long-term value early on.
  const stageWeight =
    player.points >= 12 ? 0.25 :
    player.points >= 9 ? 0.55 :
    player.crafted.length >= 6 ? 0.8 :
    1.25;

  return Math.min(12, demand * 1.7) * stageWeight;
}

/**
 * Precompute strategic properties that do not change when
 * comparing different token hands for the same player.
 */
function buildPlans(state, player, targets) {
  const plans = [];

  for (const target of targets) {
    const card = target.card;
    const cost = effectiveCost(player, card);

    const nextBonuses = {
      ...player.bonuses,
      [card.bonus]: (player.bonuses[card.bonus] || 0) + 1
    };

    const patron = eligiblePatron(state.patrons, nextBonuses);
    const patronPoints = patron ? patron.points : 0;
    const gain = card.points + patronPoints;

    const engine = discountValue(
      player,
      targets,
      card.bonus,
      card
    );

    const synergy = patronProgress(
      state.patrons,
      player,
      card.bonus
    );

    const finishing = player.points + gain >= WIN_POINTS;
    const lateGame = player.points >= 10;

    const value =
      12 +
      card.points * (lateGame ? 17 : 12) +
      patronPoints * 15 +
      engine +
      synergy * 0.8 +
      (target.reserved ? 4 : 0) +
      (finishing ? 65 : 0) -
      cost * 0.75;

    plans.push({
      ...target,
      cost,
      gain,
      engine,
      synergy,
      finishing,
      value
    });
  }

  return plans;
}

/**
 * Evaluate a hand against multiple attractive targets.
 * Gold substitutes for missing colors through engine payment logic.
 *
 * Cards costing more than ten effective tokens cannot currently
 * be purchased without additional permanent discounts.
 */
function evaluateHand(player, tokens, plans) {
  const candidate = withTokens(player, tokens);

  let first = 0;
  let second = 0;
  let third = 0;
  let diversity = 0;

  for (const color of GEM_COLORS) {
    if ((tokens[color] || 0) > 0) diversity++;
  }

  for (const plan of plans) {
    if (plan.cost > HAND_LIMIT) continue;

    const payment = getEffectivePayment(candidate, plan.card);

    const missing = Math.max(
      0,
      payment.goldNeeded - (tokens.Y || 0)
    );

    let score = plan.value / (1 + missing * 0.62);

    if (missing === 0) {
      score += 14 + plan.gain * 2;

      // Prefer purchases that preserve flexible Gold.
      score -= payment.goldNeeded * 1.1;
    } else if (missing === 1) {
      score += 5;
    }

    if (score > first) {
      third = second;
      second = first;
      first = score;
    } else if (score > second) {
      third = second;
      second = score;
    } else if (score > third) {
      third = score;
    }
  }

  return (
    first +
    second * 0.32 +
    third * 0.12 +
    diversity * 0.35 +
    (tokens.Y || 0) * 1.8
  );
}

/**
 * Restrict discard choices to the minimum possible Gold loss.
 * This is a hard constraint, independent of heuristic weights.
 */
function protectGold(actions) {
  let minimum = Infinity;

  for (const action of actions) {
    minimum = Math.min(minimum, action.tokens.Y || 0);
  }

  return actions.filter(
    action => (action.tokens.Y || 0) === minimum
  );
}

/**
 * Evaluate the best post-discard hand for a hypothetical take
 * or reservation. Use the engine itself for discard enumeration.
 */
function bestRetainedHand(state, player, tokens, evaluate) {
  if (getTotalTokens(tokens) <= HAND_LIMIT) {
    return {
      tokens,
      score: evaluate(tokens)
    };
  }

  const players = [...state.players];
  players[state.currentPlayerIndex] = withTokens(player, tokens);

  const discardState = {
    ...state,
    players,
    phase: 'DISCARD_TOKENS'
  };

  const legalDiscards = protectGold(
    getLegalActions(discardState)
  );

  let bestTokens = tokens;
  let bestScore = -Infinity;

  for (const discard of legalDiscards) {
    const retained = subtractTokens(tokens, discard.tokens);
    const score = evaluate(retained);

    if (score > bestScore) {
      bestTokens = retained;
      bestScore = score;
    }
  }

  return {
    tokens: bestTokens,
    score: bestScore
  };
}

/**
 * Apprentice targets the cheapest effective market recipe.
 * Ties favor fewer missing tokens, then higher prestige.
 */
function cheapestMarketCard(state, player) {
  let best = null;
  let bestCost = Infinity;
  let bestMissing = Infinity;

  for (const { card } of getMarketCards(state)) {
    const cost = effectiveCost(player, card);
    const missing = missingTokens(player, card);

    if (
      cost < bestCost ||
      (cost === bestCost && missing < bestMissing) ||
      (
        cost === bestCost &&
        missing === bestMissing &&
        card.points > (best ? best.points : -1)
      )
    ) {
      best = card;
      bestCost = cost;
      bestMissing = missing;
    }
  }

  return best;
}

function apprenticeHandScore(player, tokens, target) {
  const candidate = withTokens(player, tokens);

  let score = (tokens.Y || 0) * 3;
  let diversity = 0;

  for (const color of GEM_COLORS) {
    if ((tokens[color] || 0) > 0) diversity++;
  }

  if (target) {
    const missing = missingTokens(candidate, target);

    score -= missing * 100;

    if (missing === 0) score += 40;
  }

  return score + diversity + getTotalTokens(tokens) * 0.2;
}

function chooseDiscard(state, player, actions, apprentice) {
  const candidates = protectGold(actions);

  if (apprentice) {
    const target =
      cheapestMarketCard(state, player) ||
      player.reserved.find(Boolean) ||
      null;

    return bestAction(candidates, action => {
      const tokens = subtractTokens(player.tokens, action.tokens);

      return apprenticeHandScore(player, tokens, target);
    });
  }

  const targets = getTargets(state, player);
  const plans = buildPlans(state, player, targets);

  return bestAction(candidates, action => {
    const tokens = subtractTokens(player.tokens, action.tokens);

    return evaluateHand(player, tokens, plans);
  });
}

function chooseApprentice(state, player, actions) {
  const crafts = actions.filter(
    action => CRAFT_TYPES.has(action.type)
  );

  if (crafts.length > 0) {
    return bestAction(crafts, action => {
      const card = getActionCard(state, player, action);
      const payment = getEffectivePayment(player, card);

      // Prestige strictly dominates all tie-breakers.
      return (
        card.points * 1000 -
        getTotalTokens(payment.pay) * 3 -
        payment.goldNeeded * 2 +
        (action.type === 'CRAFT_RESERVED' ? 1 : 0)
      );
    });
  }

  const takes = actions.filter(
    action => TAKE_TYPES.has(action.type)
  );

  const target =
    cheapestMarketCard(state, player) ||
    player.reserved.find(Boolean) ||
    null;

  const evaluate = tokens =>
    apprenticeHandScore(player, tokens, target);

  let bestTake = null;
  let bestTakeScore = -Infinity;

  for (const action of takes) {
    const tokens = tokensAfterTake(player.tokens, action);

    const retained = bestRetainedHand(
      state,
      player,
      tokens,
      evaluate
    );

    const score =
      retained.score -
      (sameTokens(retained.tokens, player.tokens) ? 1000 : 0);

    if (score > bestTakeScore) {
      bestTake = action;
      bestTakeScore = score;
    }
  }

  const reservations = actions.filter(
    action => RESERVE_TYPES.has(action.type)
  );

  if (
    bestTake &&
    (
      bestTakeScore > evaluate(player.tokens) ||
      reservations.length === 0 ||
      state.bank.Y === 0
    )
  ) {
    return bestTake;
  }

  if (reservations.length > 0) {
    return bestAction(reservations, action => {
      if (action.type === 'RESERVE_DECK') {
        return -100 - action.tier;
      }

      const card = getActionCard(state, player, action);

      return (
        card.points * 4 -
        missingTokens(player, card) * 3 -
        effectiveCost(player, card)
      );
    });
  }

  return bestTake || actions[0];
}

/**
 * Determine whether a card can be afforded after a legal
 * acquisition, while respecting the ten-token hand limit.
 *
 * If an affordable payment requires at most ten tokens,
 * any excess non-payment tokens can be discarded.
 */
function canAffordAfterAcquisition(player, card, tokens) {
  const candidate = withTokens(player, tokens);
  const payment = getEffectivePayment(candidate, card);

  return (
    payment.canAfford &&
    getTotalTokens(payment.pay) <= HAND_LIMIT
  );
}

/**
 * Analyze public opponent threats.
 *
 * urgency 2: The opponent can craft immediately.
 * urgency 1: One legal setup action makes the card affordable.
 *
 * Setup actions include:
 * - Taking different colors.
 * - Taking two identical colors.
 * - Reserving for Gold.
 * - Buying a discount-producing card.
 *
 * Opponent blind-reserved cards are deliberately ignored.
 */
function analyzeThreats(state, opponent) {
  const threats = new Map();

  const opponentState = {
    ...state,
    currentPlayerIndex: opponent.index,
    phase: 'ACTION'
  };

  const publicOpponent = {
    ...opponent,
    reserved: opponent.reserved.map(card =>
      card && card.isBlindReserved ? null : card
    )
  };

  const publicPlayers = [...state.players];
  publicPlayers[opponent.index] = publicOpponent;
  opponentState.players = publicPlayers;

  const actions = getLegalActions(opponentState);

  const takeHands = actions
    .filter(action => TAKE_TYPES.has(action.type))
    .map(action => tokensAfterTake(opponent.tokens, action));

  const canReserveGold =
    state.bank.Y > 0 &&
    opponent.reserved.length < RESERVE_LIMIT &&
    actions.some(action => RESERVE_TYPES.has(action.type));

  const goldHand = canReserveGold
    ? tokensAfterReserve(opponent.tokens, state.bank)
    : null;

  const discountSetups = [];

  for (const action of actions) {
    if (!CRAFT_TYPES.has(action.type)) continue;

    const card = getActionCard(state, publicOpponent, action);

    if (!card) continue;

    discountSetups.push({
      card,
      player: afterCraft(publicOpponent, card)
    });
  }

  for (const target of getMarketCards(state)) {
    const { card, tier, index } = target;

    if (card.points < 3) continue;

    let urgency = 0;

    if (getEffectivePayment(opponent, card).canAfford) {
      urgency = 2;
    } else {
      const reachableByTake = takeHands.some(tokens =>
        canAffordAfterAcquisition(opponent, card, tokens)
      );

      const reachableByGold =
        goldHand &&
        canAffordAfterAcquisition(opponent, card, goldHand);

      const reachableByDiscount = discountSetups.some(setup => {
        if (setup.card === card) return false;

        return getEffectivePayment(
          setup.player,
          card
        ).canAfford;
      });

      if (
        reachableByTake ||
        reachableByGold ||
        reachableByDiscount
      ) {
        urgency = 1;
      }
    }

    if (urgency === 0) continue;

    const bonuses = {
      ...opponent.bonuses,
      [card.bonus]: (opponent.bonuses[card.bonus] || 0) + 1
    };

    const patron = eligiblePatron(state.patrons, bonuses);
    const gain = card.points + (patron ? patron.points : 0);

    threats.set(marketKey(tier, index), {
      urgency,
      gain,
      winning: opponent.points + gain >= WIN_POINTS
    });
  }

  return threats;
}

/**
 * Favor blocking immediately affordable threats over possible
 * future purchases. Winning threats receive an additional bonus.
 */
function blockingValue(threat) {
  if (!threat) return 0;

  return (
    (threat.urgency === 2 ? 80 : 43) +
    threat.gain * 6 +
    (threat.winning ? 100 : 0)
  );
}

/**
 * Score the actual result when Player 2 completes the game.
 * Prestige and crafted-card tie-breakers match the engine.
 */
function finalResultScore(points, craftedCount, opponent) {
  const difference = points - opponent.points;
  const cardAdvantage = opponent.crafted.length - craftedCount;

  if (difference > 0) {
    return 100000 + difference * 100 + cardAdvantage;
  }

  if (difference < 0) {
    return -100000 + difference * 100 + cardAdvantage;
  }

  if (cardAdvantage > 0) return 100000 + cardAdvantage;
  if (cardAdvantage < 0) return -100000 + cardAdvantage;

  return 0;
}

/**
 * Consider all legal moves on Player 2's last turn.
 * A non-craft may preserve a winning crafted-card tie-breaker.
 */
function chooseFinalReply(state, player, opponent, actions) {
  return bestAction(actions, action => {
    const crafting = CRAFT_TYPES.has(action.type);
    const card = crafting
      ? getActionCard(state, player, action)
      : null;

    const bonuses = card
      ? {
          ...player.bonuses,
          [card.bonus]: (player.bonuses[card.bonus] || 0) + 1
        }
      : player.bonuses;

    const patron = eligiblePatron(state.patrons, bonuses);

    const points =
      player.points +
      (card ? card.points : 0) +
      (patron ? patron.points : 0);

    const craftedCount =
      player.crafted.length + (crafting ? 1 : 0);

    return finalResultScore(points, craftedCount, opponent);
  });
}

/**
 * Value a purchase using immediate points, Patron eligibility,
 * engine growth, resource efficiency, and remaining opportunities.
 */
function scoreCraft(context, action) {
  const {
    state,
    player,
    opponent,
    targets,
    threats
  } = context;

  const card = getActionCard(state, player, action);
  const payment = getEffectivePayment(player, card);
  const next = afterCraft(player, card);

  const patron = eligiblePatron(state.patrons, next.bonuses);
  const patronPoints = patron ? patron.points : 0;
  const gain = card.points + patronPoints;
  const projectedPoints = player.points + gain;

  const threat = action.type === 'CRAFT_MARKET'
    ? threats.get(marketKey(action.tier, action.index))
    : null;

  const engine = discountValue(
    player,
    targets,
    card.bonus,
    card
  );

  const synergy = patronProgress(
    state.patrons,
    player,
    card.bonus
  );

  const lateGame =
    player.points >= 10 || opponent.points >= 12;

  let score =
    21 +
    card.points * (lateGame ? 24 : 15) +
    patronPoints * 22 +
    engine * 1.4 +
    synergy -
    getTotalTokens(payment.pay) * 1.3 -
    payment.goldNeeded * 2.2 +
    blockingValue(threat) +
    (action.type === 'CRAFT_RESERVED' ? 3 : 0);

  // Early, inexpensive discounts provide long-term tempo.
  if (player.crafted.length < 5 && player.points < 8) {
    score += Math.max(0, 5 - getTotalTokens(payment.pay)) * 2;
  }

  // Examine the best remaining visible follow-up purchase.
  let followUp = 0;

  for (const target of targets) {
    if (target.card === card) continue;

    const missing = missingTokens(next, target.card);

    const value =
      (target.card.points * 5 + 4) /
      (1 + missing);

    followUp = Math.max(followUp, value);
  }

  score += followUp * 0.65;

  if (projectedPoints >= WIN_POINTS) {
    if (player.index === 1) {
      return finalResultScore(
        projectedPoints,
        next.crafted.length,
        opponent
      );
    }

    // Player 1 triggers the final round.
    // Maximize the lead before Player 2's reply.
    score += 10000 + projectedPoints * 100;
  }

  return score;
}

/**
 * Score token selections using the strongest achievable
 * post-discard hand across multiple strategic targets.
 */
function scoreTake(context, action) {
  const {
    state,
    player,
    evaluate,
    currentHandScore
  } = context;

  const tokens = tokensAfterTake(player.tokens, action);

  const retained = bestRetainedHand(
    state,
    player,
    tokens,
    evaluate
  );

  const improvement = retained.score - currentHandScore;

  const netTokens =
    getTotalTokens(retained.tokens) -
    getTotalTokens(player.tokens);

  let score =
    6 +
    improvement * 1.25 +
    netTokens * 1.3;

  // Avoid taking tokens only to return the same tokens.
  if (sameTokens(retained.tokens, player.tokens)) {
    score -= 200;
  }

  return score;
}

/**
 * Reserve strategically for denial, an important personal
 * target, or a useful Gold token.
 *
 * Blind reservations are fallback moves. The AI never reads
 * deck contents to predict which blind card will be drawn.
 */
function scoreReserve(context, action) {
  const {
    state,
    player,
    threats,
    plans,
    evaluate,
    currentHandScore
  } = context;

  const tokens = tokensAfterReserve(player.tokens, state.bank);

  const retained = bestRetainedHand(
    state,
    player,
    tokens,
    evaluate
  );

  const improvement = retained.score - currentHandScore;
  const goldAvailable = state.bank.Y > 0;
  const remainingSlots = RESERVE_LIMIT - player.reserved.length;

  let score =
    1 +
    improvement * 0.85 +
    (goldAvailable ? 5 : -6) -
    (remainingSlots === 1 ? 8 : 0);

  if (action.type === 'RESERVE_DECK') {
    const preferredTier =
      player.points >= 10 ? 3 :
      player.crafted.length >= 5 ? 2 :
      1;

    return score - 12 - Math.abs(action.tier - preferredTier);
  }

  const key = marketKey(action.tier, action.index);
  const threat = threats.get(key);
  const card = getActionCard(state, player, action);

  const plan = plans.find(candidate =>
    !candidate.reserved &&
    candidate.tier === action.tier &&
    candidate.index === action.index
  );

  const distance = missingTokens(player, card);
  const affordable = distance === 0;

  score += blockingValue(threat);

  if (plan) {
    score += plan.value * 0.22 / (1 + distance * 0.3);

    if (plan.finishing && distance <= 2) {
      score += 20;
    }

    if (plan.cost > HAND_LIMIT && !threat) {
      score -= 12;
    }
  }

  // Buying an affordable card already denies it to the opponent.
  if (affordable) score -= 35;

  // Avoid filling the reserve with distant speculative targets.
  if (!threat && distance >= 5) {
    score -= 8;
  }

  return score;
}

function chooseArchmage(state, player, opponent, actions) {
  if (state.finalRoundTriggered && player.index === 1) {
    return chooseFinalReply(state, player, opponent, actions);
  }

  const targets = getTargets(state, player);
  const plans = buildPlans(state, player, targets);
  const threats = analyzeThreats(state, opponent);

  // Cache equivalent hands reached through different moves.
  const handCache = new Map();

  const evaluate = tokens => {
    const key = ALL_TOKENS.map(
      color => tokens[color] || 0
    ).join(',');

    if (!handCache.has(key)) {
      handCache.set(key, evaluateHand(player, tokens, plans));
    }

    return handCache.get(key);
  };

  const context = {
    state,
    player,
    opponent,
    targets,
    plans,
    threats,
    evaluate,
    currentHandScore: evaluate(player.tokens)
  };

  /*
   * An already eligible Patron can occasionally be claimed on
   * a non-craft turn when multiple Patrons qualified previously.
   */
  const automaticPatron = eligiblePatron(
    state.patrons,
    player.bonuses
  );

  return bestAction(actions, action => {
    if (CRAFT_TYPES.has(action.type)) {
      return scoreCraft(context, action);
    }

    let score;

    if (TAKE_TYPES.has(action.type)) {
      score = scoreTake(context, action);
    } else if (RESERVE_TYPES.has(action.type)) {
      score = scoreReserve(context, action);
    } else {
      return -1000000;
    }

    if (automaticPatron) {
      const projectedPoints = player.points + automaticPatron.points;

      if (projectedPoints >= WIN_POINTS) {
        if (player.index === 1) {
          return finalResultScore(
            projectedPoints,
            player.crafted.length,
            opponent
          );
        }

        score += 10000 + projectedPoints * 100;
      }

      score += automaticPatron.points * 22;
    }

    return score;
  });
}

/**
 * Choose a legal action for the current player.
 *
 * @param {object} state Current immutable-friendly engine state.
 * @param {'apprentice'|'archmage'} difficulty AI difficulty.
 * @returns {object|null} An existing legal action, or null when
 *                         the engine exposes no legal moves.
 */
export function chooseBotAction(state, difficulty = 'archmage') {
  const actions = getLegalActions(state);

  if (actions.length === 0) return null;
  if (actions.length === 1) return actions[0];

  const player = state.players[state.currentPlayerIndex];
  const opponent = state.players[1 - state.currentPlayerIndex];
  const apprentice = difficulty === 'apprentice';

  if (state.phase === 'DISCARD_TOKENS') {
    return chooseDiscard(state, player, actions, apprentice);
  }

  if (apprentice) {
    return chooseApprentice(state, player, actions);
  }

  return chooseArchmage(state, player, opponent, actions);
}
