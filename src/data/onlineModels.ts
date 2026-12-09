import { Timestamp } from 'firebase/firestore';
import { Card, EMPTY_EVAL, HandEval } from '../game/types';
import { INITIAL_RATING } from '../game/elo';

export interface PlayerProfile {
  id: string;
  uid: string;
  displayName: string;
  avatarCardId: string;
  rating: number;
  wins: number;
  losses: number;
  matchesPlayed: number;
  lastRatedRoomId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  category: string;
  publishedLabel: string;
  priority: number;
  active: boolean;
  publishedAt?: Timestamp | null;
}

export interface CardDto {
  id: string;
  char: string;
  star: number;
}

export function cardFromDto(dto: CardDto): Card {
  return { id: dto.id, char: dto.char, star: dto.star };
}

export function dtoFromCard(card: Card): CardDto {
  return { id: card.id, char: card.char, star: card.star };
}

export function parseCardDto(raw: unknown): CardDto {
  if (!raw || typeof raw !== 'object') return { id: '', char: '', star: 1 };
  const obj = raw as Record<string, unknown>;
  return {
    id: typeof obj.id === 'string' ? obj.id : '',
    char: typeof obj.char === 'string' ? obj.char : '',
    star: typeof obj.star === 'number' ? obj.star : 1,
  };
}

export interface RoomSeat {
  seatIndex: number;
  uid: string;
  displayName: string;
  avatarCardId: string;
  cpuPlayer: boolean;
  rating: number;
  ratingDelta: number;
  eliminatedRound: number;
  hp: number;
  maxHp: number;
  handCount: number;
  discard: CardDto[];
  evalName: string;
  evalScore: number;
  evalDisplayScore: string;
  evalFiveMoji: boolean;
  revealedHand: CardDto[];
  damageTaken: number;
  forfeited: boolean;
}

export function seatToHandEval(seat: RoomSeat): HandEval {
  if (!seat.evalName && seat.evalScore === 0) return EMPTY_EVAL;
  return {
    score: seat.evalScore,
    name: seat.evalName.trim() ? seat.evalName : '役なし',
    displayScore: seat.evalDisplayScore.trim() ? seat.evalDisplayScore : '0',
    fiveMoji: seat.evalFiveMoji,
    bestReqIds: [],
  };
}

export function normalizeSeatForWrite(seat: RoomSeat): Record<string, unknown> {
  return {
    seatIndex: seat.seatIndex,
    uid: seat.uid,
    displayName: seat.displayName.trim().slice(0, 10) || '旅人',
    avatarCardId: seat.avatarCardId.trim() || 'お_1',
    cpuPlayer: seat.cpuPlayer,
    rating: seat.rating,
    ratingDelta: seat.ratingDelta,
    eliminatedRound: seat.eliminatedRound,
    hp: seat.hp,
    maxHp: seat.maxHp,
    handCount: seat.handCount,
    discard: seat.discard.map((c) => ({ id: c.id, char: c.char, star: c.star })),
    evalName: seat.evalName,
    evalScore: seat.evalScore,
    evalDisplayScore: seat.evalDisplayScore,
    evalFiveMoji: seat.evalFiveMoji,
    revealedHand: seat.revealedHand.map((c) => ({ id: c.id, char: c.char, star: c.star })),
    damageTaken: seat.damageTaken,
    forfeited: seat.forfeited,
  };
}

export function makeDefaultSeat(partial: Partial<RoomSeat> = {}): RoomSeat {
  return {
    seatIndex: partial.seatIndex ?? 0,
    uid: partial.uid ?? '',
    displayName: partial.displayName ?? '',
    avatarCardId: partial.avatarCardId ?? 'お_1',
    cpuPlayer: partial.cpuPlayer ?? false,
    rating: partial.rating ?? INITIAL_RATING,
    ratingDelta: partial.ratingDelta ?? 0,
    eliminatedRound: partial.eliminatedRound ?? 0,
    hp: partial.hp ?? 19,
    maxHp: partial.maxHp ?? 19,
    handCount: partial.handCount ?? 0,
    discard: partial.discard ?? [],
    evalName: partial.evalName ?? '',
    evalScore: partial.evalScore ?? 0,
    evalDisplayScore: partial.evalDisplayScore ?? '0',
    evalFiveMoji: partial.evalFiveMoji ?? false,
    revealedHand: partial.revealedHand ?? [],
    damageTaken: partial.damageTaken ?? 0,
    forfeited: partial.forfeited ?? false,
  };
}

export interface OnlineRoom {
  id: string;
  roomCode: string;
  mode: 'private' | 'random';
  status: 'waiting' | 'playing' | 'finished';
  phase: 'DISCARD' | 'REVEAL' | 'RECYCLE' | 'SHOWDOWN' | 'GAME_OVER';
  hostId: string;
  ratedMatch: boolean;
  memberUids: string[];
  seats: RoomSeat[];
  deckCount: number;
  roundNumber: number;
  initialHp: number;
  phaseTimeoutSec: number;
  winnerName: string;
  winnerUid: string;
  phaseStartedAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface SecretDeckDoc {
  hostId: string;
  deck: CardDto[];
  roundHands: Record<string, CardDto[]>;
}

export interface PrivateHandDoc {
  id: string;
  uid: string;
  hostId: string;
  seatIndex: number;
  roundNumber: number;
  cards: CardDto[];
}

export interface PlayerSubmissionDoc {
  id: string;
  uid: string;
  hostId: string;
  seatIndex: number;
  roundNumber: number;
  phase: 'DISCARD' | 'RECYCLE';
  selectedIndices: number[];
}
