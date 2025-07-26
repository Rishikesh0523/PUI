const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
require('dotenv').config();

// Import utilities
const { PokerGameEngine } = require('./poker-game-engine');
const { ensurePortAvailable, getConfiguredPort } = require('./port-manager');

// Fixed port configuration
const FIXED_BACKEND_PORT = 3001;
const PORT = getConfiguredPort('BACKEND_PORT', FIXED_BACKEND_PORT);

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: process.env.CORS_ORIGIN || "http://localhost:3000",
    methods: ["GET", "POST"]
  }
});

// Middleware
app.use(cors({
  origin: process.env.CORS_ORIGIN || "http://localhost:3000"
}));
app.use(express.json());

// Database setup
const dbPath = path.join(__dirname, 'database.sqlite');
const db = new sqlite3.Database(dbPath);

// Initialize database tables
db.serialize(() => {
  // Rooms table
  db.run(`CREATE TABLE IF NOT EXISTS rooms (
    id TEXT PRIMARY KEY,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    creator_address TEXT NOT NULL,
    settings TEXT NOT NULL,
    is_active BOOLEAN DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    blockchain_room_id TEXT,
    transaction_digest TEXT
  )`);

  // Game states table
  db.run(`CREATE TABLE IF NOT EXISTS game_states (
    room_id TEXT PRIMARY KEY,
    state TEXT NOT NULL,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (room_id) REFERENCES rooms (id)
  )`);

  // Players table
  db.run(`CREATE TABLE IF NOT EXISTS players (
    id TEXT PRIMARY KEY,
    wallet_address TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL,
    room_id TEXT,
    chips INTEGER DEFAULT 0,
    position INTEGER,
    is_active BOOLEAN DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (room_id) REFERENCES rooms (id)
  )`);
});

// Game state management
const gameRooms = new Map();
const playerConnections = new Map();
const gameEngines = new Map(); // Store poker game engines

// Utility functions
const generateRoomCode = () => {
  // Generate a more unique room code
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < 6; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};

