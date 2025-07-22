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

class PokerGameEngine {
  constructor(gameState, seed) {
    this.gameState = { ...gameState };
    this.seed = seed || generateSecureRandomSeed();
    this.initializeDeck();
  }

  initializeDeck() {
    this.deck = shuffleDeck(createDeck());
    this.burnCards = [];
  }

  dealCard() {
    const card = this.deck.pop();
    if (!card) {
      throw new Error('No more cards in deck');
    }
    return card;
  }

  burnCard() {
    const card = this.dealCard();
    this.burnCards.push(card);
  }

  getPlayersInHand() {
    return this.gameState.players.filter(p => p.isActive);
  }

  startNewRound() {
    this.gameState.roundNumber++;
    this.gameState.pot = 0;
    this.gameState.currentBet = 0;
    this.gameState.communityCards = [];
    this.gameState.sidePots = [];
    this.gameState.phase = 'pre-flop';
    this.gameState.isGameActive = true;

    this.initializeDeck();

    this._lastWinnings = [];

    this.gameState.players.forEach(player => {
      if (player.isActive && player.chips > 0) {
        player.cards = [];
        player.currentBet = 0;
        player.totalContributed = 0;
        player.hasActed = false;
        player.isFolded = false;
        player.isAllIn = false;
        player.lastAction = undefined;
        player.isDealer = false;
        player.isSmallBlind = false;
        player.isBigBlind = false;
      } else {
        player.isActive = false;
      }
    });

    this.gameState.players = this.gameState.players.filter(p => p.chips > 0);

    if (this.gameState.players.length < 2) {
      throw new Error('Not enough players to start round');
    }

    this.gameState.dealerPosition = (this.gameState.dealerPosition + 1) % this.gameState.players.length;
    this.gameState.players[this.gameState.dealerPosition].isDealer = true;

    this.postBlinds();
    this.dealHoleCards();

    const numPlayers = this.gameState.players.length;
    if (numPlayers === 2) {
      // In heads-up, small blind (dealer) acts first pre-flop
      this.gameState.activePlayerIndex = this.gameState.dealerPosition;
    } else {
      // In multi-player, player to the left of big blind acts first
      this.gameState.activePlayerIndex = this.getNextActivePlayerIndex(
        (this.gameState.dealerPosition + 2) % this.gameState.players.length
      );
    }

    this.settleBettingStart();
    return { ...this.gameState };
  }

  startGame() {
    if (!this.canStartGame()) {
      throw new Error('Cannot start game - not enough players or game already active');
    }

    console.log('🎮 Starting new poker game with', this.gameState.players.length, 'players');

    // Initialize game state
    this.gameState.isGameActive = true;
    this.gameState.phase = 'pre-flop';
    this.gameState.roundNumber = 1;
    this.gameState.pot = 0;
    this.gameState.currentBet = 0;
    this.gameState.communityCards = [];
    this.gameState.sidePots = [];

    // Initialize deck and shuffle
    this.initializeDeck();
    console.log('🃏 Deck initialized with', this.deck.length, 'cards');

    this.gameState.sidePots = [];
    this._lastWinnings = [];

    // Reset all players for new game
    this.gameState.players.forEach((player) => {
      player.cards = [];
      player.currentBet = 0;
      player.totalContributed = 0; // total put into the pot this hand (for side pots)
      player.isFolded = false;
      player.isAllIn = false;
      player.hasActed = false;
      player.lastAction = undefined;
      player.isDealer = false;
      player.isSmallBlind = false;
      player.isBigBlind = false;
      player.isActive = true; // Make sure all players are active
    });

    // Set dealer position (start with index 0 for first game)
    if (this.gameState.dealerPosition === undefined) {
      this.gameState.dealerPosition = 0;
    }
    this.gameState.players[this.gameState.dealerPosition].isDealer = true;

    // Post blinds
    this.postBlinds();
    console.log('💰 Blinds posted, pot is now:', this.gameState.pot);

    // Deal hole cards to all active players
    this.dealHoleCards();
    console.log('🎯 Hole cards dealt to all players');

    // Set first player to act (after big blind in multi-player, small blind in heads-up)
    const numPlayers = this.gameState.players.length;
    if (numPlayers === 2) {
      // In heads-up, small blind (dealer) acts first pre-flop
      this.gameState.activePlayerIndex = this.gameState.dealerPosition;
    } else {
      // In multi-player, player to the left of big blind acts first
      this.gameState.activePlayerIndex = this.getNextActivePlayerIndex(
        (this.gameState.dealerPosition + 2) % this.gameState.players.length
      );
    }

    console.log('👤 Active player set to index:', this.gameState.activePlayerIndex);
    console.log('🃏 Players have cards:', this.gameState.players.map(p => ({
      name: p.displayName,
      cardCount: p.cards.length,
      chips: p.chips,
      currentBet: p.currentBet
    })));

    this.settleBettingStart();
    return { ...this.gameState };
  }

