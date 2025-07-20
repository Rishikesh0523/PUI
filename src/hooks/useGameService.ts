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

    // Broadcast to everyone else in the room when a new player joins.
    newSocket.on('player_joined', (data) => {
      if (data.gameState) setGameState(data.gameState);
      newSocket.emit('get_rooms');
    });

    newSocket.on('room_updated', (data) => {
      if (data.room) setCurrentRoom(data.room);
    });

    newSocket.on('game_started', (data) => {
      toast.success('Game started!');
      setWinnerIds([]);
      setGameState(data.gameState);
      setCurrentRoom((prev) => (prev ? { ...prev, gameState: data.gameState } : prev));
    });

    const syncGameState = (data: any) => {
      setGameState(data.gameState);
      setCurrentRoom((prev) => (prev ? { ...prev, gameState: data.gameState } : prev));
    };

    newSocket.on('player_action', syncGameState);
    newSocket.on('game_state_updated', syncGameState);

    newSocket.on('new_round_started', (data) => {
      setWinnerIds([]);
      syncGameState(data);
    });

    newSocket.on('game_finished', (data) => {
      setWinnerIds(data.winners || []);
      if (data.gameState) syncGameState(data);
    });

    newSocket.on('error', (data) => {
      toast.error(data?.message || 'An error occurred', { id: 'game-error' });
    });

    setSocket(newSocket);

    return () => {
      newSocket.close();
    };
  }, []);

  const getRooms = useCallback(() => {
    socket?.emit('get_rooms');
  }, [socket]);

  // Resolve once the socket is connected, or reject after a timeout.
  const waitForConnection = useCallback(
    (activeSocket: Socket) =>
      new Promise<void>((resolve, reject) => {
        if (activeSocket.connected) {
          resolve();
          return;
        }
        const timeout = setTimeout(() => reject(new Error('Connection timeout')), 5000);
        activeSocket.once('connect', () => {
          clearTimeout(timeout);
          resolve();
        });
      }),
    []
  );

  const createRoom = useCallback(
    (roomData: CreateRoomPayload) => {
      if (!socket) {
        toast.error('Not connected to the game server. Please refresh and try again.');
        return;
      }
      waitForConnection(socket)
        .then(() => socket.emit('create_room', roomData))
        .catch(() => toast.error('Failed to reach the game server. Please refresh and try again.'));
    },
    [socket, waitForConnection]
  );

  const joinRoom = useCallback(
    async (roomCode: string, playerData: { walletAddress: string; displayName: string }) => {
      if (!socket) {
        toast.error('Not connected to the game server. Please refresh the page.');
        return;
      }
      try {
        await waitForConnection(socket);
        socket.emit('join_room', { roomCode, playerData });
        setIsInRoom(true);
      } catch {
        toast.error('Failed to reach the game server. Please try again.');
      }
    },
    [socket, waitForConnection]
  );

  const leaveRoom = useCallback(
    (roomCode: string) => {
      socket?.emit('leave_room', { roomCode });
      setCurrentRoom(null);
      setGameState(null);
      setIsInRoom(false);
      setMyPlayerId(null);
      setWinnerIds([]);
    },
    [socket]
  );

  const startGame = useCallback(
    (roomCode: string) => {
      socket?.emit('start_game', { roomCode });
    },
    [socket]
  );

  const startNewRound = useCallback(
    (roomCode: string) => {
      socket?.emit('start_new_round', { roomCode });
    },
    [socket]
  );

  const playerAction = useCallback(
    (
      roomCode: string,
      action: { type: 'fold' | 'call' | 'raise' | 'check' | 'bet' | 'all-in'; amount?: number }
    ) => {
      // The backend reads `amount` at the top level, so flatten it here.
      socket?.emit('player_action', { roomCode, action: action.type, amount: action.amount });
    },
    [socket]
  );

  const value: GameServiceValue = {
    socket,
    isConnected,
    rooms,
    currentRoom,
    gameState,
    isInRoom,
    myPlayerId,
    winnerIds,
    getRooms,
    createRoom,
    joinRoom,
    leaveRoom,
    startGame,
    startNewRound,
    playerAction,
  };

  return createElement(GameServiceContext.Provider, { value }, children);
}

export function useGameService(): GameServiceValue {
  const context = useContext(GameServiceContext);
  if (!context) {
    throw new Error('useGameService must be used within a GameServiceProvider');
  }
  return context;
}