const generateUniqueRoomCode = async () => {
  let attempts = 0;
  const maxAttempts = 10;
  
  while (attempts < maxAttempts) {
    const code = generateRoomCode();
    
    // Check if code already exists in database
    const existing = await new Promise((resolve, reject) => {
      db.get('SELECT code FROM rooms WHERE code = ? AND is_active = 1', [code], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
    
    if (!existing) {
      return code;
    }
    
    attempts++;
  }
  
  // Fallback: add timestamp
  return generateRoomCode() + Date.now().toString().slice(-2);
};

// Validate room settings and guarantee the blinds can never exceed the buy-in
// (otherwise the blinds put everyone all-in on the first hand and the game
// can't be played). Returns a clean settings object.
const sanitizeSettings = (raw = {}) => {
  const minBuyIn = Number(raw.minBuyIn) > 0 ? Number(raw.minBuyIn) : 1000000000;
  const maxBuyIn = Number(raw.maxBuyIn) >= minBuyIn ? Number(raw.maxBuyIn) : minBuyIn * 10;

  let maxPlayers = parseInt(raw.maxPlayers, 10);
  if (!Number.isFinite(maxPlayers) || maxPlayers < 2) maxPlayers = 6;
  if (maxPlayers > 8) maxPlayers = 8;

  let bigBlind = Number(raw.bigBlind);
  if (!Number.isFinite(bigBlind) || bigBlind <= 0 || bigBlind > minBuyIn / 2) {
    bigBlind = Math.max(1, Math.floor(minBuyIn / 100)); // ~100 BB stacks
  }
  let smallBlind = Number(raw.smallBlind);
  if (!Number.isFinite(smallBlind) || smallBlind <= 0 || smallBlind >= bigBlind) {
    smallBlind = Math.max(1, Math.floor(bigBlind / 2));
  }

  return { minBuyIn, maxBuyIn, maxPlayers, smallBlind, bigBlind };
};

const createGameState = (settings) => {
  return {
    id: Math.random().toString(36).substring(2, 9),
    players: [],
    communityCards: [],
    pot: 0,
    currentBet: 0,
    phase: 'waiting',
    dealerPosition: 0,
    activePlayerIndex: 0,
    smallBlindAmount: settings.smallBlind,
    bigBlindAmount: settings.bigBlind,
    maxPlayers: settings.maxPlayers,
    isGameActive: false,
    roundNumber: 0,
    sidePots: []
  };
};

// Utility function to convert MIST to SUI
const mistToSui = (mist) => mist / 1000000000;

// Blockchain winnings handler.
// `winnings` is the engine's per-winner breakdown ([{ playerId, amount }] in
// MIST). We translate it into on-chain payout instructions and ask the room
// creator's client to sign the distribute_winnings transaction.
const handleBlockchainWinnings = async (room, winnings) => {
  if (!room.blockchainRoomId || !Array.isArray(winnings) || winnings.length === 0) {
    return;
  }

  console.log(`Distributing blockchain winnings for room ${room.code}:`, winnings);

  const winningsDistribution = [];
  for (const { playerId, amount } of winnings) {
    if (!amount || amount <= 0) continue;
    const player = room.gameState.players.find(p => p.id === playerId);
    if (player && player.walletAddress) {
      winningsDistribution.push({
        address: player.walletAddress,
        amount: mistToSui(amount), // contract side converts back to MIST
      });
    }
  }

  if (winningsDistribution.length > 0) {
    io.to(room.id).emit('distribute_winnings', {
      roomObjectId: room.blockchainRoomId,
      winners: winningsDistribution,
    });
  }
};

// ── Hole-card privacy ──────────────────────────────────────────────
// A face-down placeholder that keeps the card count without leaking rank/suit.
const HIDDEN_CARD = { suit: 'hidden', rank: 'X', id: 'hidden' };

// Copy of a game state with every player's hole cards hidden from `viewerId`.
// The viewer always sees their own cards; non-folded hands are revealed once
// the hand reaches showdown. Pass viewerId = null for a pure spectator view.
const redactGameStateFor = (gameState, viewerId) => {
  if (!gameState || !Array.isArray(gameState.players)) return gameState;
  const reveal = gameState.phase === 'showdown' || gameState.phase === 'finished';
  return {
    ...gameState,
    players: gameState.players.map(p => {
      const canSee = p.id === viewerId || (reveal && !p.isFolded);
      if (canSee || !Array.isArray(p.cards) || p.cards.length === 0) return p;
      return { ...p, cards: p.cards.map(() => HIDDEN_CARD) };
    }),
  };
};

const redactRoomFor = (room, viewerId) => ({
  ...room,
  gameState: redactGameStateFor(room.gameState, viewerId),
});

// Rooms list for the lobby — no hole cards exposed to anyone.
const buildRoomsList = () => ({
  rooms: Array.from(gameRooms.values())
    .filter(r => r.isActive)
    .map(r => redactRoomFor(r, null)),
});

// Emit an event to every connected player in a room, each receiving a game
// state redacted from their own perspective. `build(viewerId)` returns payload.
const emitToRoomPerViewer = (room, eventName, build, options = {}) => {
  const { exceptSocketId } = options;
  for (const [socketId, conn] of playerConnections.entries()) {
    if (conn.roomId !== room.id) continue;
    if (exceptSocketId && socketId === exceptSocketId) continue;
    io.to(socketId).emit(eventName, build(conn.playerId));
  }
};

// If the current hand has finished, announce the winner(s) to the room and,
// for blockchain rooms, kick off the on-chain payout. Safe to call after any
// state-changing action (a no-op unless the hand is actually over).
const announceIfFinished = async (room, gameEngine) => {
  if (room.gameState.phase !== 'finished') return;

  const winners = gameEngine.getWinners ? gameEngine.getWinners() : [];
  const winnerIds = winners.map(w => w.id);
  console.log('🏆 Hand finished. Winners:', winnerIds);

  emitToRoomPerViewer(room, 'game_finished', (viewerId) => ({
    winners: winnerIds,
    gameState: redactGameStateFor(room.gameState, viewerId),
  }));

  if (room.blockchainRoomId) {
    try {
      const winnings = gameEngine.getWinnings ? gameEngine.getWinnings() : [];
      await handleBlockchainWinnings(room, winnings);
    } catch (error) {
      console.error('Failed to distribute blockchain winnings:', error);
      io.to(room.id).emit('blockchain_error', {
        message: 'Failed to distribute winnings automatically. Manual distribution required.',
        error: error.message,
      });
    }
  }
};

