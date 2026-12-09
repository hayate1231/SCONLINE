export interface Card {
  id: string;
  char: string;
  star: number;
}

export interface WordDef {
  name: string;
  req: string[];
  bonus: number;
}

export interface HandEval {
  score: number;
  name: string;
  displayScore: string;
  fiveMoji: boolean;
  bestReqIds: string[];
}

export enum GamePhase {
  DISCARD = 'DISCARD',
  REVEAL = 'REVEAL',
  RECYCLE = 'RECYCLE',
  DRAWING = 'DRAWING',
  SORTING = 'SORTING',
  SHOWDOWN = 'SHOWDOWN',
  GAME_OVER = 'GAME_OVER',
}

export interface GamePlayer {
  id: number;
  isPlayer: boolean;
  name: string;
  hp: number;
  maxHp: number;
  hand: Card[];
  discard: Card[];
  eval: HandEval;
  damageTaken: number;
  eliminatedRound: number;
}

export const EMPTY_EVAL: HandEval = {
  score: 0,
  name: '役なし',
  displayScore: '0',
  fiveMoji: false,
  bestReqIds: [],
};

export function cardImageUrl(char: string, star: number): string {
  switch (char) {
    case 'ん':
      return star === 1 ? '/cards/card_n_1.png' : star === 2 ? '/cards/card_n_2.png' : '/cards/card_n_3.png';
    case 'ち':
      return star === 1 ? '/cards/card_chi_1.png' : star === 2 ? '/cards/card_chi_2.png' : '/cards/card_chi_3.png';
    case 'こ':
      return star === 1 ? '/cards/card_ko_1.png' : star === 2 ? '/cards/card_ko_2.png' : '/cards/card_ko_3.png';
    case 'お':
      return star === 1 ? '/cards/card_o_1.png' : star === 2 ? '/cards/card_o_2.png' : '/cards/card_o_3.png';
    case 'ぽ':
      return star === 1 ? '/cards/card_po_1.png' : star === 2 ? '/cards/card_po_2.png' : '/cards/card_po_3.png';
    case 'ま':
      return star === 1 ? '/cards/card_ma_1.png' : star === 2 ? '/cards/card_ma_2.png' : '/cards/card_ma_3.png';
    case 'う':
      return star === 2 ? '/cards/card_u_2.png' : '/cards/card_u_3.png';
    case '〇':
      return '/cards/card_maru_2.png';
    case 'も':
      return '/cards/card_mo_4.png';
    case 'せ':
      return '/cards/card_se_4.png';
    case 'ていーだの':
      return '/cards/card_teidano_4.png';
    case 'きもちよすぎだろ！':
      return '/cards/card_kimochiyosugidaro_4.png';
    default:
      return '/cards/card_back.png';
  }
}

export interface AvatarCardOption {
  id: string;
  label: string;
  imageUrl: string;
}

export const AVATAR_CARD_OPTIONS: AvatarCardOption[] = [
  { id: 'back', label: '裏面', imageUrl: '/cards/card_back.png' },
  { id: 'お_1', label: 'お ★1', imageUrl: '/cards/card_o_1.png' },
  { id: 'お_2', label: 'お ★2', imageUrl: '/cards/card_o_2.png' },
  { id: 'お_3', label: 'お ★3', imageUrl: '/cards/card_o_3.png' },
  { id: 'ち_1', label: 'ち ★1', imageUrl: '/cards/card_chi_1.png' },
  { id: 'ち_2', label: 'ち ★2', imageUrl: '/cards/card_chi_2.png' },
  { id: 'ち_3', label: 'ち ★3', imageUrl: '/cards/card_chi_3.png' },
  { id: 'ん_1', label: 'ん ★1', imageUrl: '/cards/card_n_1.png' },
  { id: 'ん_2', label: 'ん ★2', imageUrl: '/cards/card_n_2.png' },
  { id: 'ん_3', label: 'ん ★3', imageUrl: '/cards/card_n_3.png' },
  { id: 'こ_1', label: 'こ ★1', imageUrl: '/cards/card_ko_1.png' },
  { id: 'こ_2', label: 'こ ★2', imageUrl: '/cards/card_ko_2.png' },
  { id: 'こ_3', label: 'こ ★3', imageUrl: '/cards/card_ko_3.png' },
  { id: 'ぽ_1', label: 'ぽ ★1', imageUrl: '/cards/card_po_1.png' },
  { id: 'ぽ_2', label: 'ぽ ★2', imageUrl: '/cards/card_po_2.png' },
  { id: 'ぽ_3', label: 'ぽ ★3', imageUrl: '/cards/card_po_3.png' },
  { id: 'ま_1', label: 'ま ★1', imageUrl: '/cards/card_ma_1.png' },
  { id: 'ま_2', label: 'ま ★2', imageUrl: '/cards/card_ma_2.png' },
  { id: 'ま_3', label: 'ま ★3', imageUrl: '/cards/card_ma_3.png' },
  { id: 'う_2', label: 'う ★2', imageUrl: '/cards/card_u_2.png' },
  { id: 'う_3', label: 'う ★3', imageUrl: '/cards/card_u_3.png' },
  { id: '〇_2', label: '〇 ★2', imageUrl: '/cards/card_maru_2.png' },
  { id: 'も_4', label: 'も ★4', imageUrl: '/cards/card_mo_4.png' },
  { id: 'せ_4', label: 'せ ★4', imageUrl: '/cards/card_se_4.png' },
  { id: 'ていーだの_4', label: 'ていーだの ★4', imageUrl: '/cards/card_teidano_4.png' },
  { id: 'きもちよすぎだろ！_4', label: 'きもち ★4', imageUrl: '/cards/card_kimochiyosugidaro_4.png' },
];

export function avatarCardImageUrl(avatarCardId: string): string {
  const trimmed = avatarCardId.trim();
  if (!trimmed || trimmed === 'back') return '/cards/card_back.png';
  const sep = trimmed.lastIndexOf('_');
  if (sep <= 0) return '/cards/card_o_1.png';
  const char = trimmed.slice(0, sep);
  const star = Number.parseInt(trimmed.slice(sep + 1), 10) || 1;
  return cardImageUrl(char, star);
}
