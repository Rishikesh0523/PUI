// Node.js version of the poker game engine
const crypto = require('crypto');

// Poker utilities
const createDeck = () => {
  const suits = ['hearts', 'diamonds', 'clubs', 'spades'];
  const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const deck = [];

  suits.forEach(suit => {
    ranks.forEach(rank => {
      deck.push({
        suit,
        rank,
        id: `${rank}_${suit}`
      });
    });
  });

  return deck;
};

const shuffleDeck = (deck) => {
  const shuffled = [...deck];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
};

const getRankValue = (rank) => {
  switch (rank) {
    case 'A': return 14;
    case 'K': return 13;
    case 'Q': return 12;
    case 'J': return 11;
    default: return parseInt(rank);
  }
};

const isStraight = (ranks) => {
  const sortedRanks = [...ranks].sort((a, b) => a - b);
  
  for (let i = 1; i < sortedRanks.length; i++) {
    if (sortedRanks[i] !== sortedRanks[i - 1] + 1) {
      break;
    }
    if (i === sortedRanks.length - 1) return true;
  }
  
  if (sortedRanks.includes(14) && sortedRanks.includes(2) && sortedRanks.includes(3) && 
      sortedRanks.includes(4) && sortedRanks.includes(5)) {
    return true;
  }
  
  return false;
};

const isFlush = (cards) => {
  const suit = cards[0].suit;
  return cards.every(card => card.suit === suit);
};

const countRanks = (cards) => {
  const counts = new Map();
  cards.forEach(card => {
    const value = getRankValue(card.rank);
    counts.set(value, (counts.get(value) || 0) + 1);
  });
  return counts;
};

const getCombinations = (arr, k) => {
  if (k === 1) return arr.map(el => [el]);
  if (k === arr.length) return [arr];
  
  const combinations = [];
  for (let i = 0; i <= arr.length - k; i++) {
    const head = arr[i];
    const tailCombos = getCombinations(arr.slice(i + 1), k - 1);
    tailCombos.forEach(combo => combinations.push([head, ...combo]));
  }
  return combinations;
};

const evaluateFiveCardHand = (cards) => {
  const ranks = cards.map(card => getRankValue(card.rank));
  const rankCounts = countRanks(cards);
  const countValues = Array.from(rankCounts.values()).sort((a, b) => b - a);
  const isFlushHand = isFlush(cards);
  const isStraightHand = isStraight(ranks);

  if (isFlushHand && isStraightHand && Math.max(...ranks) === 14 && Math.min(...ranks) === 10) {
    return {
      cards,
      handType: 'royal-flush',
      rank: 9000,
      description: 'Royal Flush'
    };
  }

  if (isFlushHand && isStraightHand) {
    return {
      cards,
      handType: 'straight-flush',
      rank: 8000 + Math.max(...ranks),
      description: 'Straight Flush'
    };
  }

  if (countValues[0] === 4) {
    const quadRank = Array.from(rankCounts.entries()).find(([rank, count]) => count === 4)[0];
    const kicker = Array.from(rankCounts.entries()).find(([rank, count]) => count === 1)[0];
    return {
      cards,
      handType: 'four-of-a-kind',
      rank: 7000 + quadRank * 15 + kicker,
      description: 'Four of a Kind'
    };
  }

  if (countValues[0] === 3 && countValues[1] === 2) {
    const tripRank = Array.from(rankCounts.entries()).find(([rank, count]) => count === 3)[0];
    const pairRank = Array.from(rankCounts.entries()).find(([rank, count]) => count === 2)[0];
    return {
      cards,
      handType: 'full-house',
      rank: 6000 + tripRank * 15 + pairRank,
      description: 'Full House'
    };
  }

  if (isFlushHand) {
    const sortedRanks = ranks.sort((a, b) => b - a);
    let rank = 5000;
    sortedRanks.forEach((r, i) => {
      rank += r * Math.pow(15, 4 - i);
    });
    return {
      cards,
      handType: 'flush',
      rank,
      description: 'Flush'
    };
  }

  if (isStraightHand) {
    return {
      cards,
      handType: 'straight',
      rank: 4000 + Math.max(...ranks),
      description: 'Straight'
    };
  }

  if (countValues[0] === 3) {
    const tripRank = Array.from(rankCounts.entries()).find(([rank, count]) => count === 3)[0];
    const kickers = Array.from(rankCounts.entries())
      .filter(([rank, count]) => count === 1)
      .map(([rank]) => rank)
      .sort((a, b) => b - a);
    return {
      cards,
      handType: 'three-of-a-kind',
      rank: 3000 + tripRank * 15 * 15 + kickers[0] * 15 + kickers[1],
      description: 'Three of a Kind'
    };
  }

  if (countValues[0] === 2 && countValues[1] === 2) {
    const pairs = Array.from(rankCounts.entries())
      .filter(([rank, count]) => count === 2)
      .map(([rank]) => rank)
      .sort((a, b) => b - a);
    const kicker = Array.from(rankCounts.entries()).find(([rank, count]) => count === 1)[0];
    return {
      cards,
      handType: 'two-pair',
      rank: 2000 + pairs[0] * 15 * 15 + pairs[1] * 15 + kicker,
      description: 'Two Pair'
    };
  }

  if (countValues[0] === 2) {
    const pairRank = Array.from(rankCounts.entries()).find(([rank, count]) => count === 2)[0];
    const kickers = Array.from(rankCounts.entries())
      .filter(([rank, count]) => count === 1)
      .map(([rank]) => rank)
      .sort((a, b) => b - a);
    return {
      cards,
      handType: 'pair',
      rank: 1000 + pairRank * 15 * 15 * 15 + kickers[0] * 15 * 15 + kickers[1] * 15 + kickers[2],
      description: 'Pair'
    };
  }

  const sortedRanks = ranks.sort((a, b) => b - a);
  let rank = 0;
  sortedRanks.forEach((r, i) => {
    rank += r * Math.pow(15, 4 - i);
  });
  return {
    cards,
    handType: 'high-card',
    rank,
    description: 'High Card'
  };
};

const evaluateHand = (cards) => {
  if (cards.length < 5) {
    throw new Error('Need at least 5 cards to evaluate hand');
  }

  const combinations = getCombinations(cards, 5);
  let bestHand = null;

  combinations.forEach(combo => {
    const hand = evaluateFiveCardHand(combo);
    if (!bestHand || hand.rank > bestHand.rank) {
      bestHand = hand;
    }
  });

  return bestHand;
};

const generateSecureRandomSeed = () => {
  return crypto.randomBytes(32).toString('hex');
};

