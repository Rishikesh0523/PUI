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

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log(`User connected: ${socket.id}`);

  // Send current rooms list
  socket.on('get_rooms', () => {
    socket.emit('rooms_list', buildRoomsList());
  });

  // Create room
  socket.on('create_room', async (data) => {
    try {
      const { name, createdBy, code, blockchainRoomId, transactionDigest } = data;
      const settings = sanitizeSettings(data.settings);
      const roomCode = code || await generateUniqueRoomCode(); // Use blockchain-generated code if available
      const roomId = Math.random().toString(36).substring(2, 9);
      
      console.log('Creating room with data:', { name, roomCode, createdBy, settings });
      
      const room = {
        id: roomId,
        code: roomCode,
        name,
        gameState: createGameState(settings),
        createdBy,
        createdAt: new Date(),
        settings,
        isActive: true,
        // Blockchain integration fields
        blockchainRoomId: blockchainRoomId || null,
        transactionDigest: transactionDigest || null,
        isBlockchainBacked: !!blockchainRoomId
      };

      // Save to database with blockchain fields
      db.run(
        'INSERT INTO rooms (id, code, name, creator_address, settings, is_active, blockchain_room_id, transaction_digest) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [roomId, roomCode, name, createdBy, JSON.stringify(settings), true, blockchainRoomId, transactionDigest],
        function(err) {
          if (err) {
            console.error('Database error creating room:', err);
            
            // Handle specific database errors
            if (err.code === 'SQLITE_CONSTRAINT' && err.message.includes('UNIQUE constraint failed: rooms.code')) {
              socket.emit('error', { message: `Room code ${roomCode} already exists. Please try again.` });
            } else {
              socket.emit('error', { message: 'Failed to create room: Database error' });
            }
            return;
          }

          gameRooms.set(roomId, room);
          console.log('Room successfully created and added to gameRooms map:', roomId, room.name);
          
          // Save initial game state
          db.run(
            'INSERT INTO game_states (room_id, state) VALUES (?, ?)',
            [roomId, JSON.stringify(room.gameState)],
            function(gameStateErr) {
              if (gameStateErr) {
                console.error('Error saving game state:', gameStateErr);
                // Don't fail room creation for this, just log it
              }
            }
          );

          console.log('Emitting room_created event to creator');
          socket.emit('room_created', { room, roomCode });
          
          // Broadcast updated rooms list to all clients
          console.log('Broadcasting rooms list to all clients. Total rooms:', gameRooms.size);
          io.emit('rooms_list', buildRoomsList());
        }
      );
    } catch (error) {
      console.error('Create room error:', error);
      socket.emit('error', { message: `Failed to create room: ${error.message}` });
    }
  });

  // Join room
  socket.on('join_room', (data) => {
    try {
      const { roomCode, playerData } = data;
      console.log('🎯 Player attempting to join room:', { roomCode, playerData, socketId: socket.id });
      
      // Find room by code
      const room = Array.from(gameRooms.values()).find(r => r.code === roomCode);
      
      if (!room) {
        console.log('❌ Room not found:', roomCode);
        socket.emit('error', { message: 'Room not found' });
        return;
      }

      console.log('🎯 Found room:', room.code, 'with', room.gameState.players.length, 'players');

      // Check if player already in room
      const existingPlayer = room.gameState.players.find(p => p.walletAddress === playerData.walletAddress);
      
      if (existingPlayer) {
        // Reconnect existing player
        console.log('✅ Reconnecting existing player:', existingPlayer.id);
        existingPlayer.connectionStatus = 'connected';
        
        // CRITICAL: Set the player connection mapping
        playerConnections.set(socket.id, { roomId: room.id, playerId: existingPlayer.id });
        console.log('🔗 Player connection set:', { socketId: socket.id, roomId: room.id, playerId: existingPlayer.id });
        
        // Join socket room
        socket.join(room.id);
        console.log('🏠 Player joined socket room:', room.id);
        
        // Send updated room state to the reconnecting player
        socket.emit('room_joined', {
          room: redactRoomFor(room, existingPlayer.id),
          player: existingPlayer,
          gameState: redactGameStateFor(room.gameState, existingPlayer.id)
        });

      } else {
        // Check if room is full
        if (room.gameState.players.length >= room.settings.maxPlayers) {
          console.log('❌ Room is full');
          socket.emit('error', { message: 'Room is full' });
          return;
        }

        // Don't let a new player join in the middle of a hand — they'd be
        // spliced into the active player array and corrupt turn/seat indexing.
        // They may join once the current hand finishes (phase waiting/finished).
        const handInProgress = ['pre-flop', 'flop', 'turn', 'river', 'showdown'].includes(room.gameState.phase);
        if (handInProgress) {
          console.log('❌ Join blocked: hand in progress');
          socket.emit('error', { message: 'A hand is in progress. You can join once it finishes.' });
          return;
        }

        // Add new player
        const player = {
          id: Math.random().toString(36).substring(2, 9),
          walletAddress: playerData.walletAddress,
          displayName: playerData.displayName,
          chips: Number(room.settings?.minBuyIn) || 1000000000,
          cards: [],
          isActive: true,
          position: room.gameState.players.length,
          hasActed: false,
          currentBet: 0,
          totalContributed: 0,
          isFolded: false,
          isAllIn: false,
          isDealer: room.gameState.players.length === 0,
          isSmallBlind: false,
          isBigBlind: false,
          connectionStatus: 'connected'
        };

        console.log('✅ Adding new player:', player.id);
        room.gameState.players.push(player);
        
        // CRITICAL: Set the player connection mapping for new player
        playerConnections.set(socket.id, { roomId: room.id, playerId: player.id });
        console.log('🔗 New player connection set:', { socketId: socket.id, roomId: room.id, playerId: player.id });

        // Join socket room
        socket.join(room.id);
        console.log('🏠 New player joined socket room:', room.id);

        // Save player to database
        db.run(
          'INSERT INTO players (id, wallet_address, display_name, room_id, chips, position) VALUES (?, ?, ?, ?, ?, ?)',
          [player.id, player.walletAddress, player.displayName, room.id, player.chips, player.position],
          function(err) {
            if (err) {
              console.error('Error saving player to database:', err);
            } else {
              console.log('Player saved to database successfully:', player.walletAddress);
            }
          }
        );

        // Send room joined confirmation to the new player
        socket.emit('room_joined', {
          room: redactRoomFor(room, player.id),
          player: player,
          gameState: redactGameStateFor(room.gameState, player.id)
        });

        // Notify other players in room about the new player joining
        emitToRoomPerViewer(
          room,
          'player_joined',
          (viewerId) => ({ player, gameState: redactGameStateFor(room.gameState, viewerId) }),
          { exceptSocketId: socket.id }
        );
      }

      // Update game state in database
      db.run(
        'UPDATE game_states SET state = ?, updated_at = CURRENT_TIMESTAMP WHERE room_id = ?',
        [JSON.stringify(room.gameState), room.id]
      );

      // Send updated room state to all players in room (per-viewer redacted)
      emitToRoomPerViewer(room, 'room_updated', (viewerId) => ({ room: redactRoomFor(room, viewerId) }));

      // Broadcast updated rooms list to all clients
      io.emit('rooms_list', buildRoomsList());

      // Debug: Show current player connections
      console.log('🔍 Current player connections:');
      playerConnections.forEach((connection, socketId) => {
        console.log(`  ${socketId} -> Room: ${connection.roomId}, Player: ${connection.playerId}`);
      });

      console.log('✅ Player successfully joined/reconnected to room:', {
        playerId: existingPlayer?.id || room.gameState.players[room.gameState.players.length - 1]?.id,
        roomCode: room.code,
        totalPlayers: room.gameState.players.length,
        socketId: socket.id
      });

    } catch (error) {
      console.error('Join room error:', error);
      socket.emit('error', { message: 'Failed to join room' });
    }
  });

  // Leave room
  socket.on('leave_room', (data) => {
    try {
      const { roomCode } = data;
      const connection = playerConnections.get(socket.id);
      
      if (connection) {
        const room = gameRooms.get(connection.roomId);
        if (room) {
          const player = room.gameState.players.find(p => p.id === connection.playerId);
          if (player) {
            player.connectionStatus = 'disconnected';
          }

          socket.leave(room.id);
          playerConnections.delete(socket.id);

          // Update game state
          db.run(
            'UPDATE game_states SET state = ?, updated_at = CURRENT_TIMESTAMP WHERE room_id = ?',
            [JSON.stringify(room.gameState), room.id]
          );

          // Notify room
          io.to(room.id).emit('player_left', { 
            playerId: connection.playerId,
            gameState: room.gameState 
          });
        }
      }
    } catch (error) {
      console.error('Leave room error:', error);
    }
  });

  // Start game
  socket.on('start_game', async (data) => {
    try {
      const { roomCode } = data;
      const connection = playerConnections.get(socket.id);
      
      if (!connection) {
        socket.emit('error', { message: 'Player not in a room' });
        return;
      }

      const room = gameRooms.get(connection.roomId);
      if (!room) {
        socket.emit('error', { message: 'Room not found' });
        return;
      }

      if (room.gameState.players.length < 2) {
        socket.emit('error', { message: 'Need at least 2 players to start' });
        return;
      }

      // Create poker game engine
      const gameEngine = new PokerGameEngine(room.gameState);
      gameEngines.set(room.id, gameEngine);

      // Start the game
      const newGameState = gameEngine.startGame();
      room.gameState = newGameState;

      // Update game state in database
      db.run(
        'UPDATE game_states SET state = ?, updated_at = CURRENT_TIMESTAMP WHERE room_id = ?',
        [JSON.stringify(room.gameState), room.id]
      );

      // Notify the room that the game started. Each player receives a state
      // redacted from their own perspective, so they only see their own cards.
      emitToRoomPerViewer(room, 'game_started', (viewerId) => ({
        gameState: redactGameStateFor(room.gameState, viewerId),
      }));
      emitToRoomPerViewer(room, 'game_state_updated', (viewerId) => ({
        gameState: redactGameStateFor(room.gameState, viewerId),
      }));

      // If the blinds already settled the hand (everyone all-in), announce it.
      await announceIfFinished(room, gameEngine);

    } catch (error) {
      console.error('Start game error:', error);
      socket.emit('error', { message: 'Failed to start game' });
    }
  });

  // Player action (enhanced with game engine)
  socket.on('player_action', async (data) => {
    try {
      const { roomId, roomCode, playerId, action, amount } = data;
      console.log('🎯 Received player_action:', { roomId, roomCode, playerId, action, amount, socketId: socket.id });
      
      const connection = playerConnections.get(socket.id);
      console.log('🔍 Player connection lookup:', { socketId: socket.id, connection });
      
      if (!connection) {
        console.log('❌ Player not in a room - no connection found for socket:', socket.id);
        console.log('🔍 All current connections:');
        playerConnections.forEach((conn, sId) => {
          console.log(`  ${sId} -> Room: ${conn.roomId}, Player: ${conn.playerId}`);
        });
        socket.emit('error', { message: 'Player not in a room' });
        return;
      }

      const room = gameRooms.get(connection.roomId);
      if (!room) {
        console.log('❌ Room not found for ID:', connection.roomId);
        socket.emit('error', { message: 'Room not found' });
        return;
      }

      console.log('✅ Found room:', room.code, 'for player action');

      const gameEngine = gameEngines.get(room.id);
      if (!gameEngine) {
        console.log('❌ Game not started for room:', room.id);
        socket.emit('error', { message: 'Game not started' });
        return;
      }

      const player = room.gameState.players.find(p => p.id === connection.playerId);
      if (!player) {
        console.log('❌ Player not found in room. Player ID:', connection.playerId);
        console.log('🔍 Players in room:', room.gameState.players.map(p => ({ id: p.id, name: p.displayName })));
        socket.emit('error', { message: 'Player not found' });
        return;
      }

      console.log('✅ Found player:', player.displayName, 'attempting action:', action);

      // Validate it's the player's turn
      const activePlayerIndex = room.gameState.activePlayerIndex;
      const currentActivePlayer = room.gameState.players[activePlayerIndex];
      
      console.log('🎮 Turn validation:', {
        activePlayerIndex,
        currentActivePlayer: currentActivePlayer?.displayName,
        requestingPlayer: player.displayName,
        isPlayersTurn: currentActivePlayer?.id === connection.playerId
      });

      if (currentActivePlayer?.id !== connection.playerId) {
        console.log('❌ Not player\'s turn. Current player:', currentActivePlayer?.displayName, 'Requesting player:', player.displayName);
        socket.emit('error', { message: 'Not your turn' });
        return;
      }

      console.log('✅ Processing action through game engine...');
      
      // Process action through game engine
      const actionType = typeof action === 'string' ? action : action.type;
      
      console.log('🎯 About to call processPlayerAction with:', {
        playerId: connection.playerId,
        actionType,
        amount: amount || 0
      });
      
      try {
        const newGameState = gameEngine.processPlayerAction(connection.playerId, actionType, amount || 0);
        room.gameState = newGameState;

        console.log('✅ Action processed successfully. New game state:', {
          phase: room.gameState.phase,
          activePlayerIndex: room.gameState.activePlayerIndex,
          activePlayer: room.gameState.players[room.gameState.activePlayerIndex]?.displayName,
          pot: room.gameState.pot,
          currentBet: room.gameState.currentBet
        });
      } catch (gameEngineError) {
        console.error('❌ Game engine error:', gameEngineError.message);
        socket.emit('error', { message: gameEngineError.message });
        return;
      }

      // Update game state in database
      db.run(
        'UPDATE game_states SET state = ?, updated_at = CURRENT_TIMESTAMP WHERE room_id = ?',
        [JSON.stringify(room.gameState), room.id]
      );

      // Notify room about the player action (per-viewer redacted state).
      console.log('📤 Sending player_action response:', {
        actionSent: actionType,
        playerLastAction: player.lastAction,
        responseTo: player.displayName
      });
      emitToRoomPerViewer(room, 'player_action', (viewerId) => ({
        playerId: player.id,
        playerName: player.displayName,
        action: actionType,
        amount: amount || 0,
        gameState: redactGameStateFor(room.gameState, viewerId),
      }));

      // Check if game phase changed
      if (room.gameState.phase === 'flop' || room.gameState.phase === 'turn' || room.gameState.phase === 'river') {
        // Community cards were dealt
        console.log('🃏 Community cards dealt for phase:', room.gameState.phase);
        io.to(room.id).emit('community_cards', {
          cards: room.gameState.communityCards,
          phase: room.gameState.phase
        });
      }

      // If the hand finished, announce winners + handle blockchain payouts.
      await announceIfFinished(room, gameEngine);

      // Send updated game state to all players (per-viewer redacted)
      emitToRoomPerViewer(room, 'game_state_updated', (viewerId) => ({
        gameState: redactGameStateFor(room.gameState, viewerId),
      }));

    } catch (error) {
      console.error('🚨 Player action error:', error);
      socket.emit('error', { message: error.message || 'Failed to process action' });
    }
  });

  // Get valid actions for a player
  socket.on('get_valid_actions', (data) => {
    try {
      const connection = playerConnections.get(socket.id);
      
      if (!connection) {
        socket.emit('error', { message: 'Player not in a room' });
        return;
      }

      const room = gameRooms.get(connection.roomId);
      if (!room) {
        socket.emit('error', { message: 'Room not found' });
        return;
      }

      const gameEngine = gameEngines.get(room.id);
      if (!gameEngine) {
        socket.emit('valid_actions', { actions: [] });
        return;
      }

      const validActions = gameEngine.getValidActions(connection.playerId);
      socket.emit('valid_actions', { actions: validActions });

    } catch (error) {
      console.error('Get valid actions error:', error);
      socket.emit('error', { message: 'Failed to get valid actions' });
    }
  });

  // Start new round
  socket.on('start_new_round', async (data) => {
    try {
      const connection = playerConnections.get(socket.id);
      
      if (!connection) {
        socket.emit('error', { message: 'Player not in a room' });
        return;
      }

      const room = gameRooms.get(connection.roomId);
      if (!room) {
        socket.emit('error', { message: 'Room not found' });
        return;
      }

      const gameEngine = gameEngines.get(room.id);
      if (!gameEngine) {
        socket.emit('error', { message: 'Game not started' });
        return;
      }

      // A new hand can be dealt once the previous one finished and at least two
      // players still have chips. canStartGame() is intentionally NOT used here:
      // it only permits the very first game (when no game is active yet).
      const fundedPlayers = room.gameState.players.filter(p => p.chips > 0);
      if (fundedPlayers.length < 2) {
        socket.emit('error', { message: 'Need at least 2 funded players for another hand' });
        return;
      }

      // Start new round
      const newGameState = gameEngine.startNewRound();
      room.gameState = newGameState;

      // Update game state in database
      db.run(
        'UPDATE game_states SET state = ?, updated_at = CURRENT_TIMESTAMP WHERE room_id = ?',
        [JSON.stringify(room.gameState), room.id]
      );

      // Notify room about the new round (per-viewer redacted state).
      emitToRoomPerViewer(room, 'new_round_started', (viewerId) => ({
        gameState: redactGameStateFor(room.gameState, viewerId),
      }));
      emitToRoomPerViewer(room, 'game_state_updated', (viewerId) => ({
        gameState: redactGameStateFor(room.gameState, viewerId),
      }));

      // Handle the rare case where the new hand is immediately all-in.
      await announceIfFinished(room, gameEngine);

    } catch (error) {
      console.error('Start new round error:', error);
      socket.emit('error', { message: 'Failed to start new round' });
    }
  });

  // Handle disconnection
  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.id}`);
    
    const connection = playerConnections.get(socket.id);
    if (connection) {
      const room = gameRooms.get(connection.roomId);
      if (room) {
        const player = room.gameState.players.find(p => p.id === connection.playerId);
        if (player) {
          player.connectionStatus = 'disconnected';
          
          // Update game state
          db.run(
            'UPDATE game_states SET state = ?, updated_at = CURRENT_TIMESTAMP WHERE room_id = ?',
            [JSON.stringify(room.gameState), room.id]
          );

          // Notify room
          io.to(room.id).emit('player_disconnected', { 
            playerId: connection.playerId,
            gameState: room.gameState 
          });
        }
      }
      playerConnections.delete(socket.id);
    }
  });
});

// Load existing rooms from database on startup
db.all('SELECT * FROM rooms WHERE is_active = 1', [], (err, rows) => {
  if (err) {
    console.error('Error loading rooms:', err);
    return;
  }

  rows.forEach(row => {
    const room = {
      id: row.id,
      code: row.code,
      name: row.name,
      createdBy: row.creator_address,
      createdAt: new Date(row.created_at),
      settings: JSON.parse(row.settings),
      isActive: Boolean(row.is_active),
      // Restore blockchain linkage so payouts keep working after a restart
      blockchainRoomId: row.blockchain_room_id || null,
      transactionDigest: row.transaction_digest || null,
      isBlockchainBacked: !!row.blockchain_room_id,
      gameState: createGameState(JSON.parse(row.settings))
    };

    // Load game state if exists
    db.get('SELECT state FROM game_states WHERE room_id = ?', [row.id], (err, stateRow) => {
      if (!err && stateRow) {
        room.gameState = JSON.parse(stateRow.state);
      }
      gameRooms.set(room.id, room);
    });
  });
});

// API Routes
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'Sui Poker Backend is running' });
});

app.get('/api/rooms', (req, res) => {
  const rooms = Array.from(gameRooms.values()).filter(room => room.isActive);
  res.json({ rooms });
});

// Start server with port validation
async function startServer() {
  try {
    // Ensure the port is available before starting
    await ensurePortAvailable(PORT, 'Sui Poker Backend');
    
    server.listen(PORT, () => {
      console.log(`\n🚀 Sui Poker Backend successfully started!`);
      console.log(`📡 Server running on: http://localhost:${PORT}`);
      console.log(`📊 Database: ${dbPath}`);
      console.log(`🌐 CORS enabled for: ${process.env.CORS_ORIGIN || "http://localhost:3000"}`);
      console.log(`🎮 Ready to accept poker games!\n`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Start the server
startServer();

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n📴 Shutting down server...');
  db.close((err) => {
    if (err) {
      console.error('Error closing database:', err);
    } else {
      console.log('Database connection closed.');
    }
    process.exit(0);
  });
});
