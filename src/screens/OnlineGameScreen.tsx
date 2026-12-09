import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Copy,
  Play,
  Settings,
  Timer,
  UserPlus,
  X,
} from 'lucide-react';
import { soundManager } from '../audio/soundManager';
import {
  DealFlightItem,
  TableCardAnimatorProvider,
  useOptionalTableCardAnimator,
} from '../components/CardAnimations';
import { SettingsDialog } from '../components/Dialogs';
import { DeckPileView, PlayerAvatarView, seatAccentColor } from '../components/PlayingCard';
import { PlayerTableZone } from '../components/PlayerTableZone';
import { PriorityRecyclePanel } from '../components/PriorityRecyclePanel';
import { ShowdownResultCard } from '../components/ShowdownResultCard';
import {
  cardFromDto,
  OnlineRoom,
  PlayerSubmissionDoc,
  RoomSeat,
  seatToHandEval,
} from '../data/onlineModels';
import {
  applyRoomRatingToMyProfile,
  forfeitOrCloseMatch,
  hostAddCpu,
  hostAdvanceAfterShowdown,
  hostAdvanceRevealToRecycle,
  hostFinishWithWinner,
  hostProcessDiscardPhase,
  hostProcessRecyclePhase,
  hostRemoveCpu,
  hostStartMatch,
  leaveWaitingRoom,
  observeMyHand,
  observePhaseSubmissions,
  observeRoom,
  submitSelection,
} from '../data/onlineRepository';
import { GameSettings } from '../data/settingsStore';
import { computeRanks, EloParticipant, MAX_RATING, MIN_RATING } from '../game/elo';
import { evaluateHand, getTargetIndex } from '../game/engine';
import { Card, HandEval } from '../game/types';

type ShowdownRevealStage = 'NONE' | 'PRE_SORT' | 'SORTING' | 'JUDGED';

const MAX_DISCARD_SECONDS = 24;
const MAX_RECYCLE_SECONDS = 14;
const MAX_SHOWDOWN_SECONDS = 12;

function timeoutSecondsForPhase(room: OnlineRoom, phase: OnlineRoom['phase'] = room.phase): number {
  switch (phase) {
    case 'DISCARD':
      return Math.min(MAX_DISCARD_SECONDS, Math.max(10, room.phaseTimeoutSec));
    case 'RECYCLE':
      return Math.min(MAX_RECYCLE_SECONDS, Math.max(10, room.phaseTimeoutSec));
    case 'SHOWDOWN':
      return MAX_SHOWDOWN_SECONDS;
    default:
      return Math.min(MAX_DISCARD_SECONDS, Math.max(10, room.phaseTimeoutSec));
  }
}

function preSortOrder(cards: Card[]): Card[] {
  if (cards.length <= 1) return cards;
  const byId = [...cards].sort((a, b) => a.id.localeCompare(b.id));
  const same = byId.every((c, idx) => c.id === cards[idx].id);
  return !same ? byId : [...cards.slice(1), cards[0]];
}

interface OnlineGameScreenProps {
  roomId: string;
  currentUserId: string;
  settings: GameSettings;
  onBgmChange: (v: number) => void;
  onSeChange: (v: number) => void;
  onExitToLobby: () => void;
}

export const OnlineGameScreen: React.FC<OnlineGameScreenProps> = (props) => (
  <TableCardAnimatorProvider>
    <OnlineGameTable {...props} />
  </TableCardAnimatorProvider>
);

