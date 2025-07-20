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
    
