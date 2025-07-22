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