  // Run right after a hand is dealt. If the blinds already put everyone all-in
  // (or otherwise nobody can act), there is no betting to do — run the board
  // out to showdown. Also makes sure the player to act can actually act.
  settleBettingStart() {
    if (this.gameState.phase === 'finished' || this.gameState.phase === 'showdown') return;

    const able = this.getPlayersAbleToAct();
    if (able.length === 0) {
      // No one can act — deal out the remaining streets and settle.
      this.advanceToNextPhase();
      return;
    }

    // Ensure the active player can actually act; if not, pass to one who can.
    const current = this.gameState.players[this.gameState.activePlayerIndex];
    if (!current || current.isFolded || current.isAllIn || current.chips === 0) {
      this.gameState.activePlayerIndex = this.getNextActivePlayerIndex(this.gameState.activePlayerIndex);
    }
  }

  postBlinds() {
    const numPlayers = this.gameState.players.length;
    let smallBlindPos;
    let bigBlindPos;

    if (numPlayers === 2) {
      smallBlindPos = this.gameState.dealerPosition;
      bigBlindPos = (this.gameState.dealerPosition + 1) % numPlayers;
    } else {
      smallBlindPos = (this.gameState.dealerPosition + 1) % numPlayers;
      bigBlindPos = (this.gameState.dealerPosition + 2) % numPlayers;
    }

    const smallBlindPlayer = this.gameState.players[smallBlindPos];
    smallBlindPlayer.isSmallBlind = true;
    const smallBlindAmount = Math.min(this.gameState.smallBlindAmount, smallBlindPlayer.chips);
    smallBlindPlayer.chips -= smallBlindAmount;
    smallBlindPlayer.currentBet = smallBlindAmount;
    smallBlindPlayer.totalContributed = (smallBlindPlayer.totalContributed || 0) + smallBlindAmount;
    this.gameState.pot += smallBlindAmount;

    if (smallBlindPlayer.chips === 0) {
      smallBlindPlayer.isAllIn = true;
    }

    const bigBlindPlayer = this.gameState.players[bigBlindPos];
    bigBlindPlayer.isBigBlind = true;
    const bigBlindAmount = Math.min(this.gameState.bigBlindAmount, bigBlindPlayer.chips);
    bigBlindPlayer.chips -= bigBlindAmount;
    bigBlindPlayer.currentBet = bigBlindAmount;
    bigBlindPlayer.totalContributed = (bigBlindPlayer.totalContributed || 0) + bigBlindAmount;
    this.gameState.pot += bigBlindAmount;
    this.gameState.currentBet = bigBlindAmount;

    if (bigBlindPlayer.chips === 0) {
      bigBlindPlayer.isAllIn = true;
    }
  }

  dealHoleCards() {
    console.log('🎯 Dealing hole cards to', this.gameState.players.length, 'players');
    console.log('🃏 Deck has', this.deck.length, 'cards before dealing');
    
    for (let i = 0; i < 2; i++) {
      for (const player of this.gameState.players) {
        if (player.isActive) {
          const card = this.dealCard();
          player.cards.push(card);
          console.log(`   Dealt ${card.rank} of ${card.suit} to ${player.displayName}`);
        }
      }
    }
    
    console.log('🃏 Deck has', this.deck.length, 'cards after dealing');
    console.log('👥 Players now have:', this.gameState.players.map(p => ({
      name: p.displayName,
      cardCount: p.cards.length
    })));
  }

