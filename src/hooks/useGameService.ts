'use client';

import { io, Socket } from 'socket.io-client';
import {
  createContext,
  createElement,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from 'react';
import toast from 'react-hot-toast';

export interface GameRoom {
  id: string;
  code: string;
  name: string;
  playerCount?: number;
  maxPlayers?: number;
  minBuyIn?: number;
  isActive: boolean;
  createdBy?: string;
  createdAt?: string;
  // Blockchain integration fields
  blockchainRoomId?: string;
  transactionDigest?: string;
  isBlockchainBacked?: boolean;
  settings?: {
    name?: string;
    minBuyIn: number;
    maxBuyIn: number;
    maxPlayers: number;
    smallBlind: number;
    bigBlind: number;
  };
  gameState?: any;
}

export interface GameState {
  roomId: string;
  players: any[];
  pot: number;
  currentBet: number;
  phase: string;
  isGameActive: boolean;
}

export interface CreateRoomPayload {
  name: string;
  settings: {
    minBuyIn: number;
    maxBuyIn: number;
    maxPlayers: number;
    smallBlind: number;
    bigBlind: number;
  };
  createdBy: string;
  code?: string;
  blockchainRoomId?: string | null;
  transactionDigest?: string | null;
}

export interface GameServiceValue {
  socket: Socket | null;
  isConnected: boolean;
  rooms: GameRoom[];
  currentRoom: GameRoom | null;
  gameState: GameState | null;
  isInRoom: boolean;
  /** The server-assigned id of THIS client's player (authoritative identity). */
  myPlayerId: string | null;
  /** Player ids that won the most recently finished hand. */
  winnerIds: string[];
  getRooms: () => void;
  createRoom: (roomData: CreateRoomPayload) => void;
  joinRoom: (
    roomCode: string,
    playerData: { walletAddress: string; displayName: string }
  ) => Promise<void>;
  leaveRoom: (roomCode: string) => void;
  startGame: (roomCode: string) => void;
  startNewRound: (roomCode: string) => void;
  playerAction: (
    roomCode: string,
    action: { type: 'fold' | 'call' | 'raise' | 'check' | 'bet' | 'all-in'; amount?: number }
  ) => void;
}

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001';

const GameServiceContext = createContext<GameServiceValue | null>(null);

/**
 * Owns the single Socket.IO connection for the whole app. Mounting this once
 * (in Providers) guarantees every component shares the same socket, so the
 * player that joins a room is the same socket that later sends actions — which
 * is exactly what the backend relies on to identify the player.
 */
export function GameServiceProvider({ children }: { children: ReactNode }) {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [rooms, setRooms] = useState<GameRoom[]>([]);
  const [currentRoom, setCurrentRoom] = useState<GameRoom | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [isInRoom, setIsInRoom] = useState(false);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [winnerIds, setWinnerIds] = useState<string[]>([]);

  useEffect(() => {
    const newSocket = io(BACKEND_URL, {
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionAttempts: 5,
      timeout: 20000,
      transports: ['websocket', 'polling'],
    });

    newSocket.on('connect', () => {
      setIsConnected(true);
      newSocket.emit('get_rooms');
      toast.success('Connected to game server', { id: 'server-connection' });
    });

    newSocket.on('disconnect', () => {
      setIsConnected(false);
    });

    newSocket.on('connect_error', (error) => {
      console.error('Socket connection error:', error.message);
      setIsConnected(false);
      toast.error('Cannot reach the game server. Is the backend running on :3001?', {
        id: 'server-connection',
      });
    });

    newSocket.on('rooms_list', (data) => {
      const processedRooms: GameRoom[] = (data.rooms || []).map((room: any) => ({
        ...room,
        playerCount: room.gameState?.players?.length || 0,
        maxPlayers: room.settings?.maxPlayers || 6,
        minBuyIn: room.settings?.minBuyIn || 1000000000,
      }));
      setRooms(processedRooms);
    });

    newSocket.on('room_created', (data) => {
      toast.success(`Room "${data.room?.name ?? 'Unknown'}" created — code ${data.roomCode}`);
      if (data.room) {
        setCurrentRoom(data.room);
      }
      newSocket.emit('get_rooms');
    });

    // Sent privately to the player who just joined (or reconnected). This is
    // where the server tells us our authoritative player id.
    newSocket.on('room_joined', (data) => {
      if (data.player?.id) setMyPlayerId(data.player.id);
      if (data.room) setCurrentRoom(data.room);
      if (data.gameState) setGameState(data.gameState);
      setIsInRoom(true);
    });

