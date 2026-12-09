import { Card, HandEval, WordDef } from './types';

export const CPU_NAMES = ['青鬼', '赤鬼', '黒鬼'] as const;
export const WILDCARD_TARGETS = new Set(['ん', 'ち', 'こ', 'お', 'ぽ', 'ま', 'う']);
const DISCARD_KEEP_ON_ZERO = new Set(['ん', 'ち', 'お', 'こ', '〇']);
const KUROONI_STRONG_CHARS = new Set(['ん', '〇', 'ち', 'こ']);

export const VALID_WORDS: WordDef[] = [
  { name: 'CHINKO', req: ['ち', 'ん', 'こ'], bonus: 0 },
  { name: 'CHINPO', req: ['ち', 'ん', 'ぽ'], bonus: 0 },
  { name: 'UNCHI', req: ['う', 'ん', 'ち'], bonus: 0 },
  { name: 'UNKO', req: ['う', 'ん', 'こ'], bonus: 0 },
  { name: 'MANKO', req: ['ま', 'ん', 'こ'], bonus: 0 },
  { name: 'OCHINKO', req: ['お', 'ち', 'ん', 'こ'], bonus: 0 },
  { name: 'OCHINPO', req: ['お', 'ち', 'ん', 'ぽ'], bonus: 0 },
  { name: 'OMANKO', req: ['お', 'ま', 'ん', 'こ'], bonus: 0 },
  { name: 'POKOCHIN', req: ['ぽ', 'こ', 'ち', 'ん'], bonus: 0 },
  { name: 'CHINCHIN', req: ['ち', 'ん', 'ち', 'ん'], bonus: 0 },
  { name: 'OCHINCHIN', req: ['お', 'ち', 'ん', 'ち', 'ん'], bonus: 3 },
  { name: 'OSECHINKO', req: ['お', 'せ', 'ち', 'ん', 'こ'], bonus: 3 },
  { name: 'OMOCHINKO', req: ['お', 'も', 'ち', 'ん', 'こ'], bonus: 3 },
  {
    name: 'TEIDANOCHINPOKIMOCHIYOSUGIDARO！',
    req: ['ていーだの', 'ち', 'ん', 'ぽ', 'きもちよすぎだろ！'],
    bonus: 3,
  },
];

function randomId10(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().slice(0, 10);
  }
  return Math.random().toString(36).slice(2, 12);
}