const OnlineGameTable: React.FC<OnlineGameScreenProps> = ({
  roomId,
  currentUserId,
  settings,
  onBgmChange,
  onSeChange,
  onExitToLobby,
}) => {
  const animator = useOptionalTableCardAnimator();
  const [room, setRoom] = useState<OnlineRoom | null>(null);
  const [myHand, setMyHand] = useState<Card[]>([]);
  const [submissions, setSubmissions] = useState<PlayerSubmissionDoc[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fatalError, setFatalError] = useState<string | null>(null);

  const [selectedHandIndices, setSelectedHandIndices] = useState<Set<number>>(new Set());
  const [selectedDiscardIndices, setSelectedDiscardIndices] = useState<Set<number>>(new Set());
  const [submittedPhaseKey, setSubmittedPhaseKey] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [revealStage, setRevealStage] = useState<ShowdownRevealStage>('NONE');
  const [onlineRevealCount, setOnlineRevealCount] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(MAX_DISCARD_SECONDS);
  const [totalPhaseSeconds, setTotalPhaseSeconds] = useState(MAX_DISCARD_SECONDS);

  const [showSettings, setShowSettings] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState(false);

  const roomRef = useRef<OnlineRoom | null>(null);
  const submissionsRef = useRef<PlayerSubmissionDoc[]>([]);
  const selectedHandRef = useRef<Set<number>>(new Set());
  const selectedDiscardRef = useRef<Set<number>>(new Set());
  const submittedPhaseKeyRef = useRef<string | null>(null);
  const transitionInFlightRef = useRef(false);
  const lastPhaseKeyRef = useRef('');
  const lastSoundPhaseKeyRef = useRef('');
  const ratingSettledRef = useRef(false);
  const lastAnimatedRoundRef = useRef(-1);
  const previousDiscardIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    selectedHandRef.current = selectedHandIndices;
  }, [selectedHandIndices]);

  useEffect(() => {
    selectedDiscardRef.current = selectedDiscardIndices;
  }, [selectedDiscardIndices]);

  useEffect(() => {
    submittedPhaseKeyRef.current = submittedPhaseKey;
  }, [submittedPhaseKey]);

  const handlePhaseAudio = useCallback(
    (r: OnlineRoom) => {
      const soundKey = `${r.status}_${r.roundNumber}_${r.phase}`;
      if (soundKey === lastSoundPhaseKeyRef.current) return;
      lastSoundPhaseKeyRef.current = soundKey;

      const mySeat = r.seats.find((s) => s.uid === currentUserId);
      if (r.status === 'playing' && r.phase === 'SHOWDOWN') {
        const aliveScores = r.seats
          .filter((s) => s.hp > 0 && !s.forfeited)
          .map((s) => s.evalScore);
        const maxScore = aliveScores.length > 0 ? Math.max(...aliveScores) : 0;
        if (maxScore === 0) {
          soundManager.playDraw();
        } else if (mySeat && mySeat.hp >= 0 && mySeat.damageTaken === 0 && mySeat.evalFiveMoji) {
          soundManager.play5MojiWin();
        } else if (mySeat && mySeat.damageTaken === 0 && !mySeat.forfeited) {
          soundManager.playNoDamage();
        } else if (mySeat && mySeat.damageTaken > 0) {
          soundManager.playDamage();
        }
      } else if (r.status === 'finished' && r.phase === 'GAME_OVER') {
        if (r.winnerUid === currentUserId) soundManager.playWin();
        else soundManager.playLose();
      }
    },
    [currentUserId]
  );

  // Observe room & personal hand
  useEffect(() => {
    setIsLoading(true);
    setFatalError(null);
    lastPhaseKeyRef.current = '';
    lastSoundPhaseKeyRef.current = '';
    ratingSettledRef.current = false;

    const unsubRoom = observeRoom(
      roomId,
      (nextRoom) => {
        setIsLoading(false);
        if (!nextRoom) {
          setFatalError('ルームが見つかりません。');
          setRoom(null);
          roomRef.current = null;
          return;
        }
        roomRef.current = nextRoom;
        setRoom(nextRoom);
      },
      (err) => {
        setIsLoading(false);
        setFatalError(err.message);
      }
    );

    const unsubHand = observeMyHand(
      roomId,
      (handDoc) => {
        setMyHand(handDoc ? handDoc.cards.map(cardFromDto) : []);
      },
      (err) => setBannerMessage(err.message)
    );

    return () => {
      unsubRoom();
      unsubHand();
    };
  }, [roomId]);

  // Host observes phase submissions during DISCARD / RECYCLE
  const subWatchKey =
    room &&
    room.hostId === currentUserId &&
    room.status === 'playing' &&
    (room.phase === 'DISCARD' || room.phase === 'RECYCLE')
      ? `${room.roomCode}_${room.roundNumber}_${room.phase}`
      : '';

  useEffect(() => {
    if (!subWatchKey || !room) {
      submissionsRef.current = [];
      setSubmissions([]);
      return;
    }
    const unsub = observePhaseSubmissions(
      room.roomCode,
      room.hostId,
      room.roundNumber,
      room.phase,
      (subs) => {
        submissionsRef.current = subs;
        setSubmissions(subs);
      },
      (err) => setBannerMessage(err.message)
    );
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subWatchKey]);

  const submitCurrentAction = useCallback(
    async (roomOverride?: OnlineRoom) => {
      const r = roomOverride ?? roomRef.current;
      if (!r || r.status !== 'playing') return;
      if (r.phase !== 'DISCARD' && r.phase !== 'RECYCLE') return;
      const mySeat = r.seats.find((s) => s.uid === currentUserId);
      if (!mySeat || mySeat.hp <= 0 || mySeat.forfeited) return;

      const phaseKey = `${r.roundNumber}_${r.phase}`;
      if (submittedPhaseKeyRef.current === phaseKey) return;

      const indices =
        r.phase === 'DISCARD'
          ? Array.from(selectedHandRef.current)
          : Array.from(selectedDiscardRef.current);

      soundManager.playClick();
      submittedPhaseKeyRef.current = phaseKey;
      setSubmittedPhaseKey(phaseKey);
      setIsBusy(true);
      try {
        await submitSelection(
          r.roomCode,
          r.hostId,
          mySeat.seatIndex,
          r.roundNumber,
          r.phase,
          indices
        );
      } catch (err) {
        submittedPhaseKeyRef.current = null;
        setSubmittedPhaseKey(null);
        setBannerMessage(err instanceof Error ? err.message : '選択の送信に失敗しました');
      } finally {
        setIsBusy(false);
      }
    },
    [currentUserId]
  );

  // React to phase changes (animations, timer, Elo settlement)
  const roomPhaseKey = room ? `${room.status}_${room.roundNumber}_${room.phase}` : '';
  useEffect(() => {
    if (!room) return;

    if (room.status === 'finished' && room.ratedMatch && !ratingSettledRef.current) {
      ratingSettledRef.current = true;
      void applyRoomRatingToMyProfile(room).catch(() => {});
    }

    if (roomPhaseKey === lastPhaseKeyRef.current) return;
    lastPhaseKeyRef.current = roomPhaseKey;

    const shouldSortReveal = room.status === 'playing' && room.phase === 'SHOWDOWN';
    const initialStage: ShowdownRevealStage = shouldSortReveal
      ? 'PRE_SORT'
      : room.status === 'finished' || room.phase === 'GAME_OVER'
        ? 'JUDGED'
        : 'NONE';

    const sec = timeoutSecondsForPhase(room);
    selectedHandRef.current = new Set();
    selectedDiscardRef.current = new Set();
    setSelectedHandIndices(new Set());
    setSelectedDiscardIndices(new Set());
    setRevealStage(initialStage);
    setOnlineRevealCount(0);
    setTotalPhaseSeconds(sec);
    setRemainingSeconds(sec);

    let sortTimer1: number | undefined;
    let sortTimer2: number | undefined;
    const revealTimers: number[] = [];

    if (room.status === 'playing' && room.phase === 'REVEAL') {
      const maxDiscard = Math.max(0, ...room.seats.map((s) => s.discard.length));
      for (let i = 1; i <= maxDiscard; i++) {
        const t = window.setTimeout(() => {
          soundManager.playCardReveal();
          setOnlineRevealCount(i);
        }, 160 + (i - 1) * 280);
        revealTimers.push(t);
      }
    }

    if (shouldSortReveal) {
      sortTimer1 = window.setTimeout(() => {
        setRevealStage('SORTING');
        sortTimer2 = window.setTimeout(() => {
          setRevealStage('JUDGED');
          handlePhaseAudio(room);
        }, 1250);
      }, 420);
    } else {
      handlePhaseAudio(room);
    }

    let timerInterval: number | undefined;
    if (
      room.status === 'playing' &&
      (room.phase === 'DISCARD' || room.phase === 'RECYCLE' || room.phase === 'SHOWDOWN')
    ) {
      const startedMillis = room.phaseStartedAt?.toDate().getTime() ?? Date.now();
      const fallbackStart = Date.now();
      const roundSnapshot = room.roundNumber;
      const phaseSnapshot = room.phase;

      timerInterval = window.setInterval(() => {
        const now = Date.now();
        const baseStart =
          Math.abs(now - startedMillis) < 120_000 ? startedMillis : fallbackStart;
        const elapsed = Math.max(0, Math.floor((now - baseStart) / 1000));
        const rem = Math.max(0, Math.min(sec, sec - elapsed));
        setRemainingSeconds(rem);

        if (rem === 0) {
          if (timerInterval) window.clearInterval(timerInterval);
          const latest = roomRef.current;
          if (
            !latest ||
            latest.status !== 'playing' ||
            latest.roundNumber !== roundSnapshot ||
            latest.phase !== phaseSnapshot
          ) {
            return;
          }
          if (latest.phase === 'DISCARD' || latest.phase === 'RECYCLE') {
            void submitCurrentAction(latest);
          }
          if (latest.hostId === currentUserId) {
            void (async () => {
              if (transitionInFlightRef.current) return;
              transitionInFlightRef.current = true;
              try {
                if (latest.phase === 'DISCARD') {
                  await new Promise((res) => setTimeout(res, 250));
                  const afterWait = roomRef.current;
                  if (afterWait?.roundNumber === roundSnapshot && afterWait.phase === 'DISCARD') {
                    await hostProcessDiscardPhase(afterWait, submissionsRef.current);
                  }
                } else if (latest.phase === 'RECYCLE') {
                  await new Promise((res) => setTimeout(res, 250));
                  const afterWait = roomRef.current;
                  if (afterWait?.roundNumber === roundSnapshot && afterWait.phase === 'RECYCLE') {
                    await hostProcessRecyclePhase(afterWait, submissionsRef.current);
                  }
                } else if (latest.phase === 'SHOWDOWN') {
                  await hostAdvanceAfterShowdown(latest);
                }
              } catch (err) {
                setBannerMessage(err instanceof Error ? err.message : '進行エラー');
              } finally {
                transitionInFlightRef.current = false;
              }
            })();
          }
        }
      }, 250);
    }

    return () => {
      if (sortTimer1) window.clearTimeout(sortTimer1);
      if (sortTimer2) window.clearTimeout(sortTimer2);
      if (timerInterval) window.clearInterval(timerInterval);
      revealTimers.forEach((t) => window.clearTimeout(t));
    };
  }, [room, roomPhaseKey, currentUserId, handlePhaseAudio, submitCurrentAction]);

  // Host auto-advance checks when room/submissions update
  useEffect(() => {
    if (!room || room.hostId !== currentUserId || room.status !== 'playing') return;

    const aliveCount = room.seats.filter((s) => s.hp > 0 && !s.forfeited).length;
    if (aliveCount <= 1 && room.phase !== 'SHOWDOWN') {
      if (transitionInFlightRef.current) return;
      transitionInFlightRef.current = true;
      void hostFinishWithWinner(room)
        .catch((err) => setBannerMessage(err instanceof Error ? err.message : '終了処理エラー'))
        .finally(() => {
          transitionInFlightRef.current = false;
        });
      return;
    }

    if (room.phase === 'REVEAL') {
      const roundSnap = room.roundNumber;
      const maxDiscard = Math.max(0, ...room.seats.map((s) => s.discard.length));
      const revealWaitMs = Math.max(1400, 200 + maxDiscard * 280 + 360);
      const timer = window.setTimeout(() => {
        if (transitionInFlightRef.current) return;
        const latest = roomRef.current;
        if (!latest || latest.status !== 'playing' || latest.phase !== 'REVEAL' || latest.roundNumber !== roundSnap) {
          return;
        }
        transitionInFlightRef.current = true;
        void hostAdvanceRevealToRecycle(latest)
          .catch((err) => setBannerMessage(err instanceof Error ? err.message : '進行エラー'))
          .finally(() => {
            transitionInFlightRef.current = false;
          });
      }, revealWaitMs);
      return () => window.clearTimeout(timer);
    }

    if (room.phase === 'DISCARD' || room.phase === 'RECYCLE') {
      const aliveHumans = room.seats.filter((s) => !s.cpuPlayer && s.hp > 0 && !s.forfeited);
      const submittedUids = new Set(
        submissions
          .filter((s) => s.roundNumber === room.roundNumber && s.phase === room.phase)
          .map((s) => s.uid)
      );
      if (aliveHumans.length > 0 && aliveHumans.every((s) => submittedUids.has(s.uid))) {
        if (transitionInFlightRef.current) return;
        transitionInFlightRef.current = true;
        const fn =
          room.phase === 'DISCARD'
            ? hostProcessDiscardPhase(room, submissions)
            : hostProcessRecyclePhase(room, submissions);
        void fn
          .catch((err) => setBannerMessage(err instanceof Error ? err.message : '進行エラー'))
          .finally(() => {
            transitionInFlightRef.current = false;
          });
      }
    }
  }, [room, submissions, currentUserId]);

  const targetSeatIndexFor = useCallback((r: OnlineRoom, mySeat: RoomSeat) => {
    return getTargetIndex(
      mySeat.seatIndex,
      (idx) => {
        const s = r.seats[idx];
        return Boolean(s && s.hp > 0 && !s.forfeited);
      },
      r.seats.length
    );
  }, []);

  const handleLeaveOrForfeit = async () => {
    const r = roomRef.current;
    if (!r) {
      onExitToLobby();
      return;
    }
    setIsBusy(true);
    try {
      if (r.status === 'waiting') {
        await leaveWaitingRoom(r);
      } else if (r.status === 'playing') {
        await forfeitOrCloseMatch(r);
      }
    } catch {
      // still navigate back
    } finally {
      setIsBusy(false);
      onExitToLobby();
    }
  };

  const toggleHandCard = (idx: number) => {
    if (!room || room.status !== 'playing' || room.phase !== 'DISCARD') return;
    const phaseKey = `${room.roundNumber}_${room.phase}`;
    if (submittedPhaseKey === phaseKey) return;
    if (idx < 0 || idx >= myHand.length) return;
    soundManager.playCardSelect();
    setSelectedHandIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const toggleRecycleCard = (idx: number, targetDiscardSize: number) => {
    if (!room || room.status !== 'playing' || room.phase !== 'RECYCLE') return;
    const phaseKey = `${room.roundNumber}_${room.phase}`;
    if (submittedPhaseKey === phaseKey) return;
    if (idx < 0 || idx >= targetDiscardSize) return;
    soundManager.playCardSelect();
    const maxPick = Math.max(0, 5 - myHand.length);
    setSelectedDiscardIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) {
        next.delete(idx);
      } else if (next.size < maxPick) {
        next.add(idx);
      }
      return next;
    });
  };

  const evaluateMyPreview = useCallback(
    (r: OnlineRoom, mySeat: RoomSeat): HandEval => {
      if (r.phase === 'SHOWDOWN' || r.phase === 'GAME_OVER') {
        return seatToHandEval(mySeat);
      }
      const preview = [...myHand];
      if (r.phase === 'RECYCLE') {
        const targetIdx = targetSeatIndexFor(r, mySeat);
        const targetDiscard = r.seats[targetIdx]?.discard ?? [];
        Array.from(selectedDiscardIndices)
          .sort((a, b) => a - b)
          .forEach((i) => {
            const dto = targetDiscard[i];
            if (dto) preview.push(cardFromDto(dto));
          });
      }
      return evaluateHand(preview);
    },
    [myHand, selectedDiscardIndices, targetSeatIndexFor]
  );

  const rankedSeats = useMemo(() => {
    if (!room || (room.status !== 'finished' && room.phase !== 'GAME_OVER')) return [];
    const participants: EloParticipant[] = room.seats.map((seat) => ({
      uid: seat.uid,
      rating: seat.rating,
      isWinner: seat.uid === room.winnerUid,
      eliminatedRound: seat.eliminatedRound,
      finalHp: seat.hp,
      forfeited: seat.forfeited,
    }));
    const ranks = computeRanks(participants);
    return [...room.seats]
      .sort((a, b) => {
        const ra = ranks[a.uid] ?? Number.MAX_SAFE_INTEGER;
        const rb = ranks[b.uid] ?? Number.MAX_SAFE_INTEGER;
        return ra !== rb ? ra - rb : a.seatIndex - b.seatIndex;
      })
      .map((seat) => ({
        seat,
        rank: ranks[seat.uid] ?? room.seats.length,
      }));
  }, [room]);

  useEffect(() => {
    if (!room || room.status === 'waiting' || !animator) return;

    if (room.roundNumber !== lastAnimatedRoundRef.current) {
      lastAnimatedRoundRef.current = room.roundNumber;
      previousDiscardIdsRef.current.clear();
      animator.resetAnimator();
    }

    const mySeat = room.seats.find((s) => s.uid === currentUserId) ?? room.seats[0];
    if (!mySeat) return;

    const orderedOpponents: RoomSeat[] = [];
    for (let offset = 1; offset < room.seats.length; offset++) {
      orderedOpponents.push(room.seats[(mySeat.seatIndex + offset) % room.seats.length]);
    }

    if (room.phase === 'SHOWDOWN' || room.phase === 'GAME_OVER') {
      const revealedIds: string[] = [];
      mySeat.revealedHand.forEach((c) => revealedIds.push(c.id));
      orderedOpponents.forEach((opp) => opp.revealedHand.forEach((c) => revealedIds.push(c.id)));
      animator.markSeenWithoutFlight(revealedIds);
    } else if (room.phase === 'DISCARD') {
      const flights: DealFlightItem[] = [];
      const seenNow: string[] = [];

      myHand.forEach((card, cardIdx) => {
        if (previousDiscardIdsRef.current.has(card.id)) {
          seenNow.push(card.id);
        } else {
          flights.push({
            flightId: card.id,
            card,
            isFaceDown: false,
            delayMs: cardIdx * 85,
            durationMs: 310,
          });
        }
      });

      orderedOpponents.forEach((opp, oppOrder) => {
        const count = Math.min(5, Math.max(0, opp.handCount));
        for (let idx = 0; idx < count; idx++) {
          const backCard: Card = {
            id: `back_${room.roundNumber}_${opp.seatIndex}_${idx}`,
            char: '',
            star: 1,
          };
          flights.push({
            flightId: backCard.id,
            card: backCard,
            isFaceDown: true,
            delayMs: idx * 85 + (oppOrder + 1) * 30,
            durationMs: 310,
          });
        }
      });

      if (seenNow.length > 0) animator.markSeenWithoutFlight(seenNow);
      if (flights.length > 0) animator.trackDealCards(flights);
    }

    if (room.phase === 'REVEAL' || room.phase === 'RECYCLE') {
      previousDiscardIdsRef.current.clear();
      const discardIds: string[] = [];
      room.seats.forEach((seat) => {
        seat.discard.forEach((d) => {
          previousDiscardIdsRef.current.add(d.id);
          discardIds.push(d.id);
        });
      });
      if (discardIds.length > 0) animator.markSeenWithoutFlight(discardIds);
    }
  }, [room, myHand, currentUserId, animator]);

  if (isLoading) {
    return (
      <div
        className="min-h-screen w-full flex flex-col items-center justify-center gap-3 p-6"
        style={{ background: 'radial-gradient(circle at center, #141D3D 0%, #050811 100%)' }}
      >
        <p className="text-sm text-[#F8F9FA]">ルームに接続中...</p>
      </div>
    );
  }

  if (fatalError || !room) {
    return (
      <div
        className="min-h-screen w-full flex items-center justify-center p-6"
        style={{ background: 'radial-gradient(circle at center, #141D3D 0%, #050811 100%)' }}
      >
        <div className="w-full max-w-[420px] rounded-[14px] bg-[#0A1128] border-[1.5px] border-[#FF4D4D] p-5 text-center space-y-3">
          <h1 className="text-xl font-bold text-[#FF4D4D]">接続エラー</h1>
          <p className="text-sm text-[#F8F9FA]">{fatalError ?? 'ルーム情報を取得できませんでした。'}</p>
          <button
            type="button"
            onClick={onExitToLobby}
            className="w-full min-h-[48px] rounded-lg bg-[#101935] border-[1.4px] border-[#E5C07B] text-[#E5C07B] font-bold hover:bg-[#1A254B] cursor-pointer"
          >
            ロビーへ戻る
          </button>
        </div>
      </div>
    );
  }

  const isHost = room.hostId === currentUserId;

  /* ─── WAITING ROOM VIEW ─────────────────────────────────────────────────── */
  if (room.status === 'waiting') {
    return (
      <div
        className="min-h-screen w-full flex flex-col items-center px-4 py-4 overflow-y-auto"
        style={{ background: 'radial-gradient(circle at center, #141D3D 0%, #050811 100%)' }}
      >
        <header className="w-full max-w-[520px] flex items-center justify-between">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              soundManager.playClick();
              void handleLeaveOrForfeit();
            }}
            aria-label="退出"
            className="w-12 h-12 flex items-center justify-center text-[#E5C07B] hover:bg-[#101935] rounded-lg cursor-pointer"
          >
            <ArrowLeft className="w-6 h-6" />
          </button>
          <h1 className="text-lg sm:text-xl font-bold text-[#E5C07B]">
            {room.mode === 'private' ? '合言葉ルーム待機室' : 'ランダムマッチ待機室'}
          </h1>
          <div className="w-12" />
        </header>

        <main className="w-full max-w-[520px] mt-3 space-y-3.5 pb-6">
          {bannerMessage && (
            <p className="text-xs text-[#FF4D4D] bg-[#FF4D4D]/15 border border-[#FF4D4D]/40 rounded-lg p-2.5">
              {bannerMessage}
            </p>
          )}

          {/* Room Code Header */}
          <section className="rounded-[14px] bg-[#0A1128] border-[1.5px] border-[#E5C07B] p-4 flex flex-col items-center text-center space-y-2">
            <span className="text-xs text-[#B0B8C8]">合言葉（ルームID）</span>
            <div className="flex items-center gap-2.5">
              <span className="text-3xl font-bold text-[#E5C07B] tracking-widest font-mono">
                {room.roomCode}
              </span>
              <button
                type="button"
                aria-label="合言葉をコピー"
                onClick={async () => {
                  soundManager.playClick();
                  try {
                    await navigator.clipboard.writeText(room.roomCode);
                    setCopiedNotice(true);
                    window.setTimeout(() => setCopiedNotice(false), 2000);
                  } catch {
                    // clipboard blocked fallback
                  }
                }}
                className="w-11 h-11 rounded-lg bg-[#101935] border border-[#8C6E3B] hover:border-[#E5C07B] flex items-center justify-center text-[#E5C07B] cursor-pointer"
              >
                <Copy className="w-5 h-5" />
              </button>
            </div>
            {copiedNotice && <span className="text-xs text-[#2ECC71]">コピーしました</span>}
            <p className="text-xs text-[#F8F9FA]">HP固定：{room.initialHp}／制限時間あり</p>
            <span
              className={`inline-block rounded-md px-2.5 py-1 text-xs border ${
                room.ratedMatch
                  ? 'bg-[#E5C07B]/15 border-[#E5C07B] text-[#E5C07B]'
                  : 'bg-[#101935] border-[#8C6E3B]/50 text-[#B0B8C8]'
              }`}
            >
              {room.ratedMatch
                ? 'レート戦（対人戦・レート変動あり）'
                : 'フリー戦（CPU入り・レート変動なし）'}
            </span>
          </section>

          {/* Seat List */}
          <section className="rounded-[14px] bg-[#0A1128] border border-[#8C6E3B] p-4 space-y-2.5">
            <h2 className="text-sm font-bold text-[#E5C07B]">
              参加者 ({room.seats.length}/4人)
            </h2>
            <div className="h-px bg-[#8C6E3B]/40" />
            <div className="space-y-2">
              {room.seats.map((seat) => (
                <div
                  key={`${seat.seatIndex}_${seat.uid}`}
                  className="flex items-center justify-between gap-2 min-h-[38px]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs text-[#B0B8C8] shrink-0">
                      {seat.seatIndex + 1}番席:
                    </span>
                    {!seat.cpuPlayer && (
                      <PlayerAvatarView
                        avatarType="card"
                        avatarCardId={seat.avatarCardId}
                        sizePx={28}
                      />
                    )}
                    <span
                      style={{
                        color: seatAccentColor(
                          seat.seatIndex,
                          seat.displayName,
                          seat.uid === currentUserId
                        ),
                      }}
                      className="text-sm font-bold truncate"
                    >
                      {seat.displayName}
                    </span>
                    {!seat.cpuPlayer && (
                      <span className="text-xs text-[#E5C07B] font-bold shrink-0 tabular-nums">
                        R.{seat.rating}
                      </span>
                    )}
                    {seat.uid === room.hostId && (
                      <span className="text-[11px] text-[#E5C07B] shrink-0">[ホスト]</span>
                    )}
                    {seat.cpuPlayer && (
                      <span className="text-[11px] text-[#B0B8C8] shrink-0">[CPU]</span>
                    )}
                  </div>
                  {isHost && seat.cpuPlayer && (
                    <button
                      type="button"
                      disabled={isBusy}
                      aria-label="CPUを削除"
                      onClick={() => {
                        soundManager.playClick();
                        setIsBusy(true);
                        void hostRemoveCpu(room, seat.seatIndex)
                          .catch((err) =>
                            setBannerMessage(err instanceof Error ? err.message : 'CPU削除に失敗')
                          )
                          .finally(() => setIsBusy(false));
                      }}
                      className="w-10 h-10 flex items-center justify-center text-[#FF4D4D] hover:bg-[#101935] rounded-lg cursor-pointer shrink-0"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          {isHost ? (
            <div className="space-y-2.5">
              {room.seats.length < 4 && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    soundManager.playClick();
                    setIsBusy(true);
                    void hostAddCpu(room)
                      .catch((err) =>
                        setBannerMessage(err instanceof Error ? err.message : 'CPU追加に失敗')
                      )
                      .finally(() => setIsBusy(false));
                  }}
                  className="w-full min-h-[48px] rounded-lg bg-[#101935] border border-[#8C6E3B] text-[#F8F9FA] text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#1A254B] cursor-pointer disabled:opacity-50"
                >
                  <UserPlus className="w-4 h-4 text-[#E5C07B]" />
                  <span>CPUを補充する ({room.seats.length}/4)</span>
                </button>
              )}

              <button
                type="button"
                disabled={isBusy || room.seats.length < 2}
                onClick={() => {
                  soundManager.playStart();
                  setIsBusy(true);
                  void hostStartMatch(room)
                    .catch((err) =>
                      setBannerMessage(err instanceof Error ? err.message : '開始に失敗')
                    )
                    .finally(() => setIsBusy(false));
                }}
                className={`w-full min-h-[52px] rounded-lg bg-[#101935] border-[1.8px] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  room.seats.length >= 2
                    ? 'border-[#E5C07B] text-[#E5C07B] hover:bg-[#1A254B]'
                    : 'border-[#8C6E3B]/40 text-[#E5C07B]/50 cursor-not-allowed'
                }`}
              >
                <Play className="w-4 h-4" />
                <span>
                  {room.seats.length >= 2
                    ? `儀式を開始する (${room.seats.length}人)`
                    : '2人以上必要です'}
                </span>
              </button>
            </div>
          ) : (
            <div className="rounded-[10px] bg-[#101935] border border-[#8C6E3B] p-4 text-center text-sm text-[#F8F9FA]">
              ホストが開始するのを待っています...
            </div>
          )}

          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              soundManager.playClick();
              void handleLeaveOrForfeit();
            }}
            className="w-full min-h-[46px] rounded-lg bg-[#101935] border border-[#FF4D4D]/80 text-[#FF4D4D] text-sm font-bold hover:bg-[#1A254B] cursor-pointer"
          >
            {isHost ? 'ルームを解散して戻る' : 'ルームを退出する'}
          </button>
        </main>
      </div>
    );
  }

  /* ─── PLAYING / FINISHED TABLE VIEW ─────────────────────────────────────── */
  const mySeat = room.seats.find((s) => s.uid === currentUserId) ?? room.seats[0];
  const orderedOpponents: RoomSeat[] = [];
  for (let offset = 1; offset < room.seats.length; offset++) {
    orderedOpponents.push(room.seats[(mySeat.seatIndex + offset) % room.seats.length]);
  }
  const targetSeatIndex = targetSeatIndexFor(room, mySeat);
  const targetSeat = room.seats.find((s) => s.seatIndex === targetSeatIndex);
  const phaseKey = `${room.roundNumber}_${room.phase}`;
  const hasSubmitted = submittedPhaseKey === phaseKey;
  const isAlive = mySeat.hp > 0 && !mySeat.forfeited;

  const isSortingReveal = room.phase === 'SHOWDOWN' && revealStage !== 'JUDGED';
  const isSortingGlide = room.phase === 'SHOWDOWN' && revealStage === 'SORTING';
  const isDamageJudged =
    room.phase === 'GAME_OVER' ||
    room.status === 'finished' ||
    (room.phase === 'SHOWDOWN' && revealStage === 'JUDGED');

  const displayedSelfHand: Card[] =
    room.phase === 'SHOWDOWN' && mySeat.revealedHand.length > 0
      ? (() => {
          const revealed = mySeat.revealedHand.map(cardFromDto);
          return revealStage === 'PRE_SORT' ? preSortOrder(revealed) : revealed;
        })()
      : myHand;

  const myEval = evaluateMyPreview(room, mySeat);
  const myEvalLabel =
    room.phase === 'GAME_OVER' || room.status === 'finished'
      ? `${myEval.name} [${myEval.displayScore}点]`
      : room.phase === 'SHOWDOWN' && revealStage === 'JUDGED'
        ? `${myEval.name} [${myEval.displayScore}点]`
        : room.phase === 'SHOWDOWN' && revealStage === 'SORTING'
          ? myEval.name
          : room.phase === 'SHOWDOWN'
            ? ''
            : `見込: ${myEval.name} [${myEval.displayScore}点]`;

  const displayedMyHp = isSortingReveal ? mySeat.hp + mySeat.damageTaken : mySeat.hp;
  const displayedMyDamage = isDamageJudged ? mySeat.damageTaken : 0;

  const canPickRecycle =
    room.status === 'playing' && room.phase === 'RECYCLE' && !hasSubmitted && isAlive;
  const targetDiscardCards = targetSeat ? targetSeat.discard.map(cardFromDto) : [];
  const maxPick = Math.max(0, 5 - myHand.length);

  const timerVisible =
    room.status === 'playing' &&
    (room.phase === 'DISCARD' || room.phase === 'RECYCLE' || room.phase === 'SHOWDOWN');
  const timerProgress =
    totalPhaseSeconds > 0
      ? Math.min(100, Math.max(0, (remainingSeconds / totalPhaseSeconds) * 100))
      : 0;

  const renderOpponentZone = (opp: RoomSeat, cardW: number, discardW: number, compact: boolean) => {
    const showRevealed = room.phase === 'SHOWDOWN' || room.phase === 'GAME_OVER';
    const oppHand: Card[] =
      showRevealed && opp.revealedHand.length > 0
        ? (() => {
            const revealed = opp.revealedHand.map(cardFromDto);
            return room.phase === 'SHOWDOWN' && revealStage === 'PRE_SORT'
              ? preSortOrder(revealed)
              : revealed;
          })()
        : Array.from({ length: Math.min(5, Math.max(0, opp.handCount)) }, (_, idx) => ({
            id: `back_${room.roundNumber}_${opp.seatIndex}_${idx}`,
            char: '',
            star: 1,
          }));

    const oppEvalLabel =
      !showRevealed || opp.evalScore < 0
        ? ''
        : isDamageJudged
          ? `${opp.evalName || '役なし'} [${opp.evalDisplayScore}点]`
          : room.phase === 'SHOWDOWN' && revealStage === 'SORTING'
            ? opp.evalName || '役なし'
            : '';

    const isTarget = room.phase === 'RECYCLE' && opp.seatIndex === targetSeatIndex;
    const canPickOpp = isTarget && !hasSubmitted && isAlive;

    return (
      <PlayerTableZone
        key={opp.uid || opp.seatIndex}
        name={opp.displayName}
        ratingText={!opp.cpuPlayer ? `R.${opp.rating}` : null}
        hp={isSortingReveal ? opp.hp + opp.damageTaken : opp.hp}
        maxHp={opp.maxHp}
        accentColor={seatAccentColor(opp.seatIndex, opp.displayName, false)}
        hand={oppHand}
        discard={opp.discard.map(cardFromDto)}
        isSelf={false}
        hideHandFaces={!showRevealed}
        hideDiscardFaces={room.phase === 'REVEAL'}
        revealLimit={room.phase === 'REVEAL' ? onlineRevealCount : Number.MAX_SAFE_INTEGER}
        isHandSelectable={false}
        selectedHandIndices={new Set()}
        isDiscardSelectable={canPickOpp}
        selectedDiscardIndices={isTarget ? selectedDiscardIndices : new Set()}
        isRecycleTarget={isTarget}
        isSortingPhase={isSortingGlide}
        flipHandOnMount={room.phase === 'SHOWDOWN' && revealStage === 'PRE_SORT'}
        animateDeal={room.phase === 'DISCARD'}
        evalText={oppEvalLabel}
        damageTaken={isDamageJudged ? opp.damageTaken : 0}
        triggerDamageShake={isDamageJudged && opp.damageTaken > 0}
        isForfeited={opp.forfeited}
        cardWidthPx={cardW}
        discardCardWidthPx={discardW}
        compactMode={compact}
        onDiscardClick={(idx) => toggleRecycleCard(idx, opp.discard.length)}
      />
    );
  };

  const renderCenterBoard = () => {
    const centerStatusMessage =
      room.status === 'finished' || room.phase === 'GAME_OVER'
        ? room.winnerUid === currentUserId
          ? '己の完全勝利！！'
          : room.winnerName
            ? `決着！ 勝者: ${room.winnerName}`
            : '儀式終了'
        : room.phase === 'SHOWDOWN' && revealStage !== 'JUDGED'
          ? '役を確認中...'
          : !isAlive
            ? '脱落済み（観戦中）'
            : room.phase === 'DISCARD'
              ? hasSubmitted
                ? '破棄確定済み（他プレイヤー待機中...）'
                : '不要な札を選択（0〜5枚）'
              : room.phase === 'REVEAL'
                ? '捨て札を公開中...'
                : room.phase === 'RECYCLE'
                  ? hasSubmitted
                    ? '拾い上げ確定済み（他プレイヤー待機中...）'
                    : `【${targetSeat?.displayName ?? ''}】から拾う (上限:${maxPick})`
                  : '進行中...';

    return (
      <div className="w-full max-w-[460px] mx-auto space-y-2">
        {bannerMessage && (
          <p className="text-xs text-[#FF4D4D] text-center">{bannerMessage}</p>
        )}

        {room.phase === 'SHOWDOWN' && room.status === 'playing' && revealStage === 'JUDGED' ? (
          <ShowdownResultCard
            rows={room.seats
              .filter((s) => s.evalScore >= 0)
              .map((s) => ({
                name: s.displayName,
                roleName: s.evalName || '役なし',
                score: s.evalScore,
                displayScore: s.evalDisplayScore,
                damageTaken: s.damageTaken,
                isSelf: s.uid === currentUserId,
              }))}
          />
        ) : (
          <div className="rounded-[6px] bg-[#0A1128]/90 border border-[#8C6E3B] px-3 py-2.5 flex items-center gap-3">
            {room.status === 'playing' && <DeckPileView deckCount={room.deckCount} widthPx={42} />}
            <p
              className={`flex-1 text-center text-sm sm:text-base font-bold ${
                room.status === 'finished' && room.winnerUid === currentUserId
                  ? 'text-[#E5C07B]'
                  : 'text-[#F8F9FA]'
              }`}
            >
              {centerStatusMessage}
            </p>
          </div>
        )}

        {(room.status === 'finished' || room.phase === 'GAME_OVER') && (
          <>
            <div className="rounded-lg bg-[#0A1128]/95 border border-[#8C6E3B] p-2.5 space-y-1.5">
              <p className="text-xs font-bold text-[#E5C07B]">
                {room.ratedMatch ? '【最終順位・レート変動】' : '【最終順位】（フリー戦）'}
              </p>
              {rankedSeats.map(({ seat, rank }) => {
                const rankColor =
                  rank === 1
                    ? '#E5C07B'
                    : rank === 2
                      ? '#D8DEE9'
                      : rank === 3
                        ? '#CD7F32'
                        : '#B0B8C8';
                const statusSuffix = seat.forfeited
                  ? ' (離脱)'
                  : seat.hp <= 0 && seat.eliminatedRound > 0
                    ? ` (第${seat.eliminatedRound}戦脱落)`
                    : seat.hp <= 0
                      ? ' (脱落)'
                      : ` (HP:${seat.hp})`;
                const newRating = Math.min(
                  MAX_RATING,
                  Math.max(MIN_RATING, seat.rating + seat.ratingDelta)
                );
                const deltaStr =
                  seat.ratingDelta > 0 ? `+${seat.ratingDelta}` : `${seat.ratingDelta}`;
                return (
                  <div key={seat.uid || seat.seatIndex} className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                      <span style={{ color: rankColor }} className="font-bold shrink-0 tabular-nums">
                        {rank}位
                      </span>
                      <span
                        className={`truncate ${
                          seat.uid === currentUserId ? 'text-[#2ECC71] font-bold' : 'text-[#F8F9FA]'
                        }`}
                      >
                        {seat.displayName}
                        {statusSuffix}
                      </span>
                    </div>
                    {room.ratedMatch && !seat.cpuPlayer ? (
                      <span
                        className={`font-bold shrink-0 tabular-nums ${
                          seat.ratingDelta > 0
                            ? 'text-[#E5C07B]'
                            : seat.ratingDelta < 0
                              ? 'text-[#FF4D4D]'
                              : 'text-[#B0B8C8]'
                        }`}
                      >
                        {seat.rating} → {newRating} ({deltaStr})
                      </span>
                    ) : (
                      <span className="text-[#B0B8C8] shrink-0">
                        {seat.cpuPlayer ? 'CPU' : '変動なし'}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                soundManager.playClick();
                onExitToLobby();
              }}
              className="w-full min-h-[48px] rounded-lg bg-[#101935] border-[1.6px] border-[#E5C07B] text-[#E5C07B] text-sm font-bold hover:bg-[#1A254B] cursor-pointer"
            >
              ロビーへ戻る
            </button>
          </>
        )}

        {room.status === 'playing' && room.phase === 'SHOWDOWN' && revealStage === 'JUDGED' && (
          isHost ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                if (transitionInFlightRef.current) return;
                soundManager.playClick();
                transitionInFlightRef.current = true;
                setIsBusy(true);
                void hostAdvanceAfterShowdown(room)
                  .catch((err) =>
                    setBannerMessage(err instanceof Error ? err.message : '進行に失敗しました')
                  )
                  .finally(() => {
                    transitionInFlightRef.current = false;
                    setIsBusy(false);
                  });
              }}
              className="w-full min-h-[48px] rounded-lg bg-[#101935] border-[1.6px] border-[#E5C07B] text-[#E5C07B] text-sm font-bold hover:bg-[#1A254B] cursor-pointer disabled:opacity-50"
            >
              {room.seats.filter((s) => s.hp > 0 && !s.forfeited).length <= 1
                ? '結果へ'
                : '次の戦いへ'}
            </button>
          ) : (
            <p className="text-xs text-[#B0B8C8] text-center tabular-nums">
              ホストの進行待ち（自動進行: {remainingSeconds}秒）
            </p>
          )
        )}

        {room.status === 'playing' &&
          isAlive &&
          (room.phase === 'DISCARD' || (room.phase === 'RECYCLE' && hasSubmitted)) && (
            <button
              type="button"
              disabled={hasSubmitted || isBusy}
              onClick={() => void submitCurrentAction()}
              className={`w-full min-h-[48px] rounded-lg bg-[#101935] border-[1.5px] text-sm font-bold cursor-pointer transition-colors ${
                !hasSubmitted
                  ? 'border-[#E5C07B] text-[#E5C07B] hover:bg-[#1A254B]'
                  : 'border-[#8C6E3B]/40 text-[#E5C07B]/50 cursor-not-allowed'
              }`}
            >
              {hasSubmitted
                ? '確定済み・待機中...'
                : room.phase === 'DISCARD'
                  ? '破棄確定'
                  : '拾い上げ確定'}
            </button>
          )}
      </div>
    );
  };

  return (
    <div
      className="min-h-screen w-full flex flex-col justify-between px-2.5 py-2 gap-2"
      style={{ background: 'radial-gradient(circle at center, #141D3D 0%, #050811 100%)' }}
    >
      {/* Top Bar */}
      <header className="w-full max-w-[1100px] mx-auto space-y-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 pl-1">
            <span className="text-sm sm:text-base font-bold text-[#E5C07B]">
              第{room.roundNumber}戦
            </span>
            <span
              className={`text-[11px] px-1.5 py-0.5 rounded border ${
                room.ratedMatch
                  ? 'bg-[#E5C07B]/15 border-[#E5C07B] text-[#E5C07B]'
                  : 'bg-[#101935] border-[#8C6E3B]/50 text-[#B0B8C8]'
              }`}
            >
              {room.ratedMatch ? 'レート戦' : 'フリー戦'}
            </span>
          </div>

          {timerVisible && (
            <div className="flex items-center gap-1 text-xs font-bold tabular-nums">
              <Timer
                className={`w-4 h-4 ${remainingSeconds <= 5 ? 'text-[#FF4D4D]' : 'text-[#E5C07B]'}`}
              />
              <span className={remainingSeconds <= 5 ? 'text-[#FF4D4D]' : 'text-[#E5C07B]'}>
                残り {remainingSeconds}秒
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              soundManager.playClick();
              setShowSettings(true);
            }}
            aria-label="設定を開く"
            className="w-11 h-11 flex items-center justify-center text-[#E5C07B] hover:bg-[#101935] rounded-lg cursor-pointer"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>

        {timerVisible && (
          <div className="w-full h-1 rounded bg-[#101935] overflow-hidden">
            <div
              className={`h-full transition-[width] duration-200 ${
                remainingSeconds <= 5 ? 'bg-[#FF4D4D]' : 'bg-[#E5C07B]'
              }`}
              style={{ width: `${timerProgress}%` }}
            />
          </div>
        )}
      </header>

      {/* Middle Opponents + Center */}
      <main className="flex-1 w-full max-w-[1100px] mx-auto flex flex-col justify-center gap-2 overflow-y-auto">
        {orderedOpponents.length === 1 && (
          <div className="w-full max-w-[420px] mx-auto">
            {renderOpponentZone(orderedOpponents[0], 46, 34, false)}
          </div>
        )}

        {orderedOpponents.length === 2 && (
          <div className="grid grid-cols-2 gap-2 max-w-[780px] w-full mx-auto">
            {orderedOpponents.map((opp) => renderOpponentZone(opp, 38, 30, false))}
          </div>
        )}

        {orderedOpponents.length >= 3 && (
          <div className="grid grid-cols-3 gap-1.5 w-full">
            {orderedOpponents.slice(0, 3).map((opp) => renderOpponentZone(opp, 32, 24, true))}
          </div>
        )}

        {renderCenterBoard()}
      </main>

      {/* Bottom Self Zone */}
      <footer className="w-full max-w-[520px] mx-auto space-y-1.5">
        {canPickRecycle && (
          <PriorityRecyclePanel
            targetName={targetSeat?.displayName ?? ''}
            targetDiscard={targetDiscardCards}
            selectedIndices={selectedDiscardIndices}
            maxPick={maxPick}
            canInteract={!isBusy}
            confirmLabel="拾い上げ確定"
            onToggleCard={(idx) => toggleRecycleCard(idx, targetDiscardCards.length)}
            onConfirm={() => void submitCurrentAction()}
          />
        )}

        <PlayerTableZone
          name={mySeat.displayName}
          ratingText={!mySeat.cpuPlayer ? `R.${mySeat.rating}` : null}
          hp={displayedMyHp}
          maxHp={mySeat.maxHp}
          accentColor="#2ECC71"
          hand={displayedSelfHand}
          discard={mySeat.discard.map(cardFromDto)}
          isSelf
          hideHandFaces={false}
          hideDiscardFaces={room.phase === 'REVEAL'}
          revealLimit={room.phase === 'REVEAL' ? onlineRevealCount : Number.MAX_SAFE_INTEGER}
          isHandSelectable={
            room.status === 'playing' && room.phase === 'DISCARD' && !hasSubmitted && isAlive
          }
          selectedHandIndices={selectedHandIndices}
          isDiscardSelectable={false}
          selectedDiscardIndices={new Set()}
          isRecycleTarget={false}
          isSortingPhase={isSortingGlide}
          animateDeal={room.phase === 'DISCARD'}
          evalText={myEvalLabel}
          damageTaken={displayedMyDamage}
          triggerDamageShake={isDamageJudged && mySeat.damageTaken > 0}
          isForfeited={mySeat.forfeited}
          cardWidthPx={64}
          discardCardWidthPx={44}
          onHandClick={toggleHandCard}
        />
      </footer>

      {showSettings && (
        <SettingsDialog
          settings={settings}
          inGame
          returnButtonLabel="対戦を終了して戻る"
          onBgmChange={onBgmChange}
          onSeChange={onSeChange}
          onReturnOrForfeit={() => {
            setShowSettings(false);
            void handleLeaveOrForfeit();
          }}
          onDismiss={() => setShowSettings(false)}
          onButtonSound={() => soundManager.playClick()}
        />
      )}
    </div>
  );
};
