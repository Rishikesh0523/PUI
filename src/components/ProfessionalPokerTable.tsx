'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useGameService } from '@/hooks/useGameService';
import { usePokerGameService } from '@/hooks/usePokerGameService';
import { Player, GameState, PlayerAction, Card } from '@/types/game';
import { Spade, Trophy, Star, Coins } from 'lucide-react';
import { formatSui } from '@/lib/format';

interface ProfessionalPokerTableProps {
  roomId: string;
  gameState: GameState;
  currentPlayer: Player | null;
  isHost?: boolean;
}

const SUIT_SYMBOLS: Record<string, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

const SUIT_COLORS: Record<string, string> = {
  spades: 'text-gray-900',
  hearts: 'text-red-600',
  diamonds: 'text-red-600',
  clubs: 'text-gray-900',
};

const sui = (mist: number) => formatSui(mist);

/** A single playing card, with an optional face-down state. */
const PlayingCard: React.FC<{ card?: Card; faceDown?: boolean; size?: 'sm' | 'md' | 'lg' }> = ({
  card,
  faceDown = false,
  size = 'md',
}) => {
  const dims =
    size === 'lg' ? 'w-16 h-24 text-xl' : size === 'sm' ? 'w-10 h-14 text-xs' : 'w-12 h-16 text-sm';

  if (faceDown || !card) {
    return (
      <div
        className={`${dims} rounded-lg border border-indigo-300/40 bg-gradient-to-br from-indigo-700 to-indigo-900 shadow-md flex items-center justify-center`}
      >
        <div className="w-1/2 h-1/2 rounded-full border-2 border-indigo-300/40" />
      </div>
    );
  }

  const color = SUIT_COLORS[card.suit] ?? 'text-gray-900';
  return (
    <div
      className={`${dims} rounded-lg border border-gray-300 bg-gradient-to-br from-white to-gray-100 shadow-md flex flex-col items-center justify-center font-bold leading-none`}
    >
      <span className={color}>{card.rank}</span>
      <span className={`${color} text-lg`}>{SUIT_SYMBOLS[card.suit]}</span>
    </div>
  );
};

/** A seat positioned around the felt. */
const Seat: React.FC<{
  player: Player;
  isCurrentPlayer: boolean;
  isActive: boolean;
  revealCards: boolean;
  style: React.CSSProperties;
}> = ({ player, isCurrentPlayer, isActive, revealCards, style }) => {
  return (
    <div style={style} className="absolute -translate-x-1/2 -translate-y-1/2 w-36">
      <div
        className={`rounded-2xl p-3 border-2 shadow-xl backdrop-blur-sm transition-all duration-300
          ${isActive ? 'border-yellow-400 ring-2 ring-yellow-300/60 bg-gray-900/90' : 'border-white/10 bg-gray-900/80'}
          ${player.isFolded ? 'opacity-50 grayscale' : ''}`}
      >
        <div className="flex items-center gap-2">
          <div
            className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-white shrink-0
              ${isCurrentPlayer ? 'bg-gradient-to-br from-green-400 to-emerald-600' : 'bg-gradient-to-br from-blue-500 to-purple-600'}`}
          >
            {player.displayName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="text-white text-xs font-semibold truncate">{player.displayName}</div>
            <div className="text-green-400 text-xs font-mono flex items-center gap-1">
              <Coins className="w-3 h-3" /> {sui(player.chips)}
            </div>
          </div>
        </div>

        {/* Hole cards */}
        <div className="flex justify-center gap-1 mt-2">
          {player.cards.length > 0 ? (
            player.cards.map((card, i) => (
              <PlayingCard
                key={i}
                card={card}
                size="sm"
                faceDown={!isCurrentPlayer && !revealCards}
              />
            ))
          ) : (
            <div className="h-14 flex items-center text-gray-600 text-[10px]">—</div>
          )}
        </div>