export function buildDeck(): Card[] {
  const deck: Card[] = [];
  const addCards = (char: string, star: number, count: number) => {
    for (let i = 0; i < count; i++) {
      deck.push({ id: randomId10(), char, star });
    }
  };
  addCards('ん', 1, 10); addCards('ん', 2, 1); addCards('ん', 3, 1);
  addCards('ち', 1, 7); addCards('ち', 2, 1); addCards('ち', 3, 1);
  addCards('こ', 1, 4); addCards('こ', 2, 2); addCards('こ', 3, 1);
  addCards('お', 1, 3); addCards('お', 2, 2); addCards('お', 3, 1);
  addCards('ぽ', 1, 2); addCards('ぽ', 2, 2); addCards('ぽ', 3, 1);
  addCards('ま', 1, 1); addCards('ま', 2, 2); addCards('ま', 3, 1);
  addCards('う', 2, 2); addCards('う', 3, 1);
  addCards('〇', 2, 2);
  addCards('も', 4, 1);
  addCards('せ', 4, 1);
  addCards('ていーだの', 4, 2);
  addCards('きもちよすぎだろ！', 4, 2);

  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

export function getTargetIndex(
  seatIndex: number,
  aliveChecker: (idx: number) => boolean,
  totalSeats: number
): number {
  if (totalSeats <= 0) return seatIndex;
  let current = seatIndex;
  for (let step = 0; step < totalSeats; step++) {
    current = (current + 1) % totalSeats;
    if (aliveChecker(current)) return current;
  }
  return seatIndex;
}

export function evaluateHand(hand: Card[]): HandEval {
  let bestScore = 0;
  let bestWord = '役なし';
  let displayScore = '0';
  let fiveMoji = false;
  let bestReqIds: string[] = [];

  for (const word of VALID_WORDS) {
    let bestScoreForWord = -1;
    let bestReqForWord: string[] = [];
    const usedIds: string[] = [];

    const findMatch = (reqIndex: number, currentScore: number) => {
      if (reqIndex === word.req.length) {
        if (currentScore > bestScoreForWord) {
          bestScoreForWord = currentScore;
          bestReqForWord = [...usedIds];
        }
        return;
      }
      const reqChar = word.req[reqIndex];
      for (const card of hand) {
        const isMatch =
          card.char === reqChar ||
          (card.char === '〇' && WILDCARD_TARGETS.has(reqChar));
        if (isMatch && !usedIds.includes(card.id)) {
          usedIds.push(card.id);
          findMatch(reqIndex + 1, currentScore + card.star);
          usedIds.pop();
        }
      }
    };

    findMatch(0, 0);
    if (bestScoreForWord !== -1) {
      const currentScore = bestScoreForWord + word.bonus;
      if (currentScore > bestScore) {
        bestScore = currentScore;
        bestWord = word.name;
        bestReqIds = bestReqForWord;
        if (word.req.length === 5) {
          displayScore = `${bestScoreForWord}+${word.bonus}`;
          fiveMoji = true;
        } else {
          displayScore = `${currentScore}`;
          fiveMoji = false;
        }
      }
    }
  }

  return {
    score: bestScore,
    name: bestWord,
    displayScore,
    fiveMoji,
    bestReqIds,
  };
}

export function sortHandByBestReq(hand: Card[], evalRes: HandEval): Card[] {
  if (evalRes.bestReqIds.length === 0) return hand;
  const remaining = [...hand];
  const sorted: Card[] = [];
  for (const reqId of evalRes.bestReqIds) {
    const idx = remaining.findIndex((c) => c.id === reqId);
    if (idx !== -1) {
      sorted.push(remaining.splice(idx, 1)[0]);
    }
  }
  sorted.push(...remaining);
  return sorted;
}

function subsetsOf<T>(list: T[]): T[][] {
  let result: T[][] = [[]];
  for (const item of list) {
    result = result.concat(result.map((sub) => [...sub, item]));
  }
  return result;
}

export function cpuDecideDiscard(hand: Card[]): number[] {
  let bestScore = -1;
  let bestKeepIds = new Set<string>();
  for (const keep of subsetsOf(hand)) {
    const score = evaluateHand(keep).score;
    if (score > bestScore) {
      bestScore = score;
      bestKeepIds = new Set(keep.map((c) => c.id));
    }
  }
  if (bestScore === 0) {
    bestKeepIds = new Set(
      hand.filter((c) => DISCARD_KEEP_ON_ZERO.has(c.char)).map((c) => c.id)
    );
  }
  const indices: number[] = [];
  hand.forEach((card, index) => {
    if (!bestKeepIds.has(card.id)) indices.push(index);
  });
  return indices;
}

export function cpuDecideRecycle(
  cpuName: string,
  hand: Card[],
  targetDiscard: Card[]
): number[] {
  const maxPick = Math.max(0, 5 - hand.length);
  if (maxPick === 0 || targetDiscard.length === 0) return [];

  let currentScore = evaluateHand(hand).score;
  let bestPick: Card[] = [];
  const subsets = subsetsOf(targetDiscard).filter(
    (s) => s.length > 0 && s.length <= maxPick
  );
  for (const pick of subsets) {
    const newScore = evaluateHand([...hand, ...pick]).score;
    if (newScore > currentScore) {
      currentScore = newScore;
      bestPick = pick;
    }
  }

  if (cpuName === '黒鬼' && bestPick.length === 0) {
    const strong = targetDiscard.find((c) => KUROONI_STRONG_CHARS.has(c.char));
    if (strong) {
      bestPick = [strong];
    }
  }

  const pickedIndices: number[] = [];
  for (const pickedCard of bestPick) {
    const idx = targetDiscard.findIndex((c) => c.id === pickedCard.id);
    if (idx >= 0 && !pickedIndices.includes(idx)) {
      pickedIndices.push(idx);
    }
  }
  return pickedIndices;
}