  processPlayerAction(playerId, action, amount = 0) {
    console.log('🎯 processPlayerAction called with:', { playerId, action, amount });
    
    const player = this.gameState.players.find(p => p.id === playerId);
    if (!player) {
      console.error('❌ Player not found:', playerId);
      throw new Error('Player not found');
    }

    console.log('🎯 Found player:', player.displayName, 'hasActed:', player.hasActed);

    if (this.gameState.players[this.gameState.activePlayerIndex].id !== playerId) {
      console.error('❌ Not player\'s turn. Active:', this.gameState.players[this.gameState.activePlayerIndex].displayName, 'Requesting:', player.displayName);
      throw new Error('Not player\'s turn');
    }

    if (player.isFolded || player.isAllIn) {
      console.error('❌ Player cannot act - folded:', player.isFolded, 'allIn:', player.isAllIn);
      throw new Error('Player cannot act');
    }

    console.log('🎯 Executing player action...');
    this.executePlayerAction(player, action, amount);
    console.log('🎯 Player action executed. hasActed now:', player.hasActed);

    console.log('🔍 Checking if betting round is complete...');
    if (this.isBettingRoundComplete()) {
      console.log('✅ Betting round complete, advancing to next phase');
      this.advanceToNextPhase();
    } else {
      console.log('⏭️ Moving to next player');
      this.gameState.activePlayerIndex = this.getNextActivePlayerIndex(this.gameState.activePlayerIndex);
    }

    console.log('🔍 Final game state before return:');
    console.log('   Players hasActed:', this.gameState.players.map(p => ({
      name: p.displayName,
      hasActed: p.hasActed,
      currentBet: p.currentBet
    })));
    console.log('   Phase:', this.gameState.phase);

    return { ...this.gameState };
  }

  isBettingRoundComplete() {
    const activePlayers = this.getActivePlayers();
    
    console.log('🔍 Checking if betting round is complete...');
    console.log('   Active players:', activePlayers.length);
    
    if (activePlayers.length <= 1) {
      console.log('   ✅ Round complete: only 1 or fewer active players');
      return true;
    }

    const roundComplete = activePlayers.every(player => {
      const hasActed = player.hasActed;
      const isAllIn = player.isAllIn;
      const betMatches = player.currentBet === this.gameState.currentBet;
      
      console.log(`   ${player.displayName}: hasActed=${hasActed}, isAllIn=${isAllIn}, currentBet=${player.currentBet}, gameBet=${this.gameState.currentBet}, betMatches=${betMatches}`);
      
      return hasActed && (isAllIn || betMatches);
    });
    
    console.log('   ✅ Round complete:', roundComplete);
    return roundComplete;
  }

  advanceToNextPhase() {
    const inHand = this.getActivePlayers();

    // Everyone else folded — the last player standing wins immediately.
    if (inHand.length <= 1) {
      this.gameState.phase = 'finished';
      this.awardPot(inHand);
      return;
    }

    // Clear the betting state for the new street.
    this.resetPlayerActions();
    this.gameState.currentBet = 0;
    this.gameState.players.forEach(p => {
      if (p.isActive && !p.isFolded) {
        p.currentBet = 0;
      }
    });

    switch (this.gameState.phase) {
      case 'pre-flop':
        this.gameState.phase = 'flop';
        this.dealFlop();
        break;
      case 'flop':
        this.gameState.phase = 'turn';
        this.dealTurn();
        break;
      case 'turn':
        this.gameState.phase = 'river';
        this.dealRiver();
        break;
      case 'river':
        this.gameState.phase = 'showdown';
        this.showdown();
        return;
    }

    // If at most one player can still act (everyone else is all-in), there is
    // no more betting to do — deal the remaining streets straight to showdown.
    if (this.getPlayersAbleToAct().length < 2) {
      this.advanceToNextPhase();
      return;
    }

    this.gameState.activePlayerIndex = this.getNextActivePlayerIndex(this.gameState.dealerPosition);
  }

