import { useState, useCallback } from 'react';
import { Card, Suit, Rank } from '@/types/game';

// Enhanced types for poker hand evaluation
export interface PokerCard extends Card {
  value: number;
}

export interface HandResult {
  rank: number;
  name: string;
  description: string;
  cards: PokerCard[];
}

export interface HandEvaluation {
  hand: HandResult;
  player: string;
  strength: number;
}

export const usePokerGameService = () => {
  const [isEvaluating, setIsEvaluating] = useState(false);

  // Poker hand rankings (10 = Royal Flush, 1 = High Card)
  const HAND_RANKINGS = {
    ROYAL_FLUSH: 10,
    STRAIGHT_FLUSH: 9,
    FOUR_OF_A_KIND: 8,
    FULL_HOUSE: 7,
    FLUSH: 6,
    STRAIGHT: 5,
    THREE_OF_A_KIND: 4,
    TWO_PAIR: 3,
    ONE_PAIR: 2,
    HIGH_CARD: 1
  };

  // Convert card rank to numeric value
  const getCardValue = (rank: Rank): number => {
    switch (rank) {
      case 'A': return 14;
      case 'K': return 13;
      case 'Q': return 12;
      case 'J': return 11;
      default: return parseInt(rank);
    }
  };

  // Convert regular card to poker card with value
  const toPokerCard = (card: Card): PokerCard => ({
    ...card,
    value: getCardValue(card.rank)
  });

  /**
   * Evaluates a poker hand using player cards and community cards
   */
  const evaluatePokerHand = useCallback((playerCards: Card[], communityCards: Card[]): HandResult => {
    setIsEvaluating(true);
    
    try {
      const allPokerCards = [...playerCards, ...communityCards].map(toPokerCard);
      const bestHand = findBestPokerHand(allPokerCards);
      return bestHand;
    } finally {
      setIsEvaluating(false);
    }
  }, []);

  /**
   * Compares multiple poker hands to determine the winner
   */
  const comparePokerHands = useCallback((hands: HandEvaluation[]): HandEvaluation => {
    return hands.reduce((best, current) => {
      if (current.hand.rank > best.hand.rank) {
        return current;
      } else if (current.hand.rank === best.hand.rank) {
        // Same rank, compare by high cards
        const comparison = compareHighCards(current.hand.cards, best.hand.cards);
        return comparison > 0 ? current : best;
      }
      return best;
    });
  }, []);

  /**
   * Finds the best 5-card poker hand from available cards
   */
  const findBestPokerHand = (cards: PokerCard[]): HandResult => {
    const sortedCards = [...cards].sort((a, b) => b.value - a.value);
    
    // Check hands in order of strength
    const royalFlush = checkRoyalFlush(sortedCards);
    if (royalFlush) return royalFlush;
    
    const straightFlush = checkStraightFlush(sortedCards);
    if (straightFlush) return straightFlush;
    
    const fourOfAKind = checkFourOfAKind(sortedCards);
    if (fourOfAKind) return fourOfAKind;
    
    const fullHouse = checkFullHouse(sortedCards);
    if (fullHouse) return fullHouse;
    
    const flush = checkFlush(sortedCards);
    if (flush) return flush;
    
    const straight = checkStraight(sortedCards);
    if (straight) return straight;
    
    const threeOfAKind = checkThreeOfAKind(sortedCards);
    if (threeOfAKind) return threeOfAKind;
    
    const twoPair = checkTwoPair(sortedCards);
    if (twoPair) return twoPair;
    
    const onePair = checkOnePair(sortedCards);
    if (onePair) return onePair;
    
    return checkHighCard(sortedCards);
  };

  // Hand checking functions
  const checkRoyalFlush = (cards: PokerCard[]): HandResult | null => {
    const suits: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
    const royalValues = [14, 13, 12, 11, 10]; // A, K, Q, J, 10
    
    for (const suit of suits) {
      const suitCards = cards.filter(card => card.suit === suit);
      if (suitCards.length >= 5) {
        const hasRoyal = royalValues.every(value => 
          suitCards.some(card => card.value === value)
        );
        if (hasRoyal) {
          const royalCards = suitCards.filter(card => royalValues.includes(card.value));
          return {
            rank: HAND_RANKINGS.ROYAL_FLUSH,
            name: 'Royal Flush',
            description: `Royal Flush in ${suit}`,
            cards: royalCards.slice(0, 5)
          };
        }
      }
    }
    return null;
  };

  const checkStraightFlush = (cards: PokerCard[]): HandResult | null => {
    const suits: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
    
    for (const suit of suits) {
      const suitCards = cards.filter(card => card.suit === suit);
      if (suitCards.length >= 5) {
        const straight = findStraight(suitCards);
        if (straight) {
          return {
            rank: HAND_RANKINGS.STRAIGHT_FLUSH,
            name: 'Straight Flush',
            description: `Straight Flush, ${straight[0].rank} high`,
            cards: straight
          };
        }
      }
    }
    return null;
  };

  const checkFourOfAKind = (cards: PokerCard[]): HandResult | null => {
    const valueCounts = getValueCounts(cards);
    
    for (const [value, count] of valueCounts) {
      if (count >= 4) {
        const quadCards = cards.filter(card => card.value === parseInt(value));
        const kicker = cards.find(card => card.value !== parseInt(value));
        
        return {
          rank: HAND_RANKINGS.FOUR_OF_A_KIND,
          name: 'Four of a Kind',
          description: `Four ${quadCards[0].rank}s`,
          cards: [...quadCards.slice(0, 4), kicker].filter(Boolean) as PokerCard[]
        };
      }
    }
    return null;
  };

  const checkFullHouse = (cards: PokerCard[]): HandResult | null => {
    const valueCounts = getValueCounts(cards);
    let threeOfAKindValue = -1;
    let pairValue = -1;
    
    // Find three of a kind
    for (const [value, count] of valueCounts) {
      if (count >= 3) {
        threeOfAKindValue = parseInt(value);
        break;
      }
    }
    
    // Find pair (different from three of a kind)
    for (const [value, count] of valueCounts) {
      const val = parseInt(value);
      if (count >= 2 && val !== threeOfAKindValue) {
        pairValue = val;
        break;
      }
    }
    
    if (threeOfAKindValue !== -1 && pairValue !== -1) {
      const threeCards = cards.filter(card => card.value === threeOfAKindValue).slice(0, 3);
      const pairCards = cards.filter(card => card.value === pairValue).slice(0, 2);
      
      return {
        rank: HAND_RANKINGS.FULL_HOUSE,
        name: 'Full House',
        description: `Full House, ${threeCards[0].rank}s over ${pairCards[0].rank}s`,
        cards: [...threeCards, ...pairCards]
      };
    }
    return null;
  };

  const checkFlush = (cards: PokerCard[]): HandResult | null => {
    const suits: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
    
    for (const suit of suits) {
      const suitCards = cards.filter(card => card.suit === suit);
      if (suitCards.length >= 5) {
        const bestFive = suitCards.slice(0, 5);
        return {
          rank: HAND_RANKINGS.FLUSH,
          name: 'Flush',
          description: `Flush in ${suit}, ${bestFive[0].rank} high`,
          cards: bestFive
        };
      }
    }
    return null;
  };

  const checkStraight = (cards: PokerCard[]): HandResult | null => {
    const straight = findStraight(cards);
    if (straight) {
      return {
        rank: HAND_RANKINGS.STRAIGHT,
        name: 'Straight',
        description: `Straight, ${straight[0].rank} high`,
        cards: straight
      };
    }
    return null;
  };

  const checkThreeOfAKind = (cards: PokerCard[]): HandResult | null => {
    const valueCounts = getValueCounts(cards);
    
    for (const [value, count] of valueCounts) {
      if (count >= 3) {
        const threeCards = cards.filter(card => card.value === parseInt(value)).slice(0, 3);
        const kickers = cards.filter(card => card.value !== parseInt(value)).slice(0, 2);
        
        return {
          rank: HAND_RANKINGS.THREE_OF_A_KIND,
          name: 'Three of a Kind',
          description: `Three ${threeCards[0].rank}s`,
          cards: [...threeCards, ...kickers]
        };
      }
    }
    return null;
  };

  const checkTwoPair = (cards: PokerCard[]): HandResult | null => {
    const valueCounts = getValueCounts(cards);
    const pairs: number[] = [];
    
    for (const [value, count] of valueCounts) {
      if (count >= 2) {
        pairs.push(parseInt(value));
      }
    }
    
    if (pairs.length >= 2) {
      pairs.sort((a, b) => b - a);
      const highPair = cards.filter(card => card.value === pairs[0]).slice(0, 2);
      const lowPair = cards.filter(card => card.value === pairs[1]).slice(0, 2);
      const kicker = cards.find(card => card.value !== pairs[0] && card.value !== pairs[1]);
      
      return {
        rank: HAND_RANKINGS.TWO_PAIR,
        name: 'Two Pair',
        description: `Two Pair, ${highPair[0].rank}s and ${lowPair[0].rank}s`,
        cards: [...highPair, ...lowPair, kicker].filter(Boolean) as PokerCard[]
      };
    }
    return null;
  };

  const checkOnePair = (cards: PokerCard[]): HandResult | null => {
    const valueCounts = getValueCounts(cards);
    
    for (const [value, count] of valueCounts) {
      if (count >= 2) {
        const pairCards = cards.filter(card => card.value === parseInt(value)).slice(0, 2);
        const kickers = cards.filter(card => card.value !== parseInt(value)).slice(0, 3);
        
        return {
          rank: HAND_RANKINGS.ONE_PAIR,
          name: 'One Pair',
          description: `Pair of ${pairCards[0].rank}s`,
          cards: [...pairCards, ...kickers]
        };
      }
    }
    return null;
  };

  const checkHighCard = (cards: PokerCard[]): HandResult => {
    const bestFive = cards.slice(0, 5);
    return {
      rank: HAND_RANKINGS.HIGH_CARD,
      name: 'High Card',
      description: `High Card, ${bestFive[0].rank} high`,
      cards: bestFive
    };
  };

  // Helper functions
  const findStraight = (cards: PokerCard[]): PokerCard[] | null => {
    const uniqueValues = [...new Set(cards.map(card => card.value))].sort((a, b) => b - a);
    
    // Check for regular straight
    for (let i = 0; i <= uniqueValues.length - 5; i++) {
      if (uniqueValues[i] - uniqueValues[i + 4] === 4) {
        const straightCards: PokerCard[] = [];
        for (let j = 0; j < 5; j++) {
          const card = cards.find(c => c.value === uniqueValues[i + j]);
          if (card) straightCards.push(card);
        }
        return straightCards;
      }
    }
    
    // Check for A-2-3-4-5 straight (wheel)
    if (uniqueValues.includes(14) && uniqueValues.includes(5) && 
        uniqueValues.includes(4) && uniqueValues.includes(3) && uniqueValues.includes(2)) {
      const straightCards: PokerCard[] = [];
      [14, 5, 4, 3, 2].forEach(value => {
        const card = cards.find(c => c.value === value);
        if (card) straightCards.push(card);
      });
      return straightCards;
    }
    
    return null;
  };

  const getValueCounts = (cards: PokerCard[]): Map<string, number> => {
    const counts = new Map<string, number>();
    cards.forEach(card => {
      const key = card.value.toString();
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return counts;
  };

  const compareHighCards = (cards1: PokerCard[], cards2: PokerCard[]): number => {
    const sorted1 = [...cards1].sort((a, b) => b.value - a.value);
    const sorted2 = [...cards2].sort((a, b) => b.value - a.value);
    
    for (let i = 0; i < Math.min(sorted1.length, sorted2.length); i++) {
      if (sorted1[i].value !== sorted2[i].value) {
        return sorted1[i].value - sorted2[i].value;
      }
    }
    return 0;
  };

  /**
   * Gets a detailed explanation of poker hand rankings
   */
  const getHandRankingExplanation = useCallback((): string[] => {
    return [
      "1. Royal Flush - A, K, Q, J, 10 all of the same suit",
      "2. Straight Flush - Five cards in sequence, all of the same suit",
      "3. Four of a Kind - Four cards of the same rank",
      "4. Full House - Three of a kind plus a pair",
      "5. Flush - Five cards of the same suit, not in sequence",
      "6. Straight - Five cards in sequence, not all of the same suit",
      "7. Three of a Kind - Three cards of the same rank",
      "8. Two Pair - Two cards of one rank plus two cards of another rank",
      "9. One Pair - Two cards of the same rank",
      "10. High Card - When no other hand is made, the highest card plays"
    ];
  }, []);

  return {
    evaluatePokerHand,
    comparePokerHands,
    getHandRankingExplanation,
    isEvaluating,
    HAND_RANKINGS,
    toPokerCard
  };
};

export default usePokerGameService;
