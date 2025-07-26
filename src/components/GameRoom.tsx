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

      try {
        toast.loading('Distributing winnings on-chain…', { id: 'payout' });
        await distributeWinnings(data.roomObjectId, data.winners);
        toast.success('Winnings distributed on-chain!', { id: 'payout' });
      } catch (e: any) {
        toast.error(`On-chain payout failed: ${e?.message || 'unknown error'}`, { id: 'payout' });
      }
    };

    const onBlockchainError = (data: { message?: string }) => {
      toast.error(data?.message || 'Blockchain error during payout');
    };

    socket.on('distribute_winnings', onDistribute);
    socket.on('blockchain_error', onBlockchainError);
    return () => {
      socket.off('distribute_winnings', onDistribute);
      socket.off('blockchain_error', onBlockchainError);
    };
  }, [gameService.socket, room.createdBy, currentAccount?.address, distributeWinnings]);

  const handleStartGame = async () => {
    if (!isInThisRoom || currentRoom.gameState?.isGameActive) return;

    try {
      setError(null);
      setIsStarting(true);
      gameService.startGame(room.code);
      toast.success('Starting game...');
    } catch (error) {
      console.error('Failed to start game:', error);
      setError('Failed to start game');
      toast.error('Failed to start game');
      setIsStarting(false);
    }
  };

  const handleLeaveRoom = () => {
    if (isInThisRoom) {
      gameService.leaveRoom(room.code);
    }
    onLeave();
  };

  const canStartGame = () => {
    return isInThisRoom && 
           !currentRoom.gameState?.isGameActive && 
           (currentRoom.gameState?.players.filter((p: Player) => p.isActive).length || 0) >= 2 &&
           currentRoom.createdBy === currentAccount?.address;
  };

  // Show connection error state
  if (error && !gameService.isConnected) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-green-900 via-green-800 to-emerald-900 flex items-center justify-center">
        <div className="bg-black/80 backdrop-blur-md rounded-xl p-8 border border-red-500/30 max-w-md w-full mx-4">
          <div className="text-center">
            <AlertCircle className="w-16 h-16 text-red-400 mx-auto mb-4" />
            <h2 className="text-xl font-bold text-white mb-4">Connection Error</h2>
            <p className="text-red-100 mb-6">{error}</p>
            <div className="space-y-3">
              <button
                onClick={() => window.location.reload()}
                className="w-full px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
              >
                Refresh Page
              </button>
              <button
                onClick={onLeave}
                className="w-full px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded-lg transition-colors"
              >
                Back to Lobby
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Show joining state
  if (isJoining) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-green-900 via-green-800 to-emerald-900 flex items-center justify-center">
        <div className="bg-black/80 backdrop-blur-md rounded-xl p-8 border border-green-500/30 max-w-md w-full mx-4">
          <div className="text-center">
            <div className="animate-spin w-16 h-16 border-4 border-green-500 border-t-transparent rounded-full mx-auto mb-4"></div>
            <h2 className="text-xl font-bold text-white mb-4">Joining Room</h2>
            <p className="text-green-100">Connecting to room {room.code}...</p>
          </div>
        </div>
      </div>
    );
  }

  // If game is active, show the poker table
  if (currentRoom.gameState?.isGameActive) {
    return (
      <div className="relative h-screen">
        <ProfessionalPokerTable
          roomId={currentRoom.id || currentRoom.code} // Use room.id if available, fallback to code
          gameState={currentRoom.gameState as any}
          currentPlayer={currentPlayer as any}
          isHost={isHost}
        />
        
        <button
          onClick={handleLeaveRoom}
          className="absolute top-4 right-4 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 shadow-lg z-30 flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Leave Game
        </button>
      </div>
    );
  }

  // Show room lobby
  return (
    <div className="min-h-screen bg-gradient-to-br from-green-900 via-green-800 to-emerald-900">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center space-x-4">
            <button
              onClick={handleLeaveRoom}
              className="px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded-lg transition-colors flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Lobby
            </button>
            <div>
              <h1 className="text-3xl font-bold text-white">{currentRoom.name}</h1>
              <p className="text-green-100">Room Code: <span className="font-mono bg-green-500/20 px-2 py-1 rounded">{currentRoom.code}</span></p>
            </div>
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div className="bg-red-500/20 border border-red-500/30 rounded-lg p-4 mb-6">
            <p className="text-red-100">{error}</p>
          </div>
        )}

        {/* Room Info */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          {/* Players */}
          <div className="lg:col-span-2 bg-black/40 backdrop-blur-md rounded-xl p-6 border border-green-500/30">
            <h2 className="text-xl font-semibold text-white mb-4 flex items-center gap-2">
              <Users className="w-5 h-5" />
              Players ({currentRoom.gameState?.players.length || 0}/{currentRoom.settings?.maxPlayers || 6})
            </h2>
            
            {currentRoom.gameState?.players.length === 0 ? (
              <p className="text-gray-400 text-center py-8">No players in room yet</p>
            ) : (
              <div className="space-y-3">
                {currentRoom.gameState?.players.map((player: Player, index: number) => (
                  <div
                    key={player.id}
                    className={`flex items-center justify-between p-3 rounded-lg ${
                      player.walletAddress === currentAccount?.address 
                        ? 'bg-green-500/20 border border-green-500/30' 
                        : 'bg-gray-500/20'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-gradient-to-r from-blue-500 to-purple-500 rounded-full flex items-center justify-center text-white font-semibold">
                        {player.displayName.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className="text-white font-medium">{player.displayName}</p>
                        <p className="text-gray-400 text-sm">{player.walletAddress.slice(0, 8)}...{player.walletAddress.slice(-6)}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-green-400 font-semibold">{formatSuiWithUnit(player.chips)}</p>
                      <p className="text-gray-400 text-sm">{player.isActive ? 'Active' : 'Inactive'}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Game Controls */}
          <div className="bg-black/40 backdrop-blur-md rounded-xl p-6 border border-blue-500/30">
            <h2 className="text-xl font-semibold text-white mb-4">Game Controls</h2>
            
            <div className="space-y-4">
              {canStartGame() && (
                <button
                  onClick={handleStartGame}
                  disabled={isStarting}
                  className="w-full px-4 py-3 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 text-white rounded-lg transition-colors flex items-center justify-center gap-2"
                >
                  <Play className="w-4 h-4" />
                  {isStarting ? 'Starting...' : 'Start Game'}
                </button>
              )}
              
              {!isInThisRoom && (
                <div className="bg-yellow-500/20 border border-yellow-500/30 rounded-lg p-3">
                  <p className="text-yellow-100 text-sm">Joining room...</p>
                </div>
              )}
              
              {isInThisRoom && !canStartGame() && (
                <div className="bg-blue-500/20 border border-blue-500/30 rounded-lg p-3">
                  <p className="text-blue-100 text-sm">
                    {currentRoom.createdBy !== currentAccount?.address 
                      ? 'Waiting for room creator to start the game'
                      : (currentRoom.gameState?.players.length || 0) < 2 
                        ? 'Need at least 2 players to start'
                        : 'Ready to start!'}
                  </p>
                </div>
              )}
            </div>

            {/* Room Settings */}
            <div className="mt-6 pt-4 border-t border-gray-600">
              <h3 className="text-sm font-semibold text-gray-300 mb-2">Room Settings</h3>
              <div className="space-y-1 text-sm">
                <p className="text-gray-400">Min Buy-in: <span className="text-white">{formatSuiWithUnit(currentRoom.settings?.minBuyIn)}</span></p>
                <p className="text-gray-400">Max Buy-in: <span className="text-white">{formatSuiWithUnit(currentRoom.settings?.maxBuyIn)}</span></p>
                <p className="text-gray-400">Small Blind: <span className="text-white">{formatSuiWithUnit(currentRoom.settings?.smallBlind)}</span></p>
                <p className="text-gray-400">Big Blind: <span className="text-white">{formatSuiWithUnit(currentRoom.settings?.bigBlind)}</span></p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
