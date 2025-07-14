export type Suit = 'hearts' | 'diamonds' | 'clubs' | 'spades';
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';

export interface Card {
  suit: Suit;
  rank: Rank;
  id: string;
}

export interface Player {
  id: string;
  walletAddress: string;
  displayName: string;
  chips: number;
  cards: Card[];
  isActive: boolean;
  position: number;
  hasActed: boolean;
  currentBet: number;
  isFolded: boolean;
  isAllIn: boolean;
  isDealer: boolean;
  isSmallBlind: boolean;
  isBigBlind: boolean;
  lastAction?: PlayerAction;
  connectionStatus: 'connected' | 'disconnected' | 'reconnecting';
}

export type PlayerAction = 'fold' | 'call' | 'raise' | 'check' | 'bet' | 'all-in';

export interface GameState {
  id: string;
  players: Player[];
  communityCards: Card[];
  pot: number;
  currentBet: number;
  phase: GamePhase;
  dealerPosition: number;
  activePlayerIndex: number;
  smallBlindAmount: number;
  bigBlindAmount: number;
  maxPlayers: number;
  isGameActive: boolean;
  roundNumber: number;
  sidePots: SidePot[];
}

export type GamePhase = 'waiting' | 'pre-flop' | 'flop' | 'turn' | 'river' | 'showdown' | 'finished';

export interface SidePot {
  amount: number;
  eligiblePlayers: string[];
}

export interface Room {
  id: string;
  code: string;
  name: string;
  gameState: GameState;
  createdBy: string;
  createdAt: Date;
  settings: RoomSettings;
  isActive: boolean;
}

export interface RoomSettings {
  maxPlayers: number;
  smallBlind: number;
  bigBlind: number;
  minBuyIn: number;
  maxBuyIn: number;
  isPrivate: boolean;
}

export interface WalletConnection {
  isConnected: boolean;
  address: string | null;
  balance: number;
  provider: any;
}

export interface PokerHand {
  cards: Card[];
  handType: HandType;
  rank: number;
  description: string;
}

export type HandType = 
  | 'high-card'
  | 'pair'
  | 'two-pair'
  | 'three-of-a-kind'
  | 'straight'
  | 'flush'
  | 'full-house'
  | 'four-of-a-kind'
  | 'straight-flush'
  | 'royal-flush';

export interface BettingAction {
  playerId: string;
  action: PlayerAction;
  amount: number;
  timestamp: Date;
}

export interface GameEvent {
  type: GameEventType;
  data: any;
  timestamp: Date;
  roomId: string;
}

export type GameEventType = 
  | 'player_joined'
  | 'player_left'
  | 'game_started'
  | 'cards_dealt'
  | 'betting_round'
  | 'player_action'
  | 'community_cards'
  | 'showdown'
  | 'game_ended'
  | 'pot_distributed';

export interface SuiTransaction {
  digest: string;
  status: 'pending' | 'success' | 'failed';
  type: 'buy_in' | 'withdraw' | 'bet' | 'win';
  amount: number;
  timestamp: Date;
}