  dealFlop() {
    this.burnCard();
    for (let i = 0; i < 3; i++) {
      this.gameState.communityCards.push(this.dealCard());
    }
  }

  dealTurn() {
    this.burnCard();
    this.gameState.communityCards.push(this.dealCard());
  }

  dealRiver() {
    this.burnCard();
    this.gameState.communityCards.push(this.dealCard());
  }

  showdown() {
    this.awardSidePots();
    this.gameState.phase = 'finished';
  }

  /**
   * Split the pot into a main pot plus side pots based on how much each player
   * contributed this hand. Required whenever players are all-in for different
   * amounts: a short-stacked all-in player can only win the chips they could
   * match from each opponent.
   *
   * @returns {Array<{ amount: number, eligiblePlayers: string[] }>}
   */
  calculateSidePots() {
    const contributors = this.gameState.players.filter(p => (p.totalContributed || 0) > 0);
    if (contributors.length === 0) return [];

    // Distinct contribution amounts, ascending — each marks a pot boundary.
    const levels = [...new Set(contributors.map(p => p.totalContributed))].sort((a, b) => a - b);

    const pots = [];
    let prev = 0;
    for (const level of levels) {
      const layer = level - prev;
      prev = level;
      if (layer <= 0) continue;

      const atThisLevel = contributors.filter(p => p.totalContributed >= level);
      const amount = layer * atThisLevel.length;
      const eligiblePlayers = atThisLevel.filter(p => !p.isFolded).map(p => p.id);

      if (eligiblePlayers.length === 0) {
        // Only folded players reached this layer (an uncalled bet). Roll it
        // back into the previous pot so no chips are lost.
        if (pots.length > 0) pots[pots.length - 1].amount += amount;
        continue;
      }
      pots.push({ amount, eligiblePlayers });
    }

    // Merge adjacent pots that share the same eligible set (tidier display).
    const merged = [];
    for (const pot of pots) {
      const last = merged[merged.length - 1];
      const sameEligibles =
        last &&
        last.eligiblePlayers.length === pot.eligiblePlayers.length &&
        last.eligiblePlayers.every((id, i) => id === pot.eligiblePlayers[i]);
      if (sameEligibles) last.amount += pot.amount;
      else merged.push({ ...pot });
    }
    return merged;
  }

  awardSidePots() {
    const pots = this.calculateSidePots();
    this.gameState.sidePots = pots.map(p => ({ amount: p.amount, eligiblePlayers: [...p.eligiblePlayers] }));

    // Evaluate each contender's best hand once.
    const handById = new Map();
    for (const p of this.getActivePlayers()) {
      handById.set(p.id, evaluateHand([...p.cards, ...this.gameState.communityCards]));
    }

    const winningsById = new Map();
    for (const pot of pots) {
      const eligible = pot.eligiblePlayers
        .map(id => this.gameState.players.find(p => p.id === id))
        .filter(p => p && handById.has(p.id));
      if (eligible.length === 0) continue;

      let bestRank = -Infinity;
      for (const p of eligible) bestRank = Math.max(bestRank, handById.get(p.id).rank);
      const potWinners = eligible.filter(p => handById.get(p.id).rank === bestRank);

      const share = Math.floor(pot.amount / potWinners.length);
      const remainder = pot.amount - share * potWinners.length;
      potWinners.forEach((w, i) => {
        const amt = share + (i < remainder ? 1 : 0);
        w.chips += amt;
        winningsById.set(w.id, (winningsById.get(w.id) || 0) + amt);
      });
    }

    this.gameState.pot = 0;
    this._lastWinnings = Array.from(winningsById, ([playerId, amount]) => ({ playerId, amount }));
  }

  // Award the whole pot to the last player(s) standing (everyone else folded).
  awardPot(winners) {
    if (winners.length === 0) return;

    const pot = this.gameState.pot;
    const share = Math.floor(pot / winners.length);
    const remainder = pot - share * winners.length;

    const winningsById = new Map();
    winners.forEach((winner, index) => {
      const amt = share + (index < remainder ? 1 : 0);
      winner.chips += amt;
      winningsById.set(winner.id, amt);
    });

    this.gameState.pot = 0;
    this.gameState.sidePots = [];
    this._lastWinnings = Array.from(winningsById, ([playerId, amount]) => ({ playerId, amount }));
  }

