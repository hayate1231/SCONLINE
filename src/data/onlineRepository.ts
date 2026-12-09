import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from '../firebase/client';
import { handleFirestoreError, OperationType } from '../firebase/errors';
import {
  buildDeck,
  CPU_NAMES,
  cpuDecideDiscard,
  cpuDecideRecycle,
  evaluateHand,
  getTargetIndex,
  sortHandByBestReq,
} from '../game/engine';
import {
  computeDeltas,
  EloParticipant,
  INITIAL_RATING,
  MAX_RATING,
  MIN_RATING,
} from '../game/elo';
import { EMPTY_EVAL, HandEval } from '../game/types';
import {
  AnnouncementItem,
  cardFromDto,
  CardDto,
  dtoFromCard,
  makeDefaultSeat,
  normalizeSeatForWrite,
  OnlineRoom,
  parseCardDto,
  PlayerProfile,
  PlayerSubmissionDoc,
  PrivateHandDoc,
  RoomSeat,
  SecretDeckDoc,
} from './onlineModels';

function requireUserId(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Googleサインインが必要です。');
  return uid;
}

function defaultDisplayName(): string {
  const raw = auth.currentUser?.displayName?.trim() ?? '';
  return raw ? raw.slice(0, 10) : '旅人';
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function parseProfile(id: string, data: Record<string, unknown>): PlayerProfile {
  return {
    id,
    uid: typeof data.uid === 'string' ? data.uid : id,
    displayName: typeof data.displayName === 'string' ? data.displayName : '旅人',
    avatarCardId: typeof data.avatarCardId === 'string' && data.avatarCardId ? data.avatarCardId : 'お_1',
    rating: typeof data.rating === 'number' ? data.rating : INITIAL_RATING,
    wins: typeof data.wins === 'number' ? data.wins : 0,
    losses: typeof data.losses === 'number' ? data.losses : 0,
    matchesPlayed: typeof data.matchesPlayed === 'number' ? data.matchesPlayed : 0,
    lastRatedRoomId: typeof data.lastRatedRoomId === 'string' ? data.lastRatedRoomId : '',
    createdAt: data.createdAt instanceof Timestamp ? data.createdAt : null,
    updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt : null,
  };
}

function parseSeat(raw: unknown): RoomSeat {
  if (!raw || typeof raw !== 'object') return makeDefaultSeat();
  const s = raw as Record<string, unknown>;
  return makeDefaultSeat({
    seatIndex: typeof s.seatIndex === 'number' ? s.seatIndex : 0,
    uid: typeof s.uid === 'string' ? s.uid : '',
    displayName: typeof s.displayName === 'string' ? s.displayName : '',
    avatarCardId: typeof s.avatarCardId === 'string' ? s.avatarCardId : 'お_1',
    cpuPlayer: Boolean(s.cpuPlayer),
    rating: typeof s.rating === 'number' ? s.rating : INITIAL_RATING,
    ratingDelta: typeof s.ratingDelta === 'number' ? s.ratingDelta : 0,
    eliminatedRound: typeof s.eliminatedRound === 'number' ? s.eliminatedRound : 0,
    hp: typeof s.hp === 'number' ? s.hp : 19,
    maxHp: typeof s.maxHp === 'number' ? s.maxHp : 19,
    handCount: typeof s.handCount === 'number' ? s.handCount : 0,
    discard: Array.isArray(s.discard) ? s.discard.map(parseCardDto) : [],
    evalName: typeof s.evalName === 'string' ? s.evalName : '',
    evalScore: typeof s.evalScore === 'number' ? s.evalScore : 0,
    evalDisplayScore: typeof s.evalDisplayScore === 'string' ? s.evalDisplayScore : '0',
    evalFiveMoji: Boolean(s.evalFiveMoji),
    revealedHand: Array.isArray(s.revealedHand) ? s.revealedHand.map(parseCardDto) : [],
    damageTaken: typeof s.damageTaken === 'number' ? s.damageTaken : 0,
    forfeited: Boolean(s.forfeited),
  });
}

function parseRoom(id: string, data: Record<string, unknown>): OnlineRoom {
  return {
    id,
    roomCode: typeof data.roomCode === 'string' ? data.roomCode : id,
    mode: data.mode === 'random' ? 'random' : 'private',
    status: data.status === 'playing' || data.status === 'finished' ? data.status : 'waiting',
    phase:
      data.phase === 'REVEAL' ||
      data.phase === 'RECYCLE' ||
      data.phase === 'SHOWDOWN' ||
      data.phase === 'GAME_OVER'
        ? data.phase
        : 'DISCARD',
    hostId: typeof data.hostId === 'string' ? data.hostId : '',
    ratedMatch: Boolean(data.ratedMatch),
    memberUids: Array.isArray(data.memberUids)
      ? data.memberUids.filter((u): u is string => typeof u === 'string')
      : [],
    seats: Array.isArray(data.seats) ? data.seats.map(parseSeat) : [],
    deckCount: typeof data.deckCount === 'number' ? data.deckCount : 54,
    roundNumber: typeof data.roundNumber === 'number' ? data.roundNumber : 0,
    initialHp: typeof data.initialHp === 'number' ? data.initialHp : 19,
    phaseTimeoutSec: typeof data.phaseTimeoutSec === 'number' ? data.phaseTimeoutSec : 24,
    winnerName: typeof data.winnerName === 'string' ? data.winnerName : '',
    winnerUid: typeof data.winnerUid === 'string' ? data.winnerUid : '',
    phaseStartedAt: data.phaseStartedAt instanceof Timestamp ? data.phaseStartedAt : null,
    createdAt: data.createdAt instanceof Timestamp ? data.createdAt : null,
    updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt : null,
  };
}

function parseSecretDeck(data: Record<string, unknown>): SecretDeckDoc {
  const hostId = typeof data.hostId === 'string' ? data.hostId : '';
  const deck = Array.isArray(data.deck) ? data.deck.map(parseCardDto) : [];
  const rawHands = (data.roundHands && typeof data.roundHands === 'object'
    ? data.roundHands
    : {}) as Record<string, unknown>;
  const roundHands: Record<string, CardDto[]> = {};
  for (const [key, value] of Object.entries(rawHands)) {
    roundHands[key] = Array.isArray(value) ? value.map(parseCardDto) : [];
  }
  return { hostId, deck, roundHands };
}

function invokeErrorLogger(err: unknown, op: OperationType, path: string, onError?: (err: Error) => void) {
  try {
    handleFirestoreError(err, op, path);
  } catch (wrapped) {
    if (onError) {
      onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
    }
  }
}

export function observeRoom(
  roomId: string,
  onData: (room: OnlineRoom | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  requireUserId();
  const path = `rooms/${roomId}`;
  return onSnapshot(
    doc(db, 'rooms', roomId),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
      } else {
        onData(parseRoom(snapshot.id, snapshot.data({ serverTimestamps: 'estimate' })));
      }
    },
    (error) => invokeErrorLogger(error, OperationType.GET, path, onError)
  );
}

