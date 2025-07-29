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

        {/* Badges + status */}
        <div className="flex flex-wrap justify-center gap-1 mt-2 min-h-[18px]">
          {player.isDealer && <span className="px-1.5 rounded bg-yellow-500 text-black text-[10px] font-bold">D</span>}
          {player.isSmallBlind && <span className="px-1.5 rounded bg-blue-500 text-white text-[10px] font-bold">SB</span>}
          {player.isBigBlind && <span className="px-1.5 rounded bg-red-500 text-white text-[10px] font-bold">BB</span>}
          {player.isFolded && <span className="px-1.5 rounded bg-red-600/30 text-red-300 text-[10px]">Folded</span>}
          {player.isAllIn && <span className="px-1.5 rounded bg-purple-600/30 text-purple-300 text-[10px]">All-In</span>}
          {player.connectionStatus === 'disconnected' && (
            <span className="px-1.5 rounded bg-gray-600/40 text-gray-300 text-[10px]">Offline</span>
          )}
        </div>
      </div>

      {/* Current bet chip */}
      {player.currentBet > 0 && (
        <div className="mx-auto mt-1 w-fit px-2 py-0.5 rounded-full bg-amber-500/90 text-black text-[11px] font-bold shadow">
          {sui(player.currentBet)}
        </div>
      )}
    </div>
  );
};

