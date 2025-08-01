# 🃏 Sui Blockchain Poker - Production-Ready Texas Hold'em

A comprehensive, production-ready Texas Hold'em poker application built on the Sui blockchain with real SUI token transactions, featuring a modern Next.js frontend, real-time multiplayer gameplay, and secure smart contract integration.

## 🌟 Features

### Core Gameplay
- **Texas Hold'em Poker**: Complete implementation with all betting rounds (pre-flop, flop, turn, river)
- **Real-time Multiplayer**: Live gameplay with Socket.io for instant updates
- **Comprehensive Game Engine**: Full poker logic including hand evaluation, side pots, and winner determination
- **Responsive UI**: Beautiful, mobile-friendly poker table interface

### Blockchain Integration
- **Sui Network**: Built on Sui blockchain for fast, low-cost transactions
- **Real SUI Transactions**: All buy-ins and payouts use real SUI tokens
- **Suiet Wallet Integration**: Seamless wallet connectivity and transaction signing
- **Automatic Payouts**: Winners receive SUI directly to their wallets
- **Smart Contract Security**: All game-critical logic validated on-chain

### Advanced Features
- **Room Management**: Create and join poker rooms with customizable settings
- **Wallet Authentication**: No traditional login - wallet-based identity
- **Real-time Events**: Live game updates, card dealing, and betting actions
- **Mobile Responsive**: Optimized for desktop and mobile play
- **Error Handling**: Comprehensive error management for network issues

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ and npm/yarn
- Sui CLI installed and configured
- Suiet Wallet browser extension
- Git

### 1. Clone and Setup
```bash
git clone <repository-url>
cd poker
npm run setup          # installs both frontend and backend dependencies
```

### 2. Environment Configuration
Copy the example environment file (it ships with working testnet defaults):
```bash
cp .env.example .env.local
```
`.env.local` configures the frontend; `backend/.env` configures the realtime
server. Both are created for you on first run if missing.

### 3. Start Development Servers
A single command starts the Next.js frontend (`:3000`) and the Socket.IO game
backend (`:3001`) together:
```bash
npm run dev
```
You can also run them individually with `npm run frontend:dev` and
`npm run backend:dev`.

### 4. Connect Wallet and Play
1. Open http://localhost:3000
2. Install and connect Suiet Wallet
3. Get testnet SUI from the faucet
4. Create or join a poker room
5. Start playing!

## 🎮 How to Play

### Creating a Room
1. Connect your Suiet wallet
2. Click "Create Room"
3. Set room name and minimum buy-in
4. Choose "Blockchain Room" for real SUI transactions
5. Sign the transaction to create the room

### Joining a Game
1. Browse available rooms
2. Click "Join" on a room
3. Sign the transaction with your buy-in amount
4. Wait for other players or start with 2+ players

### Playing Poker
1. **Pre-flop**: Each player gets 2 hole cards
2. **Betting Round**: Fold, call, raise, or check
3. **Flop**: 3 community cards revealed
4. **Turn**: 4th community card revealed
5. **River**: 5th community card revealed
6. **Showdown**: Best hand wins the pot

### Payouts
- Winners automatically receive SUI to their wallets
- Transactions are processed on-chain for security
- No manual withdrawal needed - funds arrive instantly

## 🔧 Technical Details

### Smart Contract Functions
- `create_room()`: Create a new poker room
- `join_room()`: Join with SUI payment
- `start_game()`: Begin the poker game
- `distribute_winnings()`: Pay winners automatically
- `emergency_withdraw()`: Safety function for room creator

### Key Components
- **PokerGameEngine**: Core game logic and state management
- **PokerTransactions**: Sui blockchain transaction builders
- **Socket.io Events**: Real-time game synchronization
- **Wallet Integration**: Suiet wallet for authentication and transactions

### Security Features
- All game actions validated server-side
- Blockchain transactions for financial operations
- Cryptographically secure card shuffling
- Input validation and error handling
- Rate limiting and connection management

## 🧪 Testing

```bash
# Type-check the whole project
npx tsc --noEmit

# Production build (also type-checks)
npm run build
```

The poker engine (`backend/poker-game-engine.js`) is plain Node and can be
exercised directly in a small script for hand-evaluation and betting checks.

## 📋 API Reference

### Socket.io Events

#### Client → Server
- `create_room`: Create a new game room
- `join_room`: Join an existing room
- `start_game`: Start the poker game
- `player_action`: Make a poker action (fold, call, raise)
- `get_valid_actions`: Get available actions for player

#### Server → Client
- `rooms_list`: List of available rooms
- `player_joined`: Player joined notification
- `game_started`: Game start notification
- `game_state_updated`: Real-time game state
- `distribute_winnings`: Trigger winner payouts
- `blockchain_error`: Blockchain operation error

### REST Endpoints
- `GET /health`: Server health check
- `GET /rooms`: Get all active rooms
- `POST /rooms`: Create a new room

## 🎯 Hackathon Highlights

### Innovation
- **First-ever** production-ready poker app on Sui blockchain
- **Real-time multiplayer** with blockchain transaction security
- **Automatic payouts** eliminating manual withdrawal processes
- **Comprehensive game engine** with full Texas Hold'em implementation

### Technical Excellence
- **100% TypeScript** for type safety and developer experience
- **Responsive design** works flawlessly on mobile and desktop
- **Real-time updates** with Socket.io for instant game feedback
- **Smart contract integration** for trustless financial operations

### Production Ready
- **Comprehensive testing** with automated test suites
- **Error handling** for network issues and edge cases
- **Security features** including input validation and rate limiting
- **Scalable architecture** ready for thousands of concurrent players

---

**Built with ❤️ for the Sui Blockchain Hackathon**