export function observeMyHand(
  roomId: string,
  onData: (hand: PrivateHandDoc | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const uid = requireUserId();
  const path = `rooms/${roomId}/hands/${uid}`;
  return onSnapshot(
    doc(db, 'rooms', roomId, 'hands', uid),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
      } else {
        const d = snapshot.data();
        onData({
          id: snapshot.id,
          uid: typeof d.uid === 'string' ? d.uid : uid,
          hostId: typeof d.hostId === 'string' ? d.hostId : '',
          seatIndex: typeof d.seatIndex === 'number' ? d.seatIndex : 0,
          roundNumber: typeof d.roundNumber === 'number' ? d.roundNumber : 0,
          cards: Array.isArray(d.cards) ? d.cards.map(parseCardDto) : [],
        });
      }
    },
    (error) => invokeErrorLogger(error, OperationType.GET, path, onError)
  );
}

export function observePhaseSubmissions(
  roomId: string,
  hostId: string,
  roundNumber: number,
  phase: string,
  onData: (subs: PlayerSubmissionDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const uid = requireUserId();
  if (uid !== hostId) {
    onData([]);
    return () => {};
  }
  const path = `rooms/${roomId}/submissions`;
  const q = query(collection(db, 'rooms', roomId, 'submissions'), where('hostId', '==', hostId));
  return onSnapshot(
    q,
    (snap) => {
      const subs: PlayerSubmissionDoc[] = snap.docs
        .map((d) => {
          const raw = d.data();
          return {
            id: d.id,
            uid: typeof raw.uid === 'string' ? raw.uid : '',
            hostId: typeof raw.hostId === 'string' ? raw.hostId : '',
            seatIndex: typeof raw.seatIndex === 'number' ? raw.seatIndex : 0,
            roundNumber: typeof raw.roundNumber === 'number' ? raw.roundNumber : 1,
            phase: raw.phase === 'RECYCLE' ? ('RECYCLE' as const) : ('DISCARD' as const),
            selectedIndices: Array.isArray(raw.selectedIndices)
              ? raw.selectedIndices.filter((n): n is number => typeof n === 'number')
              : [],
          };
        })
        .filter((s) => s.roundNumber === roundNumber && s.phase === phase);
      onData(subs);
    },
    (error) => invokeErrorLogger(error, OperationType.LIST, path, onError)
  );
}

export async function ensurePlayerProfile(
  preferredName?: string,
  preferredAvatarCardId?: string
): Promise<PlayerProfile> {
  const uid = requireUserId();
  const path = `player_profiles/${uid}`;
  try {
    const cleanedPreferred =
      preferredName && preferredName.trim() && preferredName.trim() !== '旅人'
        ? preferredName.trim().slice(0, 10)
        : null;
    const fallbackName = cleanedPreferred ?? defaultDisplayName();
    const cleanedCard =
      preferredAvatarCardId && preferredAvatarCardId.trim()
        ? preferredAvatarCardId.trim().slice(0, 32)
        : 'お_1';
    const ref = doc(db, 'player_profiles', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        displayName: fallbackName,
        avatarCardId: cleanedCard,
        rating: INITIAL_RATING,
        wins: 0,
        losses: 0,
        matchesPlayed: 0,
        lastRatedRoomId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        id: uid,
        uid,
        displayName: fallbackName,
        avatarCardId: cleanedCard,
        rating: INITIAL_RATING,
        wins: 0,
        losses: 0,
        matchesPlayed: 0,
        lastRatedRoomId: '',
      };
    } else {
      const data = snap.data({ serverTimestamps: 'estimate' });
      const profile = parseProfile(snap.id, data);
      const resolvedName = cleanedPreferred ?? (profile.displayName.trim().slice(0, 10) || fallbackName);
      const resolvedCard =
        (preferredAvatarCardId?.trim().slice(0, 32) || profile.avatarCardId || 'お_1');
      const needsUpdate =
        resolvedName !== profile.displayName ||
        resolvedCard !== profile.avatarCardId ||
        data.avatarCardId == null;
      if (needsUpdate) {
        await updateDoc(ref, {
          displayName: resolvedName,
          avatarCardId: resolvedCard,
          updatedAt: serverTimestamp(),
        });
        return { ...profile, displayName: resolvedName, avatarCardId: resolvedCard };
      }
      return profile;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateMyProfile(
  displayName: string,
  avatarCardId: string
): Promise<PlayerProfile> {
  const uid = requireUserId();
  const path = `player_profiles/${uid}`;
  const cleanedName = displayName.trim().slice(0, 10) || '旅人';
  const cleanedCard = avatarCardId.trim().slice(0, 32) || 'お_1';
  try {
    const current = await ensurePlayerProfile(cleanedName, cleanedCard);
    if (current.displayName !== cleanedName || current.avatarCardId !== cleanedCard) {
      await updateDoc(doc(db, 'player_profiles', uid), {
        displayName: cleanedName,
        avatarCardId: cleanedCard,
        updatedAt: serverTimestamp(),
      });
    }
    return { ...current, displayName: cleanedName, avatarCardId: cleanedCard };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function observeMyProfile(
  onData: (profile: PlayerProfile | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const uid = requireUserId();
  const path = `player_profiles/${uid}`;
  return onSnapshot(
    doc(db, 'player_profiles', uid),
    (snap) => {
      if (!snap.exists()) onData(null);
      else onData(parseProfile(snap.id, snap.data({ serverTimestamps: 'estimate' })));
    },
    (error) => invokeErrorLogger(error, OperationType.GET, path, onError)
  );
}

export function observeLeaderboard(
  onData: (profiles: PlayerProfile[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  requireUserId();
  const path = 'player_profiles';
  const q = query(
    collection(db, 'player_profiles'),
    where('rating', '>=', MIN_RATING),
    orderBy('rating', 'desc'),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => parseProfile(d.id, d.data({ serverTimestamps: 'estimate' }))));
    },
    (error) => invokeErrorLogger(error, OperationType.LIST, path, onError)
  );
}

export function observeAnnouncements(
  onData: (items: AnnouncementItem[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  requireUserId();
  const path = 'announcements';
  const q = query(collection(db, 'announcements'), where('active', '==', true), limit(20));
  return onSnapshot(
    q,
    (snap) => {
      const items: AnnouncementItem[] = snap.docs
        .map((d) => {
          const data = d.data({ serverTimestamps: 'estimate' });
          return {
            id: d.id,
            title: typeof data.title === 'string' ? data.title : '',
            body: typeof data.body === 'string' ? data.body : '',
            category: typeof data.category === 'string' ? data.category : '案内',
            publishedLabel: typeof data.publishedLabel === 'string' ? data.publishedLabel : '',
            priority: typeof data.priority === 'number' ? data.priority : 0,
            active: Boolean(data.active),
            publishedAt: data.publishedAt instanceof Timestamp ? data.publishedAt : null,
          };
        })
        .sort((a, b) => b.priority - a.priority);
      onData(items);
    },
    (error) => invokeErrorLogger(error, OperationType.LIST, path, onError)
  );
}

export function observeMyWaitingRooms(
  onData: (rooms: OnlineRoom[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const uid = requireUserId();
  const path = 'rooms';
  const q = query(collection(db, 'rooms'), where('memberUids', 'array-contains', uid));
  return onSnapshot(
    q,
    (snap) => {
      const rooms = snap.docs
        .map((d) => parseRoom(d.id, d.data({ serverTimestamps: 'estimate' })))
        .filter((r) => r.status === 'waiting' || r.status === 'playing');
      onData(rooms);
    },
    (error) => invokeErrorLogger(error, OperationType.LIST, path, onError)
  );
}

export async function applyRoomRatingToMyProfile(room: OnlineRoom): Promise<number | null> {
  if (room.status !== 'finished' || !room.ratedMatch) return null;
  const uid = auth.currentUser?.uid;
  if (!uid || !room.memberUids.includes(uid)) return null;
  const humanSeats = room.seats.filter((s) => !s.cpuPlayer);
  if (humanSeats.length < 2) return null;

  const path = `player_profiles/${uid}`;
  try {
    const ensured = await ensurePlayerProfile();
    if (ensured.lastRatedRoomId === room.roomCode) return null;
    const profileRef = doc(db, 'player_profiles', uid);
    const roomRef = doc(db, 'rooms', room.roomCode);

    return await runTransaction(db, async (tx) => {
      const [profileSnap, roomSnap] = await Promise.all([tx.get(profileRef), tx.get(roomRef)]);
      if (!profileSnap.exists() || !roomSnap.exists()) return null;
      const profile = parseProfile(profileSnap.id, profileSnap.data());
      const latestRoom = parseRoom(roomSnap.id, roomSnap.data());

      if (latestRoom.status !== 'finished' || !latestRoom.ratedMatch) return null;
      if (!latestRoom.memberUids.includes(uid)) return null;
      if (profile.lastRatedRoomId === latestRoom.roomCode) return null;

      const participants: EloParticipant[] = latestRoom.seats
        .filter((s) => !s.cpuPlayer)
        .map((s) => ({
          uid: s.uid,
          rating: s.rating,
          isWinner: s.uid === latestRoom.winnerUid,
          eliminatedRound: s.eliminatedRound,
          finalHp: s.hp,
          forfeited: s.forfeited,
        }));
      const deltas = computeDeltas(participants);
      const rawDelta = deltas[uid] ?? 0;
      const delta = Math.max(-64, Math.min(64, rawDelta));
      const newRating = Math.min(MAX_RATING, Math.max(MIN_RATING, profile.rating + delta));
      const isWin = latestRoom.winnerUid === uid;

      const keptName = profile.displayName.trim().slice(0, 10) || defaultDisplayName();
      const keptCard = profile.avatarCardId || 'お_1';

      tx.update(profileRef, {
        displayName: keptName,
        avatarCardId: keptCard,
        rating: newRating,
        wins: profile.wins + (isWin ? 1 : 0),
        losses: profile.losses + (isWin ? 0 : 1),
        matchesPlayed: profile.matchesPlayed + 1,
        lastRatedRoomId: latestRoom.roomCode,
        updatedAt: serverTimestamp(),
      });
      return newRating;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createRoom(
  mode: 'private' | 'random',
  initialHp: number,
  phaseTimeoutSec = 24
): Promise<string> {
  let docPath = 'rooms';
  try {
    const uid = requireUserId();
    const validMode = mode === 'random' ? 'random' : 'private';
    const boundedHp = Math.min(100, Math.max(1, initialHp));
    const boundedTimeout = Math.min(120, Math.max(10, phaseTimeoutSec));
    const profile = await ensurePlayerProfile();
    const name = profile.displayName.trim().slice(0, 10) || defaultDisplayName();
    const avatarCardId = profile.avatarCardId || 'お_1';
    const myRating = profile.rating ?? INITIAL_RATING;

    let selectedCode = generateRoomCode();
    for (let i = 0; i < 5; i++) {
      try {
        const exists = (await getDoc(doc(db, 'rooms', selectedCode))).exists();
        if (!exists) break;
      } catch {
        // try next code
      }
      selectedCode = generateRoomCode();
    }

    const roomRef = doc(db, 'rooms', selectedCode);
    docPath = roomRef.path;
    const hostSeat = makeDefaultSeat({
      seatIndex: 0,
      uid,
      displayName: name,
      avatarCardId,
      cpuPlayer: false,
      rating: myRating,
      hp: boundedHp,
      maxHp: boundedHp,
    });

    await setDoc(roomRef, {
      roomCode: selectedCode,
      mode: validMode,
      status: 'waiting',
      phase: 'DISCARD',
      hostId: uid,
      ratedMatch: true,
      memberUids: [uid],
      seats: [normalizeSeatForWrite(hostSeat)],
      deckCount: 54,
      roundNumber: 0,
      initialHp: boundedHp,
      phaseTimeoutSec: boundedTimeout,
      winnerName: '',
      winnerUid: '',
      phaseStartedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return selectedCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function joinRoomByCode(rawCode: string): Promise<string> {
  const code = rawCode.trim().toUpperCase();
  const path = `rooms/${code}`;
  try {
    const uid = requireUserId();
    if (!/^[A-Z0-9_-]{4,12}$/.test(code)) {
      throw new Error('合言葉は4〜12文字の半角英数字で入力してください。');
    }
    const profile = await ensurePlayerProfile();
    const displayName = profile.displayName.trim().slice(0, 10) || defaultDisplayName();
    const avatarCardId = profile.avatarCardId || 'お_1';
    const myRating = profile.rating ?? INITIAL_RATING;
    const roomRef = doc(db, 'rooms', code);

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) {
        throw new Error('ルームが見つかりませんでした。');
      }
      const room = parseRoom(snap.id, snap.data());
      if (room.memberUids.includes(uid)) return;
      if (room.status !== 'waiting') {
        throw new Error('このルームはすでに対戦が開始されているか終了しています。');
      }
      if (room.seats.length >= 4) {
        throw new Error('このルームは満員（最大4人）です。');
      }

      const newSeat = makeDefaultSeat({
        seatIndex: room.seats.length,
        uid,
        displayName,
        avatarCardId,
        cpuPlayer: false,
        rating: myRating,
        hp: room.initialHp,
        maxHp: room.initialHp,
      });
      const updatedMembers = [...room.memberUids, uid];
      const updatedSeats = [...room.seats, newSeat].map((s, idx) =>
        normalizeSeatForWrite({ ...s, seatIndex: idx })
      );
      tx.update(roomRef, {
        memberUids: updatedMembers,
        seats: updatedSeats,
        updatedAt: serverTimestamp(),
      });
    });
    return code;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function findOrCreateRandomMatch(initialHp: number, phaseTimeoutSec = 24): Promise<string> {
  const listPath = 'rooms';
  try {
    const uid = requireUserId();
    const q = query(
      collection(db, 'rooms'),
      where('status', '==', 'waiting'),
      where('mode', '==', 'random'),
      limit(10)
    );
    const snap = await getDocs(q);
    const candidates = snap.docs.map((d) => parseRoom(d.id, d.data()));
    const openRoom =
      candidates.find((r) => r.memberUids.includes(uid)) ??
      candidates.find((r) => r.seats.length < 4);
    if (openRoom) {
      try {
        return await joinRoomByCode(openRoom.roomCode);
      } catch {
        // room may have filled concurrently; fall through to create
      }
    }
    return await createRoom('random', initialHp, phaseTimeoutSec);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, listPath);
  }
}

export async function hostAddCpu(room: OnlineRoom): Promise<void> {
  const path = `rooms/${room.roomCode}`;
  try {
    const uid = requireUserId();
    if (uid !== room.hostId) throw new Error('ホストのみ操作できます。');
    if (room.status !== 'waiting') throw new Error('待機中のみCPUを追加できます。');
    if (room.seats.length >= 4) throw new Error('最大4人までです。');

    const existingNames = new Set(room.seats.map((s) => s.displayName));
    const nextCpuName = CPU_NAMES.find((n) => !existingNames.has(n)) ?? `鬼${room.seats.length}`;
    const cpuSeat = makeDefaultSeat({
      seatIndex: room.seats.length,
      uid: `cpu_${room.seats.length}_${Date.now() % 1000}`,
      displayName: nextCpuName,
      cpuPlayer: true,
      rating: 0,
      hp: room.initialHp,
      maxHp: room.initialHp,
    });
    const updatedSeats = [...room.seats, cpuSeat].map((s, idx) =>
      normalizeSeatForWrite({ ...s, seatIndex: idx })
    );
    await updateDoc(doc(db, 'rooms', room.roomCode), {
      ratedMatch: false,
      seats: updatedSeats,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function hostRemoveCpu(room: OnlineRoom, seatIndex: number): Promise<void> {
  const path = `rooms/${room.roomCode}`;
  try {
    const uid = requireUserId();
    if (uid !== room.hostId) throw new Error('ホストのみ操作できます。');
    if (room.status !== 'waiting') throw new Error('待機中のみCPUを削除できます。');
    const target = room.seats[seatIndex];
    if (!target) throw new Error('座席が見つかりません');
    if (!target.cpuPlayer) throw new Error('CPU座席のみ削除できます。');

    const remaining = room.seats
      .filter((_, idx) => idx !== seatIndex)
      .map((s, idx) => ({ ...s, seatIndex: idx }));
    const anyCpu = remaining.some((s) => s.cpuPlayer);
    await updateDoc(doc(db, 'rooms', room.roomCode), {
      ratedMatch: !anyCpu,
      seats: remaining.map(normalizeSeatForWrite),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function leaveWaitingRoom(room: OnlineRoom): Promise<void> {
  const path = `rooms/${room.roomCode}`;
  try {
    const uid = requireUserId();
    const roomRef = doc(db, 'rooms', room.roomCode);
    if (uid === room.hostId) {
      await updateDoc(roomRef, {
        status: 'finished',
        phase: 'GAME_OVER',
        winnerName: 'ルームが解散されました',
        winnerUid: '',
        updatedAt: serverTimestamp(),
      });
    } else {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(roomRef);
        if (!snap.exists()) return;
        const current = parseRoom(snap.id, snap.data());
        if (current.status !== 'waiting' || !current.memberUids.includes(uid)) return;
        const newMembers = current.memberUids.filter((m) => m !== uid);
        const newSeats = current.seats
          .filter((s) => s.uid !== uid)
          .map((s, idx) => normalizeSeatForWrite({ ...s, seatIndex: idx }));
        tx.update(roomRef, {
          memberUids: newMembers,
          seats: newSeats,
          updatedAt: serverTimestamp(),
        });
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function dealRoundAndWrite(
  room: OnlineRoom,
  nextRoundNumber: number,
  isInitialStart: boolean
): Promise<void> {
  const uid = requireUserId();
  const roomRef = doc(db, 'rooms', room.roomCode);
  const deck = buildDeck().map(dtoFromCard);

  const roundHands: Record<string, CardDto[]> = {};
  const updatedSeats = room.seats.map((seat) => {
    const alive = seat.hp > 0 && !seat.forfeited;
    const dealt: CardDto[] = [];
    if (alive) {
      for (let i = 0; i < 5; i++) {
        const card = deck.pop();
        if (card) dealt.push(card);
      }
    }
    roundHands[String(seat.seatIndex)] = dealt;
    return {
      ...seat,
      handCount: dealt.length,
      discard: [],
      evalName: '',
      evalScore: 0,
      evalDisplayScore: '0',
      evalFiveMoji: false,
      revealedHand: [],
      damageTaken: 0,
    };
  });

  const batch = writeBatch(db);
  const secretRef = doc(db, 'rooms', room.roomCode, 'secret', 'deck');
  const mappedRoundHands = Object.fromEntries(
    Object.entries(roundHands).map(([k, list]) => [
      k,
      list.map((c) => ({ id: c.id, char: c.char, star: c.star })),
    ])
  );
  const serializedDeck = deck.map((c) => ({ id: c.id, char: c.char, star: c.star }));

  if (isInitialStart) {
    batch.set(secretRef, {
      hostId: uid,
      deck: serializedDeck,
      roundHands: mappedRoundHands,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(secretRef, {
      deck: serializedDeck,
      roundHands: mappedRoundHands,
      updatedAt: serverTimestamp(),
    });
  }

  for (const seat of updatedSeats) {
    if (!seat.cpuPlayer && seat.uid) {
      const handRef = doc(db, 'rooms', room.roomCode, 'hands', seat.uid);
      const cards = (roundHands[String(seat.seatIndex)] ?? []).map((c) => ({
        id: c.id,
        char: c.char,
        star: c.star,
      }));
      if (isInitialStart) {
        batch.set(handRef, {
          uid: seat.uid,
          hostId: uid,
          seatIndex: seat.seatIndex,
          roundNumber: nextRoundNumber,
          cards,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.update(handRef, {
          seatIndex: seat.seatIndex,
          roundNumber: nextRoundNumber,
          cards,
          updatedAt: serverTimestamp(),
        });
      }
    }
  }

  batch.update(roomRef, {
    status: 'playing',
    phase: 'DISCARD',
    roundNumber: nextRoundNumber,
    deckCount: deck.length,
    seats: updatedSeats.map(normalizeSeatForWrite),
    phaseStartedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function hostStartMatch(room: OnlineRoom): Promise<void> {
  const path = `rooms/${room.roomCode}`;
  try {
    const uid = requireUserId();
    if (uid !== room.hostId) throw new Error('ホストのみゲームを開始できます。');
    if (room.status !== 'waiting') throw new Error('すでに開始されています。');
    if (room.seats.length < 2) throw new Error('開始には2人以上（またはCPU追加）が必要です。');
    await dealRoundAndWrite(room, 1, true);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function submitSelection(
  roomId: string,
  hostId: string,
  seatIndex: number,
  roundNumber: number,
  phase: 'DISCARD' | 'RECYCLE',
  selectedIndices: number[]
): Promise<void> {
  const uid = requireUserId();
  const submissionId = `${roundNumber}_${phase}_${uid}`;
  const path = `rooms/${roomId}/submissions/${submissionId}`;
  try {
    const boundedIndices = Array.from(new Set(selectedIndices))
      .filter((i) => i >= 0 && i <= 4)
      .slice(0, 5);
    const subRef = doc(db, 'rooms', roomId, 'submissions', submissionId);
    const existing = await getDoc(subRef);
    if (existing.exists()) {
      await updateDoc(subRef, {
        selectedIndices: boundedIndices,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(subRef, {
        uid,
        hostId,
        seatIndex,
        roundNumber,
        phase,
        selectedIndices: boundedIndices,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function hostProcessDiscardPhase(
  room: OnlineRoom,
  submissions: PlayerSubmissionDoc[]
): Promise<void> {
  const path = `rooms/${room.roomCode}`;
  try {
    const uid = requireUserId();
    if (uid !== room.hostId || room.status !== 'playing' || room.phase !== 'DISCARD') return;
    const roomRef = doc(db, 'rooms', room.roomCode);
    const secretSnap = await getDoc(doc(db, 'rooms', room.roomCode, 'secret', 'deck'));
    if (!secretSnap.exists()) throw new Error('山札データが見つかりません');
    const secret = parseSecretDeck(secretSnap.data());

    const subByUid = new Map(submissions.map((s) => [s.uid, s]));
    const newRoundHands: Record<string, CardDto[]> = { ...secret.roundHands };
    const updatedSeats = room.seats.map((seat) => {
      if (seat.hp <= 0 || seat.forfeited) return seat;
      const currentDtos = newRoundHands[String(seat.seatIndex)] ?? [];
      const currentCards = currentDtos.map(cardFromDto);
      const discardIndices = seat.cpuPlayer
        ? cpuDecideDiscard(currentCards)
        : Array.from(
            new Set(
              (subByUid.get(seat.uid)?.selectedIndices ?? []).filter(
                (i) => i >= 0 && i < currentCards.length
              )
            )
          );
      const discardSet = new Set(discardIndices);
      const kept = currentDtos.filter((_, idx) => !discardSet.has(idx));
      const discarded = currentDtos.filter((_, idx) => discardSet.has(idx));
      newRoundHands[String(seat.seatIndex)] = kept;
      return {
        ...seat,
        handCount: kept.length,
        discard: discarded,
      };
    });

    const batch = writeBatch(db);
    batch.update(doc(db, 'rooms', room.roomCode, 'secret', 'deck'), {
      roundHands: Object.fromEntries(
        Object.entries(newRoundHands).map(([k, list]) => [
          k,
          list.map((c) => ({ id: c.id, char: c.char, star: c.star })),
        ])
      ),
      updatedAt: serverTimestamp(),
    });
    for (const seat of updatedSeats) {
      if (!seat.cpuPlayer && seat.uid) {
        const keptCards = (newRoundHands[String(seat.seatIndex)] ?? []).map((c) => ({
          id: c.id,
          char: c.char,
          star: c.star,
        }));
        batch.update(doc(db, 'rooms', room.roomCode, 'hands', seat.uid), {
          seatIndex: seat.seatIndex,
          roundNumber: room.roundNumber,
          cards: keptCards,
          updatedAt: serverTimestamp(),
        });
      }
    }
    batch.update(roomRef, {
      phase: 'REVEAL',
      seats: updatedSeats.map(normalizeSeatForWrite),
      phaseStartedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function hostAdvanceRevealToRecycle(room: OnlineRoom): Promise<void> {
  const path = `rooms/${room.roomCode}`;
  try {
    const uid = requireUserId();
    if (uid !== room.hostId || room.status !== 'playing' || room.phase !== 'REVEAL') return;
    await updateDoc(doc(db, 'rooms', room.roomCode), {
      phase: 'RECYCLE',
      phaseStartedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function hostProcessRecyclePhase(
  room: OnlineRoom,
  submissions: PlayerSubmissionDoc[]
): Promise<void> {
  const path = `rooms/${room.roomCode}`;
  try {
    const uid = requireUserId();
    if (uid !== room.hostId || room.status !== 'playing' || room.phase !== 'RECYCLE') return;
    const roomRef = doc(db, 'rooms', room.roomCode);
    const secretSnap = await getDoc(doc(db, 'rooms', room.roomCode, 'secret', 'deck'));
    if (!secretSnap.exists()) throw new Error('山札データが見つかりません');
    const secret = parseSecretDeck(secretSnap.data());

    const deck = [...secret.deck];
    const newRoundHands: Record<string, CardDto[]> = Object.fromEntries(
      Object.entries(secret.roundHands).map(([k, v]) => [k, [...v]])
    );
    const mutableDiscards = room.seats.map((s) => [...s.discard]);
    const subByUid = new Map(submissions.map((s) => [s.uid, s]));

    // 1. Recycle from left neighbor
    for (const seat of room.seats) {
      if (seat.hp <= 0 || seat.forfeited) continue;
      const handDtos = newRoundHands[String(seat.seatIndex)] ?? [];
      const maxPick = Math.max(0, 5 - handDtos.length);
      if (maxPick === 0) continue;

      const targetIdx = getTargetIndex(
        seat.seatIndex,
        (idx) => {
          const t = room.seats[idx];
          return Boolean(t && t.hp > 0 && !t.forfeited);
        },
        room.seats.length
      );
      const targetDiscard = mutableDiscards[targetIdx];
      const pickIndices = seat.cpuPlayer
        ? cpuDecideRecycle(
            seat.displayName,
            handDtos.map(cardFromDto),
            targetDiscard.map(cardFromDto)
          )
        : Array.from(
            new Set(
              (subByUid.get(seat.uid)?.selectedIndices ?? []).filter(
                (i) => i >= 0 && i < targetDiscard.length
              )
            )
          ).slice(0, maxPick);

      const sortedDesc = [...pickIndices].sort((a, b) => b - a);
      for (const idx of sortedDesc) {
        if (idx >= 0 && idx < targetDiscard.length && handDtos.length < 5) {
          handDtos.push(targetDiscard.splice(idx, 1)[0]);
        }
      }
      newRoundHands[String(seat.seatIndex)] = handDtos;
    }

    // 2. Draw up to 5 cards and sort by best role
    for (const seat of room.seats) {
      if (seat.hp <= 0 || seat.forfeited) continue;
      const handDtos = newRoundHands[String(seat.seatIndex)] ?? [];
      while (handDtos.length < 5 && deck.length > 0) {
        const drawn = deck.pop();
        if (drawn) handDtos.push(drawn);
      }
      const cards = handDtos.map(cardFromDto);
      const evalRes = evaluateHand(cards);
      newRoundHands[String(seat.seatIndex)] = sortHandByBestReq(cards, evalRes).map(dtoFromCard);
    }

    // 3. Evaluate & apply damage
    const evalsBySeat = new Map<number, HandEval>();
    for (const seat of room.seats) {
      if (seat.hp > 0 && !seat.forfeited) {
        const cards = (newRoundHands[String(seat.seatIndex)] ?? []).map(cardFromDto);
        evalsBySeat.set(seat.seatIndex, evaluateHand(cards));
      }
    }
    const maxScore = Math.max(0, ...Array.from(evalsBySeat.values()).map((e) => e.score));

    const updatedSeats = room.seats.map((seat) => {
      if (seat.hp <= 0 || seat.forfeited) {
        return {
          ...seat,
          discard: mutableDiscards[seat.seatIndex],
          evalName: '脱落',
          evalScore: -1,
          evalDisplayScore: '0',
          evalFiveMoji: false,
          revealedHand: [],
          damageTaken: 0,
        };
      }
      const evalRes = evalsBySeat.get(seat.seatIndex) ?? EMPTY_EVAL;
      const dmg = Math.max(0, maxScore - evalRes.score);
      const newHp = seat.hp - dmg;
      const handDtos = newRoundHands[String(seat.seatIndex)] ?? [];
      return {
        ...seat,
        hp: newHp,
        eliminatedRound:
          newHp <= 0 && seat.eliminatedRound === 0 ? room.roundNumber : seat.eliminatedRound,
        handCount: handDtos.length,
        discard: mutableDiscards[seat.seatIndex],
        evalName: evalRes.name,
        evalScore: evalRes.score,
        evalDisplayScore: evalRes.displayScore,
        evalFiveMoji: evalRes.fiveMoji,
        revealedHand: handDtos,
        damageTaken: dmg,
      };
    });

    const batch = writeBatch(db);
    batch.update(doc(db, 'rooms', room.roomCode, 'secret', 'deck'), {
      deck: deck.map((c) => ({ id: c.id, char: c.char, star: c.star })),
      roundHands: Object.fromEntries(
        Object.entries(newRoundHands).map(([k, list]) => [
          k,
          list.map((c) => ({ id: c.id, char: c.char, star: c.star })),
        ])
      ),
      updatedAt: serverTimestamp(),
    });
    for (const seat of updatedSeats) {
      if (!seat.cpuPlayer && seat.uid) {
        const cards = (newRoundHands[String(seat.seatIndex)] ?? []).map((c) => ({
          id: c.id,
          char: c.char,
          star: c.star,
        }));
        batch.update(doc(db, 'rooms', room.roomCode, 'hands', seat.uid), {
          seatIndex: seat.seatIndex,
          roundNumber: room.roundNumber,
          cards,
          updatedAt: serverTimestamp(),
        });
      }
    }
    batch.update(roomRef, {
      phase: 'SHOWDOWN',
      deckCount: deck.length,
      seats: updatedSeats.map(normalizeSeatForWrite),
      phaseStartedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function applyEloDeltasToSeats(room: OnlineRoom, winnerUid: string): RoomSeat[] {
  if (!room.ratedMatch) return room.seats;
  const humanParticipants: EloParticipant[] = room.seats
    .filter((s) => !s.cpuPlayer)
    .map((s) => ({
      uid: s.uid,
      rating: s.rating,
      isWinner: s.uid === winnerUid,
      eliminatedRound: s.eliminatedRound,
      finalHp: s.hp,
      forfeited: s.forfeited,
    }));
  if (humanParticipants.length < 2) return room.seats;
  const deltas = computeDeltas(humanParticipants);
  return room.seats.map((seat) =>
    seat.cpuPlayer ? seat : { ...seat, ratingDelta: deltas[seat.uid] ?? 0 }
  );
}

export async function hostAdvanceAfterShowdown(room: OnlineRoom): Promise<void> {
  const path = `rooms/${room.roomCode}`;
  try {
    const uid = requireUserId();
    if (uid !== room.hostId || room.status !== 'playing' || room.phase !== 'SHOWDOWN') return;
    const aliveSeats = room.seats.filter((s) => s.hp > 0 && !s.forfeited);
    if (aliveSeats.length <= 1) {
      const winner = aliveSeats[0];
      const winnerUid = winner?.uid ?? '';
      const finalSeats = applyEloDeltasToSeats(room, winnerUid);
      await updateDoc(doc(db, 'rooms', room.roomCode), {
        status: 'finished',
        phase: 'GAME_OVER',
        winnerName: winner?.displayName ?? '引き分け',
        winnerUid,
        seats: finalSeats.map(normalizeSeatForWrite),
        phaseStartedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await dealRoundAndWrite(room, room.roundNumber + 1, false);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function hostFinishWithWinner(room: OnlineRoom): Promise<void> {
  const path = `rooms/${room.roomCode}`;
  try {
    const uid = requireUserId();
    if (uid !== room.hostId || room.status !== 'playing') return;
    const aliveSeats = room.seats.filter((s) => s.hp > 0 && !s.forfeited);
    const nonForfeited = room.seats.filter((s) => !s.forfeited);
    const winner =
      aliveSeats[0] ??
      nonForfeited.reduce<RoomSeat | undefined>(
        (best, cur) => (!best || cur.hp > best.hp ? cur : best),
        undefined
      );
    const winnerUid = winner?.uid ?? '';
    const finalSeats = applyEloDeltasToSeats(room, winnerUid);
    await updateDoc(doc(db, 'rooms', room.roomCode), {
      status: 'finished',
      phase: 'GAME_OVER',
      winnerName: winner?.displayName ?? '引き分け',
      winnerUid,
      seats: finalSeats.map(normalizeSeatForWrite),
      phaseStartedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function forfeitOrCloseMatch(room: OnlineRoom): Promise<void> {
  const path = `rooms/${room.roomCode}`;
  try {
    const uid = requireUserId();
    const roomRef = doc(db, 'rooms', room.roomCode);
    if (room.status === 'finished') return;
    if (uid === room.hostId) {
      const updatedSeats = room.seats.map((seat) =>
        seat.uid === uid && seat.hp > 0 && !seat.forfeited
          ? {
              ...seat,
              forfeited: true,
              hp: 0,
              eliminatedRound:
                seat.eliminatedRound === 0 ? Math.max(1, room.roundNumber) : seat.eliminatedRound,
            }
          : seat
      );
      const remaining = updatedSeats.filter((s) => s.uid !== uid && s.hp > 0 && !s.forfeited);
      const remainingWinner = remaining.reduce<RoomSeat | undefined>(
        (best, cur) => (!best || cur.hp > best.hp ? cur : best),
        undefined
      );
      const winnerUid = remainingWinner?.uid ?? '';
      const finalSeats = applyEloDeltasToSeats({ ...room, seats: updatedSeats }, winnerUid);
      await updateDoc(roomRef, {
        status: 'finished',
        phase: 'GAME_OVER',
        winnerName: remainingWinner?.displayName ?? 'ホスト退出により終了',
        winnerUid,
        seats: finalSeats.map(normalizeSeatForWrite),
        phaseStartedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const mySeat = room.seats.find((s) => s.uid === uid);
      if (mySeat && mySeat.hp > 0 && !mySeat.forfeited) {
        const updatedSeats = room.seats.map((seat) =>
          seat.uid === uid
            ? {
                ...seat,
                forfeited: true,
                hp: 0,
                eliminatedRound:
                  seat.eliminatedRound === 0 ? Math.max(1, room.roundNumber) : seat.eliminatedRound,
              }
            : seat
        );
        await updateDoc(roomRef, {
          seats: updatedSeats.map(normalizeSeatForWrite),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
