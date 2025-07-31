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

