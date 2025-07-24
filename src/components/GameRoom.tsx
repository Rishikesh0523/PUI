'use client';

import React, { useState, useEffect } from 'react';
import { useGameService } from '@/hooks/useGameService';
import { useWalletConnection } from '@/hooks/useWalletConnection';
import { useBlockchainPoker } from '@/hooks/useBlockchainPoker';
import { Room, Player } from '@/types/game';
import { ProfessionalPokerTable } from './ProfessionalPokerTable';
import { Users, ArrowLeft, Play, AlertCircle } from 'lucide-react';
import { formatSuiWithUnit } from '@/lib/format';
import toast from 'react-hot-toast';

interface GameRoomProps {
  room: Room;
  onLeave: () => void;
}

export const GameRoom: React.FC<GameRoomProps> = ({ room, onLeave }) => {
  const gameService = useGameService();
  const { currentAccount } = useWalletConnection();
  const { distributeWinnings } = useBlockchainPoker();
  const [error, setError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [isJoining, setIsJoining] = useState(false);

  // Get current room state from gameService or fallback to prop
  const currentRoom = gameService.currentRoom && gameService.currentRoom.code === room.code 
    ? gameService.currentRoom 
    : room;

  const isInThisRoom = gameService.isInRoom && gameService.currentRoom?.code === room.code;

  // Identify our player by the server-assigned id first (authoritative), then
  // fall back to a normalized wallet-address match. Relying on the wallet alone
  // is fragile and was causing every client to fail to recognise its own turn.
  const currentPlayer =
    currentRoom.gameState?.players.find((p: Player) => p.id === gameService.myPlayerId) ||
    currentRoom.gameState?.players.find(
      (p: Player) => p.walletAddress?.toLowerCase() === currentAccount?.address?.toLowerCase()
    ) ||
    null;

  const isHost = !!currentAccount?.address && currentRoom.createdBy === currentAccount.address;

  // Connection check
  useEffect(() => {
    console.log('🎮 GameRoom mounted:', { 
      roomCode: room.code, 
      gameServiceConnected: gameService.isConnected,
      isInRoom: gameService.isInRoom,
      currentRoomCode: gameService.currentRoom?.code
    });
    
    if (!gameService.isConnected) {
      setError('Failed to connect to game server. Please refresh the page.');
      toast.error('Failed to connect to game server');
    }
  }, [room.code, gameService.isConnected]);

  // Reset isStarting when game becomes active
  useEffect(() => {
    if (currentRoom.gameState?.isGameActive && isStarting) {
      console.log('🎮 Game started! Resetting isStarting state');
      setIsStarting(false);
    }
  }, [currentRoom.gameState?.isGameActive, isStarting]);

  // Auto-join room if not already joined
  useEffect(() => {
    const autoJoin = async () => {
      if (!currentAccount?.address) {
        setError('Please connect your wallet first');
        return;
      }

      if (!gameService.isConnected) {
        setError('Not connected to game server');
        return;
      }

      // If we're not in this specific room, try to join it
      if (!isInThisRoom && !isJoining) {
        console.log('🚪 Auto-joining room:', room.code);
        setError(null);
        setIsJoining(true);
        
        try {
          await gameService.joinRoom(room.code, {
            walletAddress: currentAccount.address,
            displayName: currentAccount.address.slice(0, 8) + '...',
          });
          toast.success('Joined room successfully!');
        } catch (error) {
          console.error('Failed to join room:', error);
          setError('Failed to join room. Please try again.');
          toast.error('Failed to join room');
        } finally {
          setIsJoining(false);
        }
      }
    };

    autoJoin();
  }, [room.code, currentAccount?.address, gameService.isConnected, isInThisRoom, isJoining]);

  // When a hand finishes on a blockchain-backed room, the backend asks the
  // room creator to sign the on-chain payout. Only the creator can (the Move
  // contract requires the sender to be the creator).
  useEffect(() => {
    const socket = gameService.socket;
    if (!socket) return;

    const onDistribute = async (data: {
      roomObjectId: string;
      winners: Array<{ address: string; amount: number }>;
    }) => {
      if (room.createdBy !== currentAccount?.address) return; // not our job to sign
      if (!data?.roomObjectId || !data.winners?.length) return;

