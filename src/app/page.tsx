"use client";

import { useState, useEffect } from "react";
import {
  Heart,
  Diamond,
  Club,
  Spade,
  Users,
  DollarSign,
  Shield,
  Gamepad2,
  Trophy,
  Zap,
} from "lucide-react";
import { useGameService } from "@/hooks/useGameService";
import { useWalletConnection } from "@/hooks/useWalletConnection";
import { useBlockchainPoker } from "@/hooks/useBlockchainPoker";
import { GameRoom } from "../components/GameRoom";
import { GettingStartedModal } from "../components/GettingStartedModal";
import { WalletSelectionModal } from "../components/WalletSelectionModal";
import { formatSuiWithUnit } from "@/lib/format";
import toast from "react-hot-toast";

export default function Home() {
  const gameService = useGameService();
  const wallet = useWalletConnection();
  const blockchain = useBlockchainPoker();
  const [roomCode, setRoomCode] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showGettingStarted, setShowGettingStarted] = useState(false);
  const [showWalletModal, setShowWalletModal] = useState(false);
  const [roomSettings, setRoomSettings] = useState({
    name: "",
    minBuyIn: 1000000000, // 1 SUI in MIST
    maxBuyIn: 10000000000, // 10 SUI in MIST
    maxPlayers: 6,
    smallBlind: 50000000, // 0.05 SUI in MIST
    bigBlind: 100000000, // 0.1 SUI in MIST
  });
  const [autoJoinRoomCode, setAutoJoinRoomCode] = useState<string | null>(null);

  // Wallet extensions only exist in the browser, so anything that depends on
  // the detected wallet list must wait until after mount to avoid a server/
  // client hydration mismatch.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Load rooms on mount
  useEffect(() => {
    if (gameService.isConnected) {
      gameService.getRooms();
    }
  }, [gameService.isConnected]);

  // Debug: Track room list changes
  useEffect(() => {
    console.log("Rooms list updated:", gameService.rooms);
  }, [gameService.rooms]);

  // Auto-join room after creation
  useEffect(() => {
    if (autoJoinRoomCode && wallet.currentAccount && gameService.isConnected) {
      console.log("Auto-joining room after creation:", autoJoinRoomCode);

      const joinRoom = async () => {
        try {
          await gameService.joinRoom(autoJoinRoomCode, {
            walletAddress: wallet.currentAccount!.address,
            displayName: wallet.currentAccount!.address.slice(0, 8) + "...",
          });
          setAutoJoinRoomCode(null); // Clear the auto-join flag
        } catch (error) {
          console.error("Failed to auto-join room:", error);
          toast.error("Failed to join the room you created");
          setAutoJoinRoomCode(null);
        }
      };

      // Small delay to ensure room is fully created
      setTimeout(joinRoom, 500);
    }
  }, [autoJoinRoomCode, wallet.currentAccount, gameService.isConnected]);

  const handleJoinRoom = async () => {
    if (!roomCode.trim()) {
      toast.error("Please enter a room code");
      return;
    }

    if (!wallet.isConnected || !wallet.currentAccount) {
      toast.error("Please connect your wallet first");
      return;
    }

    try {
      // Find the room to get its blockchain info
      const room = gameService.rooms.find(
        (r) => r.code === roomCode.toUpperCase(),
      );

      if (!room) {
        toast.error("Room not found");
        return;
      }

      console.log("Joining room:", room);

      // Check if room is blockchain-backed
      if (room.blockchainRoomId) {
        console.log("Joining blockchain room:", room.blockchainRoomId);

        // Step 1: Join room on blockchain with SUI payment
        const minBuyIn = room.settings?.minBuyIn || room.minBuyIn || 1000000000;

        console.log("Attempting blockchain join with buy-in:", minBuyIn);
        const blockchainResult = await blockchain.joinBlockchainRoom(
          room.blockchainRoomId,
          minBuyIn,
        );
        console.log("Blockchain join result:", blockchainResult);

        // Step 2: Join room in backend (for game state)
        console.log("Joining backend room...");
        await gameService.joinRoom(roomCode, {
          walletAddress: wallet.currentAccount.address,
          displayName: `Player ${wallet.currentAccount.address.slice(0, 6)}...`,
        });

        toast.success("Successfully joined blockchain room!");
      } else {
        console.log("Joining legacy room...");
        // Legacy join (no blockchain transaction)
        await gameService.joinRoom(roomCode, {
          walletAddress: wallet.currentAccount.address,
          displayName: `Player ${wallet.currentAccount.address.slice(0, 6)}...`,
        });

        toast.success("Successfully joined room!");
      }
    } catch (error: any) {
      console.error("Error joining room:", error);
      toast.error(`Failed to join room: ${error.message}`);

      // Additional error details for debugging
      console.error("Full error details:", {
        error,
        walletConnected: wallet.isConnected,
        walletAccount: wallet.currentAccount,
        roomCode,
        availableRooms: gameService.rooms,
      });
    }
  };

  const handleCreateRoom = () => {
    if (!wallet.isConnected || !wallet.currentAccount) {
      toast.error("Please connect your wallet first");
      return;
    }

    setShowCreateModal(true);
  };

  const handleStartGame = () => {
    if (gameService.currentRoom) {
      gameService.startGame(gameService.currentRoom.code);
    }
  };

  const submitCreateRoom = async () => {
    if (!wallet.isConnected || !wallet.currentAccount) {
      toast.error("Please connect your wallet first");
      return;
    }

    if (!roomSettings.name.trim()) {
      toast.error("Please enter a room name");
      return;
    }

    if (!roomSettings.minBuyIn || roomSettings.minBuyIn <= 0 || Number.isNaN(roomSettings.minBuyIn)) {
      toast.error("Minimum buy-in must be greater than 0 SUI");
      return;
    }

    try {
      console.log("Creating room with settings:", roomSettings);

      // Generate a room code for fallback
      const fallbackRoomCode = Math.random()
        .toString(36)
        .substring(2, 8)
        .toUpperCase();

      // Derive blinds from the buy-in so every player starts with a sensible
      // stack (~100 big blinds). Fixed blinds larger than the buy-in would put
      // everyone all-in on the very first hand.
      const bigBlind = Math.max(1, Math.floor(roomSettings.minBuyIn / 100));
      const smallBlind = Math.max(1, Math.floor(bigBlind / 2));

      let roomData = {
        name: roomSettings.name.trim(),
        settings: {
          minBuyIn: roomSettings.minBuyIn,
          maxBuyIn: roomSettings.maxBuyIn,
          maxPlayers: roomSettings.maxPlayers,
          smallBlind,
          bigBlind,
        },
        createdBy: wallet.currentAccount.address,
        code: fallbackRoomCode,
        blockchainRoomId: null as string | null,
        transactionDigest: null as string | null,
      };

      // Try blockchain room creation first, but don't fail if it doesn't work
      try {
        console.log("Attempting blockchain room creation...");
        const blockchainResult = await blockchain.createBlockchainRoom({
          name: roomSettings.name.trim(),
          minBuyIn: roomSettings.minBuyIn,
        });

        console.log("Blockchain room created successfully:", blockchainResult);

        // Update room data with blockchain info
        roomData = {
          ...roomData,
          code: blockchainResult.roomCode,
          blockchainRoomId: blockchainResult.roomObjectId,
          transactionDigest: blockchainResult.transactionDigest,
        };
      } catch (blockchainError) {
        console.warn(
          "Blockchain room creation failed, falling back to regular room:",
          blockchainError,
        );
        // Continue with regular room creation - this is not a fatal error
      }

      console.log("Creating backend room with data:", roomData);

      gameService.createRoom(roomData);

      // Set auto-join flag to join the room after creation
      setAutoJoinRoomCode(roomData.code);

      // Close modal and reset form
      setShowCreateModal(false);
      setRoomSettings({
        name: "",
        minBuyIn: 1000000000,
        maxBuyIn: 10000000000,
        maxPlayers: 6,
        smallBlind: 50000000,
        bigBlind: 100000000,
      });

      console.log("Room creation request sent to backend");
    } catch (error: any) {
      console.error("Error creating room:", error);
      toast.error(`Failed to create room: ${error.message || "Unknown error"}`);

      // Additional error details for debugging
      console.error("Full error details:", {
        error,
        walletConnected: wallet.isConnected,
        walletAccount: wallet.currentAccount,
        roomSettings,
      });
    }
  };

  // If player is in a room, show the game room interface
  if (gameService.isInRoom && gameService.currentRoom) {
    return (
      <GameRoom
        room={gameService.currentRoom as any}
        onLeave={() => gameService.leaveRoom(gameService.currentRoom!.code)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-900 via-green-800 to-emerald-900">
      {/* Header */}
      <header className="border-b border-green-500/20 bg-black/20 backdrop-blur-md">
        <div className="container mx-auto px-4 py-4 flex justify-between items-center">
          <div className="flex items-center space-x-2">
            <Spade className="w-8 h-8 text-green-400" />
            <h1 className="text-2xl font-bold text-white">Sui Poker</h1>
          </div>
          <div className="flex items-center space-x-4">
            <button
              onClick={() => setShowGettingStarted(true)}
              className="hidden md:flex items-center space-x-2 px-4 py-2 bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 rounded-lg border border-blue-500/30 transition-all duration-200"
            >
              <span className="text-sm">Getting Started</span>
            </button>
            {mounted && !wallet.isConnected && (
              <div className="hidden md:block text-sm text-yellow-400 bg-yellow-400/10 px-3 py-1 rounded-full border border-yellow-400/20">
                {wallet.availableWallets.length > 0
                  ? "Connect your Sui Wallet"
                  : "Please install a Sui wallet first"}
              </div>
            )}
            {/* Game Server Connection Status */}
            <div
              className={`hidden md:block text-sm px-3 py-1 rounded-full border ${
                gameService.isConnected
                  ? "text-green-400 bg-green-400/10 border-green-400/20"
                  : "text-red-400 bg-red-400/10 border-red-400/20"
              }`}
            >
              {gameService.isConnected
                ? "Game Server Online"
                : "Game Server Offline"}
            </div>
            <button
              onClick={() => {
                if (wallet.isConnected) {
                  wallet.disconnect();
                } else {
                  // Show wallet selection modal if multiple wallets available
                  if (wallet.availableWallets.length > 1) {
                    setShowWalletModal(true);
                  } else {
                    // Auto-connect if only one wallet available
                    wallet.connect();
                  }
                }
              }}
              disabled={wallet.isLoading}
              className={`px-6 py-2 rounded-lg font-medium transition-colors ${
                wallet.isConnected
                  ? "bg-green-600 hover:bg-green-700 text-white"
                  : "bg-blue-600 hover:bg-blue-700 text-white"
              } ${wallet.isLoading ? "opacity-50 cursor-not-allowed" : ""}`}
            >
              {!mounted
                ? "Connect Wallet"
                : wallet.isLoading
                  ? "Connecting..."
                  : wallet.isConnected
                    ? `Connected (${wallet.balance} SUI)`
                    : wallet.availableWallets.length > 0
                      ? "Connect Wallet"
                      : "Install Wallet"}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        {/* Hero Section */}
        <div className="text-center mb-12">
          <div className="relative">
            <h2 className="text-6xl font-bold mb-6 text-white drop-shadow-lg">
              Sui Poker Arena
            </h2>
          </div>
          <p className="text-2xl text-green-100 mb-4 font-medium">
            Play Texas Hold&apos;em with SUI tokens on the blockchain
          </p>
        </div>

        {/* Game Actions */}
        <div className="max-w-5xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Join Room */}
            <div className="bg-gradient-to-br from-black/40 to-black/20 backdrop-blur-md rounded-xl p-8 border border-green-500/30 hover:border-green-400 transition-all duration-300 shadow-xl">
              <h3 className="text-2xl font-semibold text-white mb-6 flex items-center">
                Join Existing Game
              </h3>
              <div className="space-y-6">
                <div>
                  <label
                    htmlFor="roomCode"
                    className="block text-sm font-medium text-green-100 mb-3"
                  >
                    Room Code
                  </label>
                  <input
                    type="text"
                    id="roomCode"
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                    placeholder="Enter 6-digit room code (e.g., ABC123)"
                    className="w-full px-4 py-3 bg-black/50 border-2 border-green-500/30 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:border-green-500 focus:ring-2 focus:ring-green-500/20 transition-all"
                    maxLength={6}
                  />
                </div>
                <button
                  onClick={handleJoinRoom}
                  disabled={
                    !wallet.isConnected ||
                    !gameService.isConnected ||
                    blockchain.isTransacting
                  }
                  className="w-full bg-gradient-to-r from-green-600 to-green-700 hover:from-green-700 hover:to-green-800 disabled:from-gray-600 disabled:to-gray-700 disabled:cursor-not-allowed text-white font-semibold py-3 px-6 rounded-lg transition-all duration-200 transform hover:scale-105 shadow-lg"
                >
                  {blockchain.isTransacting
                    ? "Joining..."
                    : !wallet.isConnected
                      ? "Connect Wallet First"
                      : !gameService.isConnected
                        ? "Connecting to Server..."
                        : "Join Room"}
                </button>
              </div>
            </div>

            {/* Create Room */}
            <div className="bg-gradient-to-br from-black/40 to-black/20 backdrop-blur-md rounded-xl p-8 border border-blue-500/30 hover:border-blue-400 transition-all duration-300 shadow-xl">
              <h3 className="text-2xl font-semibold text-white mb-6 flex items-center">
                Create New Game
              </h3>
              <div className="space-y-6">
                <div className="bg-blue-500/10 p-4 rounded-lg border border-blue-500/20">
                  <p className="text-blue-100 text-sm flex items-center">
                    {/* <Zap className="w-4 h-4 mr-2 text-blue-400" /> */}
                    Create your own <br />private poker room <br />with custom settings
                  </p>
                </div>
                <button
                  onClick={handleCreateRoom}
                  disabled={!wallet.isConnected || !gameService.isConnected}
                  className="w-full bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 disabled:from-gray-600 disabled:to-gray-700 disabled:cursor-not-allowed text-white font-semibold py-3 px-6 rounded-lg transition-all duration-200 transform hover:scale-105 shadow-lg"
                >
                  {!wallet.isConnected
                    ? "Connect Wallet First"
                    : !gameService.isConnected
                      ? "Connecting to Server..."
                      : "Create New Room"}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Active Rooms */}
        <div className="max-w-5xl mx-auto mt-16">
          <h3 className="text-3xl font-semibold text-white mb-8 flex items-center">
            <div className="bg-green-500/20 w-12 h-12 rounded-full flex items-center justify-center mr-4">
              <Club className="w-6 h-6 text-green-400" />
            </div>
            Active Rooms ({gameService.rooms.length})
          </h3>
          <div className="bg-gradient-to-br from-black/40 to-black/20 backdrop-blur-md rounded-xl border border-green-500/30 overflow-hidden shadow-2xl">
            {gameService.rooms.length === 0 ? (
              <div className="p-12">
                <div className="text-center text-gray-400 py-8">
                  <div className="bg-gray-500/10 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6">
                    <Users className="w-10 h-10 opacity-50" />
                  </div>
                  <p className="text-xl font-semibold mb-2">
                    No active rooms found
                  </p>
                  <p className="text-sm">
                    Connect your wallet and create a room to get started!
                  </p>
                  <div className="mt-6 flex justify-center space-x-2">
                    <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                    <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse delay-100"></div>
                    <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse delay-200"></div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-6">
                <div className="space-y-4">
                  {gameService.rooms.map((room) => (
                    <div
                      key={room.id}
                      className="bg-gradient-to-r from-black/50 to-black/30 rounded-xl p-6 border border-green-500/20 hover:border-green-400 transition-all duration-300 shadow-lg"
                    >
                      <div className="flex justify-between items-center">
                        <div className="flex-1">
                          <h4 className="text-white font-semibold text-lg flex items-center space-x-3 mb-2">
                            <span>{room.name}</span>
                            {room.isBlockchainBacked && (
                              <span className="px-3 py-1 bg-gradient-to-r from-blue-500 to-blue-600 text-white text-xs font-semibold rounded-full border border-blue-400">
                                Blockchain Verified
                              </span>
                            )}
                          </h4>
                          <div className="grid grid-cols-2 gap-4 text-sm">
                            <p className="text-green-100 flex items-center">
                              Room Code:{" "}
                              <span className="font-mono font-semibold ml-1 bg-green-500/20 px-2 py-1 rounded text-green-400">
                                {room.code}
                              </span>
                            </p>
                            <p className="text-green-100 flex items-center">
                              Players:{" "}
                              <span className="font-semibold ml-1">
                                {room.playerCount || 0}/{room.maxPlayers || 6}
                              </span>
                            </p>
                            <p className="text-green-100 flex items-center">
                              Min Buy-in:{" "}
                              <span className="font-semibold ml-1">
                                {formatSuiWithUnit(
                                  room.minBuyIn ||
                                    room.settings?.minBuyIn ||
                                    1000000000
                                )}
                              </span>
                            </p>
                            <p className="text-green-100 flex items-center">
                              Status:{" "}
                              <span
                                className={`font-semibold ml-1 px-2 py-1 rounded text-xs ${
                                  room.isActive
                                    ? "bg-green-500/20 text-green-400"
                                    : "bg-yellow-500/20 text-yellow-400"
                                }`}
                              >
                                {room.isActive ? "Playing" : "Waiting"}
                              </span>
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center ml-6">
                          <button
                            onClick={() => {
                              setRoomCode(room.code);
                              handleJoinRoom();
                            }}
                            disabled={
                              !wallet.isConnected ||
                              (room.playerCount || 0) >=
                                (room.maxPlayers ||
                                  room.settings?.maxPlayers ||
                                  6) ||
                              blockchain.isTransacting
                            }
                            className="px-6 py-3 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 disabled:from-gray-600 disabled:to-gray-700 disabled:cursor-not-allowed text-white font-semibold rounded-lg transition-all duration-200 transform hover:scale-105 shadow-lg"
                          >
                            {blockchain.isTransacting
                              ? "Joining..."
                              : room.isBlockchainBacked
                                ? "Join & Pay"
                                : "Join Room"}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Create Room Modal */}
        {showCreateModal && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
            <div className="bg-gray-900 border border-green-500/20 rounded-lg p-6 w-full max-w-md mx-4">
              <h3 className="text-xl font-semibold text-white mb-4">
                Create New Room
              </h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-green-100 mb-2">
                    Room Name
                  </label>
                  <input
                    type="text"
                    value={roomSettings.name}
                    onChange={(e) =>
                      setRoomSettings({ ...roomSettings, name: e.target.value })
                    }
                    placeholder="Enter room name"
                    className="w-full px-3 py-2 bg-black/50 border border-green-500/30 rounded text-white placeholder-gray-400 focus:outline-none focus:border-green-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-green-100 mb-2">
                      Min Buy-in (SUI)
                    </label>
                    <input
                      type="number"
                      min={0.1}
                      step={0.1}
                      value={roomSettings.minBuyIn / 1000000000}
                      onChange={(e) => {
                        const sui = parseFloat(e.target.value);
                        setRoomSettings({
                          ...roomSettings,
                          minBuyIn: (Number.isNaN(sui) ? 0 : Math.max(0, sui)) * 1000000000,
                        });
                      }}
                      className="w-full px-3 py-2 bg-black/50 border border-green-500/30 rounded text-white focus:outline-none focus:border-green-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-green-100 mb-2">
                      Max Players
                    </label>
                    <select
                      value={roomSettings.maxPlayers}
                      onChange={(e) =>
                        setRoomSettings({
                          ...roomSettings,
                          maxPlayers: parseInt(e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 bg-black/50 border border-green-500/30 rounded text-white focus:outline-none focus:border-green-500"
                    >
                      {[2, 3, 4, 5, 6, 7, 8].map((num) => (
                        <option key={num} value={num}>
                          {num}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="flex space-x-3 mt-6">
                  <button
                    onClick={() => setShowCreateModal(false)}
                    className="flex-1 px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={submitCreateRoom}
                    disabled={blockchain.isTransacting}
                    className="flex-1 px-4 py-2 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded transition-colors"
                  >
                    {blockchain.isTransacting
                      ? "Creating on Blockchain..."
                      : "Create Room"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Getting Started Modal */}
        <GettingStartedModal
          isOpen={showGettingStarted}
          onClose={() => setShowGettingStarted(false)}
        />

        {/* Wallet Selection Modal */}
        <WalletSelectionModal
          isOpen={showWalletModal}
          onClose={() => setShowWalletModal(false)}
          onSelectWallet={(walletName) => {
            setShowWalletModal(false);
            wallet.connectSpecificWallet(walletName);
          }}
          availableWallets={wallet.availableWallets}
          isLoading={wallet.isLoading}
        />
      </main>

      {/* Footer */}
      <footer className="border-t border-green-500/20 bg-black/20 backdrop-blur-md mt-16 py-6">
        <div className="container mx-auto text-center text-sm text-green-100">
          <p>Sui Poker - Decentralized Texas Hold&apos;em on Sui Blockchain</p>
        </div>
      </footer>
    </div>
  );
}