export const ProfessionalPokerTable: React.FC<ProfessionalPokerTableProps> = ({
  roomId,
  gameState,
  currentPlayer,
  isHost = false,
}) => {
  const { socket, winnerIds, myPlayerId, startNewRound } = useGameService();
  const { evaluatePokerHand, getHandRankingExplanation } = usePokerGameService();
  const [showHandRankings, setShowHandRankings] = useState(false);
  const [betAmount, setBetAmount] = useState(0);

  const players = gameState.players;
  const activePlayer = players[gameState.activePlayerIndex];
  const isShowdown = gameState.phase === 'showdown' || gameState.phase === 'finished';
  // Players who still have chips to post blinds for another hand.
  const fundedCount = players.filter((p) => p.chips > 0).length;
  const canContinue = fundedCount >= 2;

  // Resolve "me" by the authoritative server-assigned id first, then the
  // currentPlayer prop. This is what makes turn detection reliable.
  const me =
    players.find((p) => p.id === myPlayerId) ||
    (currentPlayer ? players.find((p) => p.id === currentPlayer.id) ?? currentPlayer : null);
  const isMyTurn = !!me && activePlayer?.id === me.id && gameState.isGameActive && !me.isFolded && !me.isAllIn;

  // What this player must add to call. Capped at their stack (a short call is
  // simply an all-in for less, which the engine handles).
  const callAmount = me ? Math.min(me.chips, Math.max(0, gameState.currentBet - me.currentBet)) : 0;
  const minRaise = gameState.currentBet === 0 ? gameState.bigBlindAmount : gameState.currentBet + gameState.bigBlindAmount;
  // The maximum total bet this player can commit (their whole stack, all-in).
  const maxTotalBet = me ? me.currentBet + me.chips : 0;
  // A standard bet/raise is only possible if the stack can cover a full min
  // raise; otherwise the player must use All-In instead.
  const canBetOrRaise = !!me && isMyTurn && maxTotalBet >= minRaise && me.chips > 0;
  // Clamp the slider value into the valid [minRaise, maxTotalBet] range.
  const betValue = Math.min(Math.max(betAmount, minRaise), maxTotalBet);

  // Keep the bet slider within a valid range whenever the turn/state changes.
  useEffect(() => {
    if (isMyTurn && me) {
      setBetAmount(Math.min(maxTotalBet, minRaise));
    }
  }, [isMyTurn, gameState.currentBet, gameState.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const myHand = useMemo(() => {
    if (me && me.cards.length > 0 && gameState.communityCards.length > 0) {
      return evaluatePokerHand(me.cards, gameState.communityCards);
    }
    return null;
  }, [me, gameState.communityCards, evaluatePokerHand]);

  const sendAction = (action: PlayerAction, amount?: number) => {
    if (!me || !socket) return;
    socket.emit('player_action', {
      roomId,
      roomCode: roomId,
      playerId: me.id,
      action,
      amount: action === 'raise' || action === 'bet' ? amount : undefined,
    });
  };

  // Winner(s) of the finished hand. Prefer the authoritative list from the
  // server's game_finished event; fall back to the last player standing.
  const winners = useMemo(() => {
    if (!isShowdown) return [];
    if (winnerIds.length > 0) return players.filter((p) => winnerIds.includes(p.id));
    return players.filter((p) => !p.isFolded && p.isActive);
  }, [isShowdown, winnerIds, players]);

  // Lay seats around an ellipse, rotating so the current player sits at the bottom.
  const myIndex = me ? players.findIndex((p) => p.id === me.id) : 0;
  const seatStyle = (index: number): React.CSSProperties => {
    const n = players.length || 1;
    const slot = (index - (myIndex < 0 ? 0 : myIndex) + n) % n;
    const angle = (Math.PI / 2) + (slot * 2 * Math.PI) / n; // 90° = bottom-center
    return {
      left: `${50 + Math.cos(angle) * 42}%`,
      top: `${50 + Math.sin(angle) * 40}%`,
    };
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 relative overflow-hidden">
      {/* Top HUD */}
      <div className="absolute top-4 left-4 right-4 z-20 flex justify-between items-start gap-3">
        <div className="bg-black/50 backdrop-blur-md rounded-xl px-4 py-3 border border-white/10 flex items-center gap-3">
          <Spade className="w-6 h-6 text-emerald-400" />
          <div>
            <div className="text-white font-semibold leading-tight">Texas Hold&apos;em</div>
            <div className="text-gray-300 text-xs">
              Phase: <span className="text-emerald-400 capitalize">{gameState.phase}</span>
            </div>
          </div>
        </div>
        <button
          onClick={() => setShowHandRankings(true)}
          className="bg-black/50 backdrop-blur-md rounded-xl p-3 border border-white/10 text-white hover:bg-black/70 transition-all"
          title="Hand rankings"
        >
          <Star className="w-5 h-5" />
        </button>
      </div>

      {/* Felt + seats */}
      <div className="h-screen flex items-center justify-center p-6">
        <div className="relative w-full max-w-5xl aspect-[16/10]">
          {/* Table */}
          <div className="absolute inset-0 rounded-[48%] bg-gradient-to-br from-emerald-700 to-emerald-900 border-[10px] border-amber-800/80 shadow-[0_30px_80px_rgba(0,0,0,0.6)]">
            <div className="absolute inset-5 rounded-[48%] border-2 border-emerald-400/20" />
          </div>

          {/* Center: pot + community cards */}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-4 w-[70%]">
            <div className="bg-black/40 backdrop-blur-md rounded-2xl px-5 py-2 border border-yellow-400/30 text-center">
              <div className="text-yellow-400 text-[11px] font-semibold tracking-widest">POT</div>
              <div className="text-white text-2xl font-bold">{sui(gameState.pot)} SUI</div>
              <div className="text-gray-300 text-[11px]">To call: {sui(gameState.currentBet)}</div>
            </div>
            <div className="flex gap-2">
              {gameState.communityCards.map((card, i) => (
                <PlayingCard key={i} card={card} />
              ))}
              {Array.from({ length: 5 - gameState.communityCards.length }).map((_, i) => (
                <div
                  key={`ph-${i}`}
                  className="w-12 h-16 rounded-lg border-2 border-dashed border-emerald-300/20"
                />
              ))}
            </div>
          </div>

          {/* Seats */}
          {players.map((player, index) => (
            <Seat
              key={player.id}
              player={player}
              isCurrentPlayer={me?.id === player.id}
              isActive={index === gameState.activePlayerIndex && gameState.isGameActive}
              revealCards={isShowdown && !player.isFolded}
              style={seatStyle(index)}
            />
          ))}
        </div>
      </div>

      {/* Winner banner */}
      {isShowdown && winners.length > 0 && (
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 z-30">
          <div className="bg-black/80 backdrop-blur-md rounded-2xl px-6 py-4 border border-yellow-400/40 flex items-center gap-3 shadow-2xl">
            <Trophy className="w-7 h-7 text-yellow-400" />
            <span className="text-yellow-300 font-bold text-lg">
              {winners.map((w) => w.displayName).join(' & ')} win{winners.length === 1 ? 's' : ''} the pot!
            </span>
          </div>
        </div>
      )}

      {/* Bottom action bar for the current player */}
      <div className="absolute bottom-0 left-0 right-0 z-20">
        <div className="bg-black/60 backdrop-blur-md border-t border-white/10 px-4 py-4">
          <div className="max-w-5xl mx-auto flex flex-col md:flex-row items-center gap-4">
            {/* Your hand */}
            <div className="flex items-center gap-3">
              <div className="flex gap-1">
                {me && me.cards.length > 0 ? (
                  me.cards.map((card, i) => <PlayingCard key={i} card={card} size="lg" />)
                ) : (
                  <>
                    <PlayingCard faceDown size="lg" />
                    <PlayingCard faceDown size="lg" />
                  </>
                )}
              </div>
              <div className="text-sm">
                <div className="text-white font-semibold">{me?.displayName ?? 'You'}</div>
                <div className="text-emerald-400 font-mono text-xs">{me ? `${sui(me.chips)} SUI` : '—'}</div>
                {myHand && <div className="text-blue-300 text-xs mt-0.5">{myHand.name}</div>}
              </div>
            </div>

            {/* Actions */}
            <div className="flex-1 w-full">
              {isMyTurn ? (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <div className="flex gap-2">
                    <button
                      onClick={() => sendAction('fold')}
                      className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white font-semibold transition-all"
                    >
                      Fold
                    </button>
                    {callAmount === 0 ? (
                      <button
                        onClick={() => sendAction('check')}
                        className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-sky-600 to-sky-700 hover:from-sky-500 hover:to-sky-600 text-white font-semibold transition-all"
                      >
                        Check
                      </button>
                    ) : (
                      <button
                        onClick={() => sendAction('call')}
                        className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 text-white font-semibold transition-all"
                      >
                        {me && gameState.currentBet - me.currentBet >= me.chips
                          ? `Call All-In ${sui(callAmount)}`
                          : `Call ${sui(callAmount)}`}
                      </button>
                    )}
                  </div>

                  {/* Bet / raise control */}
                  {canBetOrRaise && (
                    <div className="flex items-center gap-3 flex-1">
                      <input
                        type="range"
                        min={minRaise}
                        max={maxTotalBet}
                        step={gameState.bigBlindAmount}
                        value={betValue}
                        onChange={(e) => setBetAmount(Number(e.target.value))}
                        className="flex-1 accent-amber-500"
                      />
                      <span className="text-amber-300 font-mono text-sm w-20 text-right">{sui(betValue)}</span>
                      <button
                        onClick={() => sendAction(gameState.currentBet === 0 ? 'bet' : 'raise', betValue)}
                        className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white font-semibold transition-all whitespace-nowrap"
                      >
                        {gameState.currentBet === 0 ? 'Bet' : 'Raise'}
                      </button>
                    </div>
                  )}

                  <button
                    onClick={() => sendAction('all-in')}
                    className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-purple-600 to-fuchsia-600 hover:from-purple-500 hover:to-fuchsia-500 text-white font-semibold transition-all whitespace-nowrap"
                  >
                    All-In
                  </button>
                </div>
              ) : isShowdown ? (
                <div className="flex flex-wrap items-center gap-3 justify-center md:justify-start">
                  {!canContinue ? (
                    <span className="text-amber-300 text-sm font-semibold">
                      🏆 Game over — only one player has chips left. Leave the table to start a new game.
                    </span>
                  ) : (
                    <>
                      <span className="text-gray-300 text-sm">Hand complete.</span>
                      {isHost ? (
                        <button
                          onClick={() => startNewRound(roomId)}
                          className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 text-white font-semibold transition-all"
                        >
                          Deal Next Hand
                        </button>
                      ) : (
                        <span className="text-gray-400 text-sm">Waiting for the host to deal the next hand…</span>
                      )}
                    </>
                  )}
                </div>
              ) : (
                <div className="text-center md:text-left text-gray-300 text-sm">
                  {!gameState.isGameActive
                    ? 'Waiting for the game to start…'
                    : `Waiting for ${activePlayer?.displayName ?? 'other players'} to act…`}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Hand rankings modal */}
      {showHandRankings && (
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm z-40 flex items-center justify-center p-4">
          <div className="bg-gray-900 rounded-2xl p-6 border border-emerald-500/30 max-w-md w-full">
            <h3 className="text-xl font-bold text-white mb-4">Poker Hand Rankings</h3>
            <div className="space-y-1.5">
              {getHandRankingExplanation().map((ranking, i) => (
                <div key={i} className="text-gray-300 text-sm">
                  {ranking}
                </div>
              ))}
            </div>
            <button
              onClick={() => setShowHandRankings(false)}
              className="mt-5 w-full bg-emerald-600 hover:bg-emerald-700 text-white py-2 rounded-lg transition-all"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
