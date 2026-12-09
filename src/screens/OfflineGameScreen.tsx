import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Settings } from 'lucide-react';
import { soundManager } from '../audio/soundManager';
import {
  DealFlightItem,
  TableCardAnimatorProvider,
  useOptionalTableCardAnimator,
} from '../components/CardAnimations';
import { DeckPileView, seatAccentColor } from '../components/PlayingCard';
import { PlayerTableZone } from '../components/PlayerTableZone';
import { PriorityRecyclePanel } from '../components/PriorityRecyclePanel';
import { ShowdownResultCard } from '../components/ShowdownResultCard';
import { computeRanks, EloParticipant } from '../game/elo';
import {
  buildDeck,
  CPU_NAMES,
  cpuDecideDiscard,
  cpuDecideRecycle,
  evaluateHand,
  getTargetIndex,
  sortHandByBestReq,
} from '../game/engine';
import { Card, EMPTY_EVAL, GamePhase, GamePlayer, HandEval } from '../game/types';

interface OfflineGameScreenProps {
  playerCount: number;
  initialHp: number;
  onOpenSettings: () => void;
  onReturnToTitle: () => void;
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const OfflineGameScreen: React.FC<OfflineGameScreenProps> = (props) => (
  <TableCardAnimatorProvider>
    <OfflineGameTable {...props} />
  </TableCardAnimatorProvider>
);

const OfflineGameTable: React.FC<OfflineGameScreenProps> = ({
  playerCount,
  initialHp,
  onOpenSettings,
  onReturnToTitle,
}) => {
  const animator = useOptionalTableCardAnimator();
  const [players, setPlayers] = useState<GamePlayer[]>([]);
  const [deckCount, setDeckCount] = useState(54);
  const [phase, setPhase] = useState<GamePhase>(GamePhase.DISCARD);
  const [isAnimating, setIsAnimating] = useState(false);
  const [selectedHandIndices, setSelectedHandIndices] = useState<Set<number>>(new Set());
  const [selectedDiscardIndices, setSelectedDiscardIndices] = useState<Set<number>>(new Set());
  const [winnerType, setWinnerType] = useState<'player' | 'cpu' | null>(null);
  const [revealCount, setRevealCount] = useState(0);
  const [preSortOppHands, setPreSortOppHands] = useState(false);
  const [damagePulseIds, setDamagePulseIds] = useState<Set<number>>(new Set());
  const [roundNumber, setRoundNumber] = useState(1);

  const deckRef = useRef<Card[]>([]);
  const playersRef = useRef<GamePlayer[]>([]);
  const roundRef = useRef(1);
  const runTokenRef = useRef(0);

  const updatePlayersSync = useCallback((next: GamePlayer[]) => {
    playersRef.current = next;
    setPlayers(next);
  }, []);

  const drawUpToFiveAnimated = useCallback(
    async (token: number) => {
      for (let step = 0; step < 5; step++) {
        if (runTokenRef.current !== token) return;
        let drewAny = false;
        const stepFlights: DealFlightItem[] = [];
        const updated = playersRef.current.map((p, seatOrder) => {
          if (p.hp > 0 && p.hand.length < 5 && deckRef.current.length > 0) {
            drewAny = true;
            const card = deckRef.current.pop()!;
            stepFlights.push({
              flightId: card.id,
              card,
              isFaceDown: !p.isPlayer,
              delayMs: seatOrder * 45,
              durationMs: 300,
            });
            return { ...p, hand: [...p.hand, card] };
          }
          return p;
        });
        if (!drewAny) return;
        updatePlayersSync(updated);
        animator?.trackDealCards(stepFlights);
        setDeckCount(deckRef.current.length);
        await delay(390);
      }
    },
    [animator, updatePlayersSync]
  );

  const startRound = useCallback(
    async (token: number) => {
      animator?.resetAnimator();
      deckRef.current = buildDeck();
      const reset = playersRef.current.map((p) => ({
        ...p,
        hand: [],
        discard: [],
        eval: EMPTY_EVAL,
        damageTaken: 0,
      }));
      updatePlayersSync(reset);
      setDeckCount(deckRef.current.length);
      setPhase(GamePhase.DRAWING);
      setIsAnimating(true);
      setSelectedHandIndices(new Set());
      setSelectedDiscardIndices(new Set());
      setRevealCount(0);
      setPreSortOppHands(false);
      setDamagePulseIds(new Set());

      await drawUpToFiveAnimated(token);
      if (runTokenRef.current !== token) return;
      setPhase(GamePhase.DISCARD);
      setIsAnimating(false);
    },
    [animator, drawUpToFiveAnimated, updatePlayersSync]
  );

  useEffect(() => {
    const token = ++runTokenRef.current;
    const count = Math.min(4, Math.max(2, playerCount));
    const hp = Math.min(100, Math.max(1, initialHp));
    const init: GamePlayer[] = [
      { id: 0, isPlayer: true, name: '己', hp, maxHp: hp, hand: [], discard: [], eval: EMPTY_EVAL, damageTaken: 0, eliminatedRound: 0 },
    ];
    if (count === 4) {
      init.push(
        { id: 1, isPlayer: false, name: CPU_NAMES[0], hp, maxHp: hp, hand: [], discard: [], eval: EMPTY_EVAL, damageTaken: 0, eliminatedRound: 0 },
        { id: 2, isPlayer: false, name: '黒鬼', hp, maxHp: hp, hand: [], discard: [], eval: EMPTY_EVAL, damageTaken: 0, eliminatedRound: 0 },
        { id: 3, isPlayer: false, name: CPU_NAMES[1], hp, maxHp: hp, hand: [], discard: [], eval: EMPTY_EVAL, damageTaken: 0, eliminatedRound: 0 }
      );
    } else {
      for (let i = 1; i < count; i++) {
        init.push({
          id: i,
          isPlayer: false,
          name: CPU_NAMES[i - 1],
          hp,
          maxHp: hp,
          hand: [],
          discard: [],
          eval: EMPTY_EVAL,
          damageTaken: 0,
          eliminatedRound: 0,
        });
      }
    }
    updatePlayersSync(init);
    roundRef.current = 1;
    setRoundNumber(1);
    setWinnerType(null);
    void startRound(token);

    return () => {
      runTokenRef.current += 1;
    };
  }, [playerCount, initialHp, startRound, updatePlayersSync]);

  const targetId = useMemo(
    () =>
      getTargetIndex(
        0,
        (idx) => (players[idx]?.hp ?? 0) > 0,
        players.length
      ),
    [players]
  );

  const playerEvalPreview: HandEval = useMemo(() => {
    const me = players[0];
    if (!me) return EMPTY_EVAL;
    const previewHand = [...me.hand];
    if (phase === GamePhase.RECYCLE) {
      const targetDiscard = players[targetId]?.discard ?? [];
      Array.from(selectedDiscardIndices)
        .sort((a, b) => a - b)
        .forEach((idx) => {
          const c = targetDiscard[idx];
          if (c) previewHand.push(c);
        });
    }
    return evaluateHand(previewHand);
  }, [players, phase, targetId, selectedDiscardIndices]);

  const toggleHandSelection = (index: number) => {
    if (isAnimating || phase !== GamePhase.DISCARD) return;
    const me = players[0];
    if (!me || index < 0 || index >= me.hand.length) return;
    soundManager.playCardSelect();
    setSelectedHandIndices((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const toggleDiscardSelection = (index: number) => {
    if (isAnimating || phase !== GamePhase.RECYCLE) return;
    const me = players[0];
    const targetDiscard = players[targetId]?.discard ?? [];
    if (!me || index < 0 || index >= targetDiscard.length) return;
    soundManager.playCardSelect();
    const maxPick = Math.max(0, 5 - me.hand.length);
    setSelectedDiscardIndices((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else if (next.size < maxPick) {
        next.add(index);
      }
      return next;
    });
  };

  const executeDiscardAndReveal = async () => {
    const token = runTokenRef.current;
    const updated = playersRef.current.map((p) => {
      if (p.hp <= 0) return p;
      const discardSet = p.isPlayer
        ? selectedHandIndices
        : new Set(cpuDecideDiscard(p.hand));
      const kept = p.hand.filter((_, idx) => !discardSet.has(idx));
      const discarded = p.hand.filter((_, idx) => discardSet.has(idx));
      return { ...p, hand: kept, discard: [...p.discard, ...discarded] };
    });

    updatePlayersSync(updated);
    setPhase(GamePhase.REVEAL);
    setIsAnimating(true);
    setSelectedHandIndices(new Set());
    setRevealCount(0);

    const maxDiscard = Math.max(0, ...updated.map((p) => p.discard.length));
    if (maxDiscard > 0) {
      for (let i = 1; i <= maxDiscard; i++) {
        await delay(180);
        if (runTokenRef.current !== token) return;
        soundManager.playCardReveal();
        setRevealCount(i);
        await delay(140);
      }
      await delay(220);
    } else {
      await delay(200);
    }
    if (runTokenRef.current !== token) return;
    setPhase(GamePhase.RECYCLE);
    setIsAnimating(false);
  };

  const executeRecycleDrawSortShowdown = async () => {
    const token = runTokenRef.current;
    const mutableDiscards = playersRef.current.map((p) => [...p.discard]);
    const current = [...playersRef.current];

    const recycledIds: string[] = [];
    for (let i = 0; i < current.length; i++) {
      const p = current[i];
      if (p.hp <= 0) continue;
      const tIdx = getTargetIndex(
        p.id,
        (idx) => (current[idx]?.hp ?? 0) > 0,
        current.length
      );
      const targetDiscard = mutableDiscards[tIdx];
      const pickIndices = p.isPlayer
        ? Array.from(selectedDiscardIndices)
        : cpuDecideRecycle(p.name, p.hand, targetDiscard);
      const newHand = [...p.hand];
      [...pickIndices]
        .sort((a, b) => b - a)
        .forEach((idx) => {
          if (idx >= 0 && idx < targetDiscard.length && newHand.length < 5) {
            const picked = targetDiscard.splice(idx, 1)[0];
            recycledIds.push(picked.id);
            newHand.push(picked);
          }
        });
      current[i] = { ...p, hand: newHand };
    }

    const afterRecycle = current.map((p, idx) => ({
      ...p,
      discard: mutableDiscards[idx],
    }));

    animator?.markSeenWithoutFlight(recycledIds);
    updatePlayersSync(afterRecycle);
    setPhase(GamePhase.DRAWING);
    setIsAnimating(true);
    setSelectedDiscardIndices(new Set());

    await drawUpToFiveAnimated(token);
    if (runTokenRef.current !== token) return;

    // Reveal opponent hands first with 3D flip before sorting glide
    setPreSortOppHands(true);
    await delay(380);
    if (runTokenRef.current !== token) return;

    const evaluated = playersRef.current.map((p) => {
      if (p.hp > 0) {
        const evalRes = evaluateHand(p.hand);
        const sorted = sortHandByBestReq(p.hand, evalRes);
        return { ...p, hand: sorted, eval: evalRes };
      }
      return {
        ...p,
        eval: { score: -1, name: '脱落', displayScore: '0', fiveMoji: false, bestReqIds: [] },
      };
    });
    updatePlayersSync(evaluated);
    setPreSortOppHands(false);
    setPhase(GamePhase.SORTING);

    await delay(1200);
    if (runTokenRef.current !== token) return;

    const alivePlayers = evaluated.filter((p) => p.hp > 0);
    const maxScore = Math.max(0, ...alivePlayers.map((p) => p.eval.score));
    const isAllZero = maxScore === 0;
    const damagedSet = new Set<number>();

    const damagedPlayers = evaluated.map((p) => {
      if (p.hp > 0 && p.eval.score < maxScore) {
        const dmg = maxScore - p.eval.score;
        const newHp = p.hp - dmg;
        damagedSet.add(p.id);
        return {
          ...p,
          hp: newHp,
          damageTaken: dmg,
          eliminatedRound:
            newHp <= 0 && p.eliminatedRound === 0 ? roundRef.current : p.eliminatedRound,
        };
      }
      return { ...p, damageTaken: 0 };
    });

    const me = damagedPlayers[0];
    if (isAllZero) {
      soundManager.playDraw();
    } else if (me && me.damageTaken === 0 && me.eval.fiveMoji) {
      soundManager.play5MojiWin();
    } else if (me && me.damageTaken === 0) {
      soundManager.playNoDamage();
    } else if (me && me.damageTaken > 0) {
      soundManager.playDamage();
    }

    updatePlayersSync(damagedPlayers);
    setDamagePulseIds(damagedSet);
    setPhase(GamePhase.SHOWDOWN);
    setIsAnimating(false);
  };

  const advanceAfterShowdown = () => {
    const aliveCount = playersRef.current.filter((p) => p.hp > 0).length;
    const playerHp = playersRef.current[0]?.hp ?? 0;

    if (aliveCount <= 1 || playerHp <= 0) {
      const winner = playerHp > 0 ? 'player' : 'cpu';
      if (winner === 'player') soundManager.playWin();
      else soundManager.playLose();
      setWinnerType(winner);
      setPhase(GamePhase.GAME_OVER);
    } else {
      roundRef.current += 1;
      setRoundNumber(roundRef.current);
      void startRound(runTokenRef.current);
    }
  };

  const handleActionClick = () => {
    if (isAnimating) return;
    soundManager.playClick();
    if (phase === GamePhase.DISCARD) void executeDiscardAndReveal();
    else if (phase === GamePhase.RECYCLE) void executeRecycleDrawSortShowdown();
    else if (phase === GamePhase.SHOWDOWN) advanceAfterShowdown();
  };

  const me = players[0];
  const opponents = players.slice(1);
  const showOppHands =
    preSortOppHands ||
    phase === GamePhase.SHOWDOWN ||
    phase === GamePhase.GAME_OVER ||
    phase === GamePhase.SORTING;
  const targetPlayer = players[targetId];
  const maxPick = me ? Math.max(0, 5 - me.hand.length) : 0;

  const evalLabel = me
    ? phase === GamePhase.SHOWDOWN || phase === GamePhase.GAME_OVER
      ? `${me.eval.name} [${me.eval.displayScore}点]`
      : phase === GamePhase.SORTING
        ? me.eval.name
        : `見込: ${playerEvalPreview.name} [${playerEvalPreview.displayScore}点]`
    : '';

  const aliveCount = players.filter((p) => p.hp > 0).length;
  const actionLabel =
    phase === GamePhase.DISCARD
      ? '破棄確定'
      : phase === GamePhase.REVEAL || phase === GamePhase.DRAWING
        ? '待機...'
        : phase === GamePhase.SORTING
          ? '判定中...'
          : phase === GamePhase.SHOWDOWN
            ? aliveCount <= 1 || (me?.hp ?? 0) <= 0
              ? '結果へ'
              : '次の戦いへ'
            : 'タイトルへ';

  const finalStandings = useMemo(() => {
    if (phase !== GamePhase.GAME_OVER || players.length === 0) return [];
    const alive = players.filter((p) => p.hp > 0);
    const singleWinnerId = alive.length === 1 ? alive[0].id : -1;
    const participants: EloParticipant[] = players.map((p) => ({
      uid: String(p.id),
      rating: 0,
      isWinner: p.id === singleWinnerId,
      eliminatedRound: p.eliminatedRound,
      finalHp: p.hp,
      forfeited: false,
    }));
    const ranks = computeRanks(participants);
    return [...players]
      .sort((a, b) => {
        const ra = ranks[String(a.id)] ?? Number.MAX_SAFE_INTEGER;
        const rb = ranks[String(b.id)] ?? Number.MAX_SAFE_INTEGER;
        return ra !== rb ? ra - rb : a.id - b.id;
      })
      .map((p) => ({
        player: p,
        rank: ranks[String(p.id)] ?? players.length,
      }));
  }, [phase, players]);

  return (
    <div
      className="min-h-screen w-full flex flex-col justify-between px-2.5 py-2 gap-2"
      style={{
        background: 'radial-gradient(circle at center, #141D3D 0%, #050811 100%)',
      }}
    >
      {/* Top Bar */}
      <header className="w-full max-w-[1100px] mx-auto flex items-center justify-between">
        <div className="flex items-center gap-3 pl-1">
          <span className="text-sm sm:text-base font-bold text-[#E5C07B]">
            CPU対戦 ({playerCount}人)
          </span>
          <span className="text-xs text-[#B0B8C8] tabular-nums">第{roundNumber}戦</span>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="設定を開く"
          className="w-11 h-11 flex items-center justify-center text-[#E5C07B] hover:bg-[#101935] rounded-lg cursor-pointer"
        >
          <Settings className="w-5 h-5" />
        </button>
      </header>

      {/* Opponents + Center Board */}
      <main className="flex-1 w-full max-w-[1100px] mx-auto flex flex-col justify-center gap-2 overflow-y-auto">
        {opponents.length === 1 && (
          <div className="w-full max-w-[440px] mx-auto">
            <PlayerTableZone
              name={opponents[0].name}
              hp={opponents[0].hp}
              maxHp={opponents[0].maxHp}
              accentColor={seatAccentColor(opponents[0].id, opponents[0].name, false)}
              hand={opponents[0].hand}
              discard={opponents[0].discard}
              isSelf={false}
              hideHandFaces={!showOppHands}
              hideDiscardFaces={phase === GamePhase.REVEAL}
              revealLimit={phase === GamePhase.REVEAL ? revealCount : Number.MAX_SAFE_INTEGER}
              isHandSelectable={false}
              selectedHandIndices={new Set()}
              isDiscardSelectable={phase === GamePhase.RECYCLE && opponents[0].id === targetId && !isAnimating}
              selectedDiscardIndices={opponents[0].id === targetId ? selectedDiscardIndices : new Set()}
              isRecycleTarget={phase === GamePhase.RECYCLE && opponents[0].id === targetId}
              isSortingPhase={phase === GamePhase.SORTING}
              animateDeal={phase === GamePhase.DRAWING}
              evalText={
                phase === GamePhase.SHOWDOWN || phase === GamePhase.GAME_OVER
                  ? `${opponents[0].eval.name} [${opponents[0].eval.displayScore}点]`
                  : phase === GamePhase.SORTING
                    ? opponents[0].eval.name
                    : ''
              }
              damageTaken={opponents[0].damageTaken}
              triggerDamageShake={phase === GamePhase.SHOWDOWN && damagePulseIds.has(opponents[0].id)}
              cardWidthPx={48}
              discardCardWidthPx={36}
              onDiscardClick={toggleDiscardSelection}
            />
          </div>
        )}

        {opponents.length === 2 && (
          <div className="grid grid-cols-2 gap-2 max-w-[780px] w-full mx-auto">
            {opponents.map((opp) => {
              const isTarget = phase === GamePhase.RECYCLE && opp.id === targetId;
              return (
                <PlayerTableZone
                  key={opp.id}
                  name={opp.name}
                  hp={opp.hp}
                  maxHp={opp.maxHp}
                  accentColor={seatAccentColor(opp.id, opp.name, false)}
                  hand={opp.hand}
                  discard={opp.discard}
                  isSelf={false}
                  hideHandFaces={!showOppHands}
                  hideDiscardFaces={phase === GamePhase.REVEAL}
                  revealLimit={phase === GamePhase.REVEAL ? revealCount : Number.MAX_SAFE_INTEGER}
                  isHandSelectable={false}
                  selectedHandIndices={new Set()}
                  isDiscardSelectable={isTarget && !isAnimating}
                  selectedDiscardIndices={isTarget ? selectedDiscardIndices : new Set()}
                  isRecycleTarget={isTarget}
                  isSortingPhase={phase === GamePhase.SORTING}
                  animateDeal={phase === GamePhase.DRAWING}
                  evalText={
                    phase === GamePhase.SHOWDOWN || phase === GamePhase.GAME_OVER
                      ? `${opp.eval.name} [${opp.eval.displayScore}点]`
                      : phase === GamePhase.SORTING
                        ? opp.eval.name
                        : ''
                  }
                  damageTaken={opp.damageTaken}
                  triggerDamageShake={phase === GamePhase.SHOWDOWN && damagePulseIds.has(opp.id)}
                  cardWidthPx={40}
                  discardCardWidthPx={32}
                  onDiscardClick={toggleDiscardSelection}
                />
              );
            })}
          </div>
        )}

        {opponents.length === 3 && (
          <div className="grid grid-cols-3 gap-1.5 w-full">
            {opponents.map((opp) => {
              const isTarget = phase === GamePhase.RECYCLE && opp.id === targetId;
              return (
                <PlayerTableZone
                  key={opp.id}
                  name={opp.name}
                  hp={opp.hp}
                  maxHp={opp.maxHp}
                  accentColor={seatAccentColor(opp.id, opp.name, false)}
                  hand={opp.hand}
                  discard={opp.discard}
                  isSelf={false}
                  hideHandFaces={!showOppHands}
                  hideDiscardFaces={phase === GamePhase.REVEAL}
                  revealLimit={phase === GamePhase.REVEAL ? revealCount : Number.MAX_SAFE_INTEGER}
                  isHandSelectable={false}
                  selectedHandIndices={new Set()}
                  isDiscardSelectable={isTarget && !isAnimating}
                  selectedDiscardIndices={isTarget ? selectedDiscardIndices : new Set()}
                  isRecycleTarget={isTarget}
                  isSortingPhase={phase === GamePhase.SORTING}
                  animateDeal={phase === GamePhase.DRAWING}
                  evalText={
                    phase === GamePhase.SHOWDOWN || phase === GamePhase.GAME_OVER
                      ? `${opp.eval.name} [${opp.eval.displayScore}点]`
                      : phase === GamePhase.SORTING
                        ? opp.eval.name
                        : ''
                  }
                  damageTaken={opp.damageTaken}
                  triggerDamageShake={phase === GamePhase.SHOWDOWN && damagePulseIds.has(opp.id)}
                  cardWidthPx={32}
                  discardCardWidthPx={24}
                  compactMode
                  onDiscardClick={toggleDiscardSelection}
                />
              );
            })}
          </div>
        )}

        {/* Center Board */}
        <div className="w-full max-w-[460px] mx-auto space-y-2">
          {phase === GamePhase.SHOWDOWN ? (
            <ShowdownResultCard
              rows={players
                .filter((p) => p.eval.score >= 0)
                .map((p) => ({
                  name: p.name,
                  roleName: p.eval.name,
                  score: p.eval.score,
                  displayScore: p.eval.displayScore,
                  damageTaken: p.damageTaken,
                  isSelf: p.isPlayer,
                }))}
            />
          ) : (
            <div className="rounded-[6px] bg-[#0A1128]/90 border border-[#8C6E3B] px-3 py-2.5 flex items-center gap-3">
              {phase !== GamePhase.GAME_OVER && <DeckPileView deckCount={deckCount} widthPx={42} />}
              <p
                className={`flex-1 text-center text-sm sm:text-base font-bold ${
                  phase === GamePhase.GAME_OVER
                    ? winnerType === 'player'
                      ? 'text-[#E5C07B]'
                      : 'text-[#FF4D4D]'
                    : 'text-[#F8F9FA]'
                }`}
              >
                {phase === GamePhase.DISCARD && '不要な札を選択（0〜5枚）'}
                {phase === GamePhase.REVEAL && '捨て札を公開中...'}
                {phase === GamePhase.RECYCLE &&
                  `【${targetPlayer?.name ?? ''}】から拾う (上限:${maxPick})`}
                {phase === GamePhase.DRAWING && '手札補充中...'}
                {phase === GamePhase.SORTING && '役を確認中...'}
                {phase === GamePhase.GAME_OVER &&
                  (winnerType === 'player' ? '己の完全勝利！！' : '己の命、潰えたり...')}
              </p>
            </div>
          )}

          {phase === GamePhase.GAME_OVER && finalStandings.length > 0 && (
            <div className="rounded-lg bg-[#0A1128]/95 border border-[#8C6E3B] p-2.5 space-y-1">
              <p className="text-sm font-bold text-[#E5C07B]">【最終順位】</p>
              {finalStandings.map(({ player: p, rank }) => {
                const rankColor =
                  rank === 1
                    ? '#E5C07B'
                    : rank === 2
                      ? '#D8DEE9'
                      : rank === 3
                        ? '#CD7F32'
                        : '#B0B8C8';
                const statusLabel =
                  p.hp > 0
                    ? `HP:${p.hp}`
                    : p.eliminatedRound > 0
                      ? `第${p.eliminatedRound}戦脱落`
                      : '脱落';
                return (
                  <div key={p.id} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span style={{ color: rankColor }} className="font-bold tabular-nums">
                        {rank}位
                      </span>
                      <span
                        className={`truncate ${
                          p.isPlayer ? 'text-[#2ECC71] font-bold' : 'text-[#F8F9FA]'
                        }`}
                      >
                        {p.name}
                      </span>
                    </div>
                    <span className={p.hp > 0 ? 'text-[#E5C07B] tabular-nums' : 'text-[#B0B8C8]'}>
                      {statusLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {phase !== GamePhase.RECYCLE && (
            <button
              type="button"
              disabled={isAnimating}
              onClick={() => {
                if (phase === GamePhase.GAME_OVER) {
                  soundManager.playClick();
                  onReturnToTitle();
                } else {
                  handleActionClick();
                }
              }}
              className={`w-full min-h-[48px] rounded-md bg-[#101935] border-[1.5px] text-sm font-bold transition-colors cursor-pointer ${
                !isAnimating
                  ? 'border-[#E5C07B] text-[#E5C07B] hover:bg-[#1A254B]'
                  : 'border-[#8C6E3B]/40 text-[#E5C07B]/45 cursor-not-allowed'
              }`}
            >
              {actionLabel}
            </button>
          )}
        </div>
      </main>

      {/* Bottom Self Player Zone */}
      {me && (
        <footer className="w-full max-w-[520px] mx-auto space-y-1.5">
          {phase === GamePhase.RECYCLE && (
            <PriorityRecyclePanel
              targetName={targetPlayer?.name ?? ''}
              targetDiscard={targetPlayer?.discard ?? []}
              selectedIndices={selectedDiscardIndices}
              maxPick={maxPick}
              canInteract={!isAnimating}
              confirmLabel="拾い上げ確定"
              onToggleCard={toggleDiscardSelection}
              onConfirm={handleActionClick}
            />
          )}
          <PlayerTableZone
            name={me.name}
            hp={me.hp}
            maxHp={me.maxHp}
            accentColor="#2ECC71"
            hand={me.hand}
            discard={me.discard}
            isSelf
            hideHandFaces={false}
            hideDiscardFaces={phase === GamePhase.REVEAL}
            revealLimit={phase === GamePhase.REVEAL ? revealCount : Number.MAX_SAFE_INTEGER}
            isHandSelectable={phase === GamePhase.DISCARD && !isAnimating}
            selectedHandIndices={selectedHandIndices}
            isDiscardSelectable={false}
            selectedDiscardIndices={new Set()}
            isRecycleTarget={false}
            isSortingPhase={phase === GamePhase.SORTING}
            animateDeal={phase === GamePhase.DRAWING}
            evalText={evalLabel}
            damageTaken={me.damageTaken}
            triggerDamageShake={phase === GamePhase.SHOWDOWN && damagePulseIds.has(me.id)}
            cardWidthPx={64}
            discardCardWidthPx={44}
            onHandClick={toggleHandSelection}
          />
        </footer>
      )}
    </div>
  );
};
