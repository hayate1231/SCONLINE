export interface EloParticipant {
  uid: string;
  rating: number;
  isWinner: boolean;
  eliminatedRound: number;
  finalHp: number;
  forfeited: boolean;
}

export const INITIAL_RATING = 1919;
export const MIN_RATING = 100;
export const MAX_RATING = 5000;
export const K_FACTOR = 32;
const K_FACTOR_3P = 48;
const K_FACTOR_4P = 64;

const RANK_SCORES_2P = [1.0, 0.0];
const RANK_SCORES_3P = [1.0, 0.5, 0.0];
const RANK_SCORES_4P = [1.0, 0.59375, 0.3125, 0.09375];

export function comparePlacement(a: EloParticipant, b: EloParticipant): number {
  if (a.isWinner !== b.isWinner) return a.isWinner ? 1 : -1;
  const aEffRound = a.finalHp > 0 && !a.forfeited ? Number.MAX_SAFE_INTEGER : a.eliminatedRound;
  const bEffRound = b.finalHp > 0 && !b.forfeited ? Number.MAX_SAFE_INTEGER : b.eliminatedRound;
  if (aEffRound !== bEffRound) return aEffRound - bEffRound;
  if (a.forfeited !== b.forfeited) return !a.forfeited ? 1 : -1;
  return a.finalHp - b.finalHp;
}

export function computeRanks(participants: EloParticipant[]): Record<string, number> {
  if (participants.length === 0) return {};
  const sorted = [...participants].sort((a, b) => comparePlacement(b, a));
  const ranks: Record<string, number> = {};
  let idx = 0;
  while (idx < sorted.length) {
    let end = idx + 1;
    while (end < sorted.length && comparePlacement(sorted[idx], sorted[end]) === 0) {
      end++;
    }
    const rank = idx + 1;
    for (let k = idx; k < end; k++) {
      ranks[sorted[k].uid] = rank;
    }
    idx = end;
  }
  return ranks;
}

export function computeDeltas(participants: EloParticipant[]): Record<string, number> {
  if (participants.length < 2) {
    return Object.fromEntries(participants.map((p) => [p.uid, 0]));
  }
  const n = participants.length;
  const kFactor = n === 2 ? K_FACTOR : n === 3 ? K_FACTOR_3P : K_FACTOR_4P;
  const rankScores = n === 2 ? RANK_SCORES_2P : n === 3 ? RANK_SCORES_3P : RANK_SCORES_4P;

  const sorted = [...participants].sort((a, b) => comparePlacement(b, a));
  const actualByUid: Record<string, number> = {};
  let idx = 0;
  while (idx < sorted.length) {
    let end = idx + 1;
    while (end < sorted.length && comparePlacement(sorted[idx], sorted[end]) === 0) {
      end++;
    }
    let sum = 0;
    for (let pos = idx; pos < end; pos++) {
      sum += pos < rankScores.length ? rankScores[pos] : (n - 1 - pos) / (n - 1);
    }
    const avgActual = sum / (end - idx);
    for (let k = idx; k < end; k++) {
      actualByUid[sorted[k].uid] = avgActual;
    }
    idx = end;
  }

  const result: Record<string, number> = {};
  for (let i = 0; i < participants.length; i++) {
    const p = participants[i];
    let expectedSum = 0;
    for (let j = 0; j < participants.length; j++) {
      if (i === j) continue;
      const opp = participants[j];
      expectedSum += 1.0 / (1.0 + Math.pow(10.0, (opp.rating - p.rating) / 400.0));
    }
    const expectedAvg = expectedSum / (n - 1);
    const actual = actualByUid[p.uid] ?? 0.5;
    const rawDelta = Math.round(kFactor * (actual - expectedAvg));
    const boundedNewRating = Math.min(MAX_RATING, Math.max(MIN_RATING, p.rating + rawDelta));
    result[p.uid] = boundedNewRating - p.rating;
  }
  return result;
}
