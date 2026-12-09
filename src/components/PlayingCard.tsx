import React, { useCallback } from 'react';
import { avatarCardImageUrl, Card, cardImageUrl } from '../game/types';
import { useOptionalTableCardAnimator, useTableCardHiddenIds } from './CardAnimations';

export function seatAccentColor(seatIndex: number, displayName: string, isSelf: boolean): string {
  if (isSelf) return '#2ECC71';
  switch (displayName) {
    case '青鬼':
      return '#3498DB';
    case '赤鬼':
      return '#E74C3C';
    case '黒鬼':
      return '#888888';
    default:
      switch (seatIndex % 4) {
        case 0:
          return '#2ECC71';
        case 1:
          return '#3498DB';
        case 2:
          return '#9B59B6';
        default:
          return '#E74C3C';
      }
  }
}

interface PlayingCardProps {
  card: Card | null;
  isFaceDown: boolean;
  isSelected: boolean;
  isSelectable: boolean;
  widthPx: number;
  onClick?: () => void;
  flightId?: string;
  flipOnMount?: boolean;
  animateDeal?: boolean;
}

export const PlayingCardView: React.FC<PlayingCardProps> = ({
  card,
  isFaceDown,
  isSelected,
  isSelectable,
  widthPx,
  onClick,
  flightId,
  flipOnMount = false,
  animateDeal = false,
}) => {
  const animator = useOptionalTableCardAnimator();
  const hiddenIds = useTableCardHiddenIds();
  const isFlightHidden = Boolean(flightId && hiddenIds.has(flightId));
  const [mountFlipped, setMountFlipped] = React.useState(flipOnMount);

  React.useEffect(() => {
    if (!flipOnMount) {
      setMountFlipped(false);
      return;
    }
    setMountFlipped(true);
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setMountFlipped(false);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [flipOnMount]);

  const slotRef = useCallback(
    (el: HTMLElement | null) => {
      if (flightId && animator) {
        animator.registerSlot(flightId, el);
      }
    },
    [flightId, animator]
  );

  const hasFrontFace = Boolean(card && card.char);
  const showBack = isFaceDown || !hasFrontFace || mountFlipped;
  const frontSrc = hasFrontFace && card ? cardImageUrl(card.char, card.star) : '/cards/card_back.png';
  const alt = showBack || !card ? '伏せられた札' : `${card.char} 星${card.star}`;
  const heightPx = Math.round(widthPx / 0.68);

  const borderStyle = isSelected
    ? '2px solid #E5C07B'
    : isSelectable
      ? '1px solid rgba(140, 110, 59, 0.85)'
      : '1px solid #222222';

  const content = (
    <div
      ref={slotRef}
      style={{
        width: `${widthPx}px`,
        height: `${heightPx}px`,
        perspective: '700px',
        transform: isSelected ? 'translateY(-8px)' : 'translateY(0)',
        opacity: isFlightHidden ? 0 : 1,
      }}
      className={`relative shrink-0 transition-transform duration-150 ${
        animateDeal && !flightId ? 'animate-card-deal' : ''
      }`}
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          position: 'relative',
          transformStyle: 'preserve-3d',
          transition: 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
          transform: showBack ? 'rotateY(180deg)' : 'rotateY(0deg)',
        }}
      >
        {/* Front Face */}
        <div
          style={{
            border: borderStyle,
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
          }}
          className={`absolute inset-0 rounded-[2px] bg-[#050811] overflow-hidden ${
            isSelected
              ? 'shadow-[0_10px_18px_rgba(229,192,123,0.32)]'
              : 'shadow-[0_3px_6px_rgba(0,0,0,0.45)]'
          }`}
        >
          <img
            src={frontSrc}
            alt={alt}
            referrerPolicy="no-referrer"
            draggable={false}
            className="w-full h-full object-fill select-none block"
          />
          {isSelected && <div className="absolute inset-0 bg-[#E5C07B]/15 pointer-events-none" />}
        </div>

        {/* Back Face */}
        <div
          style={{
            border: borderStyle,
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            transform: 'rotateY(180deg)',
          }}
          className="absolute inset-0 rounded-[2px] bg-[#050811] overflow-hidden shadow-[0_3px_6px_rgba(0,0,0,0.45)]"
        >
          <img
            src="/cards/card_back.png"
            alt="伏せられた札"
            referrerPolicy="no-referrer"
            draggable={false}
            className="w-full h-full object-fill select-none block"
          />
        </div>
      </div>
    </div>
  );

  if (isSelectable && onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={alt}
        aria-pressed={isSelected}
        className="p-0 bg-transparent border-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5C07B] rounded-[2px] shrink-0"
      >
        {content}
      </button>
    );
  }

  return content;
};

export const DeckPileView: React.FC<{ deckCount: number; widthPx?: number }> = ({
  deckCount,
  widthPx = 44,
}) => {
  const animator = useOptionalTableCardAnimator();
  const deckRef = useCallback(
    (el: HTMLDivElement | null) => {
      animator?.setDeckElement(el);
    },
    [animator]
  );

  const heightPx = Math.round(widthPx / 0.68);
  return (
    <div
      ref={deckRef}
      style={{ width: `${widthPx}px`, height: `${heightPx}px` }}
      className="relative rounded-[2px] border-[1.5px] border-[#8C6E3B] shadow-md overflow-hidden shrink-0 bg-[#050811]"
      title={`山札 残り${deckCount}枚`}
    >
      <img
        src="/cards/card_back.png"
        alt={`山札 残り${deckCount}枚`}
        referrerPolicy="no-referrer"
        draggable={false}
        className="w-full h-full object-fill block"
      />
      <span className="absolute bottom-[3px] left-1/2 -translate-x-1/2 bg-[#050811]/90 border border-[#8C6E3B] rounded-[2px] px-1 py-[1px] text-[10px] font-bold text-[#E5C07B] leading-none whitespace-nowrap tabular-nums">
        残{deckCount}
      </span>
    </div>
  );
};

export const HpProgressBar: React.FC<{
  hp: number;
  maxHp: number;
  accentColor: string;
}> = ({ hp, maxHp, accentColor }) => {
  const safeMax = Math.max(1, maxHp);
  const pct = Math.min(100, Math.max(0, (hp / safeMax) * 100));
  return (
    <div className="w-full h-[6px] rounded-[2px] bg-[#141C30] border border-[#2B3858] overflow-hidden">
      <div
        className="h-full transition-[width] duration-300"
        style={{
          width: `${pct}%`,
          background: `linear-gradient(90deg, ${accentColor}BF 0%, ${accentColor} 100%)`,
        }}
      />
    </div>
  );
};

export const PlayerAvatarView: React.FC<{
  avatarType?: 'card' | 'image';
  avatarCardId: string;
  localImagePath?: string;
  sizePx?: number;
  borderColor?: string;
  alt?: string;
}> = ({
  avatarType = 'card',
  avatarCardId,
  localImagePath = '',
  sizePx = 42,
  borderColor = '#E5C07B',
  alt = 'プレイヤーアイコン',
}) => {
  const src =
    avatarType === 'image' && localImagePath
      ? localImagePath
      : avatarCardImageUrl(avatarCardId);

  return (
    <div
      style={{
        width: `${sizePx}px`,
        height: `${sizePx}px`,
        borderColor,
      }}
      className="rounded-[4px] bg-[#050811] border-[1.5px] overflow-hidden shrink-0 flex items-center justify-center"
    >
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover block"
      />
    </div>
  );
};