  // Players who won chips in the hand that just finished.
  getWinners() {
    if (this._lastWinnings && this._lastWinnings.length) {
      return this._lastWinnings
        .map(w => this.gameState.players.find(p => p.id === w.playerId))
        .filter(Boolean);
    }
    return this.getActivePlayers();
  }

  // [{ playerId, amount }] won in the hand that just finished (amounts in MIST).
  getWinnings() {
    return (this._lastWinnings || []).map(w => ({ ...w }));
  }

  getGameState() {
    return { ...this.gameState };
  }

  canStartGame() {
    const activePlayers = this.gameState.players.filter(p => p.isActive);
    return activePlayers.length >= 2 && !this.gameState.isGameActive;
  }

  isGameFinished() {
    return this.gameState.phase === 'finished';
  }

  getValidActions(playerId) {
    const player = this.gameState.players.find(p => p.id === playerId);
    if (!player || player.isFolded || player.isAllIn) {
      return [];
    }

    if (this.gameState.players[this.gameState.activePlayerIndex].id !== playerId) {
      return [];
    }

    const actions = [];
    const callAmount = this.gameState.currentBet - player.currentBet;

    // Fold is always available (except in specific tournament situations)
    actions.push('fold');

    // Check/Call logic
    if (callAmount === 0) {
      // No bet to call, player can check
      actions.push('check');
    } else if (callAmount > 0 && player.chips >= callAmount) {
      // There's a bet to call and player has enough chips
      actions.push('call');
    }

    // Bet/Raise logic
    if (this.gameState.currentBet === 0) {
      // No current bet, player can bet (if they have chips)
      if (player.chips >= this.gameState.bigBlindAmount) {
        actions.push('bet');
      }
    } else {
      // There's a current bet, player can raise
      const minRaise = this.gameState.currentBet + this.gameState.bigBlindAmount;
      const playerTotalAfterCall = player.currentBet + callAmount;
      const remainingChipsAfterCall = player.chips - callAmount;
      
      if (remainingChipsAfterCall >= this.gameState.bigBlindAmount) {
        actions.push('raise');
      }
    }

    // All-in is always available if player has chips
    if (player.chips > 0) {
      actions.push('all-in');
    }

    return actions;
  }

  // Helper methods
  resetPlayerActions() {
    this.gameState.players.forEach(player => {
      if (player.isActive && !player.isFolded && !player.isAllIn) {
        player.hasActed = false;
      }
    });
  }

  // Players still contesting the pot. All-in players (chips === 0) ARE still
  // in the hand and eligible to win at showdown, so they must be included here.
  getActivePlayers() {
    return this.gameState.players.filter(player =>
      player.isActive && !player.isFolded
    );
  }

  // Players who can still take a betting action this round (not folded, not all-in).
  getPlayersAbleToAct() {
    return this.gameState.players.filter(player =>
      player.isActive && !player.isFolded && !player.isAllIn
    );
  }

  getNextActivePlayerIndex(currentIndex) {
    const players = this.gameState.players;
    let nextIndex = (currentIndex + 1) % players.length;
    
    // Find next active player who hasn't folded and isn't all-in
    let attempts = 0;
    while (attempts < players.length) {
      const player = players[nextIndex];
      if (player.isActive && !player.isFolded && !player.isAllIn) {
        return nextIndex;
      }
      nextIndex = (nextIndex + 1) % players.length;
      attempts++;
    }
    
    // If no active player found, return current index
    return currentIndex;
  }

  initializeDeck() {
    this.deck = shuffleDeck(createDeck());
  }

  dealCard() {
    if (this.deck.length === 0) {
      throw new Error('No cards left in deck');
    }
    return this.deck.pop();
  }

  burnCard() {
    if (this.deck.length > 0) {
      this.deck.pop(); // Discard the top card
    }
  }

  // Enhanced action processing
  executePlayerAction(player, action, amount) {
    console.log('🎯 executePlayerAction called for:', player.displayName, 'action:', action);
    console.log('   Player current state:', {
      currentBet: player.currentBet,
      chips: player.chips,
      hasActed: player.hasActed
    });
    console.log('   Game state:', {
      currentBet: this.gameState.currentBet,
      phase: this.gameState.phase
    });

    player.hasActed = true;
    player.lastAction = action;
    console.log('✅ Set hasActed = true for', player.displayName);

    switch (action) {
      case 'fold':
        player.isFolded = true;
        console.log('✅ Player folded');
        break;

      case 'check':
        if (this.gameState.currentBet > player.currentBet) {
          console.error('❌ Cannot check: currentBet', this.gameState.currentBet, '> player.currentBet', player.currentBet);
          throw new Error('Cannot check when there is a bet to call');
        }
        console.log('✅ Player checked successfully');
        // Check doesn't change chip amounts
        break;

      case 'call':
        const callAmount = Math.min(
          this.gameState.currentBet - player.currentBet,
          player.chips
        );
        
        if (callAmount <= 0) {
          throw new Error('Nothing to call');
        }
        
        player.chips -= callAmount;
        player.currentBet += callAmount;
        player.totalContributed = (player.totalContributed || 0) + callAmount;
        this.gameState.pot += callAmount;

        if (player.chips === 0) {
          player.isAllIn = true;
        }
        break;

      case 'bet':
        if (this.gameState.currentBet > 0) {
          throw new Error('Cannot bet when there is already a bet');
        }
        
        if (amount < this.gameState.bigBlindAmount) {
          throw new Error(`Minimum bet is ${this.gameState.bigBlindAmount}`);
        }
        
        if (amount > player.chips) {
          throw new Error('Insufficient chips for bet');
        }
        
        player.chips -= amount;
        player.currentBet = amount;
        player.totalContributed = (player.totalContributed || 0) + amount;
        this.gameState.currentBet = amount;
        this.gameState.pot += amount;

        // Reset other players' acted status for new betting round
        this.resetPlayerActions();
        player.hasActed = true;
        player.lastAction = 'bet';

        if (player.chips === 0) {
          player.isAllIn = true;
        }
        break;

      case 'raise':
        if (this.gameState.currentBet === 0) {
          throw new Error('Cannot raise when there is no bet');
        }
        
        const callAmountForRaise = this.gameState.currentBet - player.currentBet;
        const minRaise = this.gameState.currentBet + this.gameState.bigBlindAmount;
        
        if (amount < minRaise) {
          throw new Error(`Minimum raise to ${minRaise}`);
        }
        
        const totalBetAmount = amount;
        const raiseAmount = totalBetAmount - player.currentBet;
        
        if (raiseAmount > player.chips) {
          throw new Error('Insufficient chips for raise');
        }
        
        player.chips -= raiseAmount;
        player.currentBet = totalBetAmount;
        player.totalContributed = (player.totalContributed || 0) + raiseAmount;
        this.gameState.currentBet = totalBetAmount;
        this.gameState.pot += raiseAmount;

        // Reset other players' acted status for new betting round
        this.resetPlayerActions();
        player.hasActed = true;
        player.lastAction = 'raise';

        if (player.chips === 0) {
          player.isAllIn = true;
        }
        break;

      case 'all-in':
        const allInAmount = player.chips;
        
        if (allInAmount === 0) {
          throw new Error('Player has no chips to go all-in');
        }
        
        player.chips = 0;
        player.currentBet += allInAmount;
        player.totalContributed = (player.totalContributed || 0) + allInAmount;
        this.gameState.pot += allInAmount;
        player.isAllIn = true;
        
        // Update current bet if all-in amount is higher
        if (player.currentBet > this.gameState.currentBet) {
          this.gameState.currentBet = player.currentBet;
          // Reset other players' acted status for new betting round
          this.resetPlayerActions();
          player.hasActed = true;
          player.lastAction = 'all-in';
        }
        break;

      default:
        throw new Error(`Unknown action: ${action}`);
    }
  }
}

module.exports = { PokerGameEngine };
