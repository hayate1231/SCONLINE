import React, { useLayoutEffect, useRef } from 'react';
import { Card } from '../game/types';
import { HpProgressBar, PlayingCardView } from './PlayingCard';

interface PlayerTableZoneProps {
  name: string;
  ratingText?: string | null;
  hp: number;
  maxHp: number;
  accentColor: string;
  hand: Card[];
  discard: Card[];
  isSelf: boolean;
  hideHandFaces: boolean;
  hideDiscardFaces: boolean;
  revealLimit?: number;
  isHandSelectable: boolean;
  selectedHandIndices: Set<number>;
  isDiscardSelectable: boolean;
  selectedDiscardIndices: Set<number>;
  isRecycleTarget: boolean;
  isSortingPhase?: boolean;
  flipHandOnMount?: boolean;
  animateDeal?: boolean;
  evalText: string;
  damageTaken?: number;
  triggerDamageShake?: boolean;
  isForfeited?: boolean;
  cardWidthPx: number;
  discardCardWidthPx: number;
  compactMode?: boolean;
  onHandClick?: (index: number) => void;
  onDiscardClick?: (index: number) => void;
  className?: string;
}

export const PlayerTableZone: React.FC<PlayerTableZoneProps> = ({
  name,
  ratingText,
  hp,
  maxHp,
  accentColor,
  hand,
  discard,
  isSelf,
  hideHandFaces,
  hideDiscardFaces,
  revealLimit = Number.MAX_SAFE_INTEGER,
  isHandSelectable,
  selectedHandIndices,
  isDiscardSelectable,
  selectedDiscardIndices,
  isRecycleTarget,
  isSortingPhase = false,
  flipHandOnMount = false,
  animateDeal = false,
  evalText,
  damageTaken = 0,
  triggerDamageShake = false,
  isForfeited = false,
  cardWidthPx,
  discardCardWidthPx,
  compactMode = false,
  onHandClick,
  onDiscardClick,
  className = '',
}) => {
  const handRowRef = useRef<HTMLDivElement | null>(null);
  const prevPositionsRef = useRef<Map<string, DOMRect>>(new Map());

  const handOrderKey = hand.map((c) => c.id).join('|');
  useLayoutEffect(() => {
    const row = handRowRef.current;
    if (!row) return;

    const children = Array.from(row.children) as HTMLElement[];
    const nextPositions = new Map<string, DOMRect>();
    children.forEach((el) => {
      const id = el.dataset.cardId;
      if (id) nextPositions.set(id, el.getBoundingClientRect());
    });

    if (isSortingPhase && prevPositionsRef.current.size > 0) {
      children.forEach((el) => {
        const id = el.dataset.cardId;
        if (!id) return;
        const prev = prevPositionsRef.current.get(id);
        const next = nextPositions.get(id);
        if (!prev || !next) return;
        const dx = prev.left - next.left;
        const dy = prev.top - next.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
        el.animate(
          [
            { transform: `translate3d(${dx}px, ${dy}px, 0)` },
            { transform: 'translate3d(0, 0, 0)' },
          ],
          {
            duration: 520,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          }
        );
      });
    }

    prevPositionsRef.current = nextPositions;
  }, [handOrderKey, isSortingPhase]);

  const isEliminated = hp <= 0 || isForfeited;
  const borderColor = isRecycleTarget
    ? '#E5C07B'
    : isSelf
      ? `${accentColor}D9`
      : `${accentColor}A6`;

  const effectiveDiscardWidth = isRecycleTarget
    ? Math.min(54, Math.max(40, Math.round(discardCardWidthPx * 1.5)))
    : discardCardWidthPx;

  return (
    <div
      style={{ borderColor, borderWidth: isRecycleTarget ? '1.8px' : '1.2px' }}
      className={`rounded-[6px] bg-[#0A0F1E]/85 border-solid ${
        compactMode ? 'px-1.5 py-1.5' : 'px-2.5 py-2'
      } space-y-1.5 ${triggerDamageShake && damageTaken > 0 ? 'animate-damage-shake' : ''} ${className}`}
    >
      {/* Header row */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <span
            style={{ color: isSelf ? '#2ECC71' : accentColor }}
            className={`${compactMode ? 'text-xs' : 'text-sm'} font-bold truncate`}
          >
            {name}
          </span>
          {ratingText && !compactMode && (
            <span className="text-[11px] text-[#E5C07B] font-bold shrink-0 tabular-nums">
              {ratingText}
            </span>
          )}
          <span
            className={`text-[11px] font-bold shrink-0 tabular-nums ${
              hp <= 0 ? 'text-[#FF4D4D]' : 'text-[#F8F9FA]'
            }`}
          >
            {compactMode ? `${hp}` : `HP ${hp}/${maxHp}`}
          </span>
          {damageTaken > 0 && (
            <span className="text-[11px] font-bold text-[#FF4D4D] shrink-0 tabular-nums">
              -{damageTaken}
            </span>
          )}
        </div>
        {evalText && !compactMode && (
          <span className="text-[11px] text-[#E5C07B] truncate max-w-[48%] text-right tabular-nums">
            {evalText}
          </span>
        )}
      </div>

      {compactMode && evalText && (
        <div className="text-[10px] text-[#E5C07B] truncate tabular-nums">{evalText}</div>
      )}
      {compactMode && !evalText && ratingText && (
        <div className="text-[10px] text-[#B0B8C8] truncate tabular-nums">{ratingText}</div>
      )}

      <HpProgressBar hp={hp} maxHp={maxHp} accentColor={accentColor} />

      {isEliminated ? (
        <div className="py-2 text-center">
          <span className={`${compactMode ? 'text-xs' : 'text-sm'} text-[#FF4D4D] font-bold`}>
            {isForfeited ? '(棄権・脱落)' : '(脱落)'}
          </span>
        </div>
      ) : (
        <>
          {/* Hand Row */}
          <div
            ref={handRowRef}
            className={`flex items-center justify-center pt-0.5 ${
              isSelf ? 'gap-1' : compactMode ? '-space-x-2.5' : '-space-x-1.5'
            }`}
          >
            {hand.map((card, idx) => (
              <div key={card.id} data-card-id={card.id} className="shrink-0">
                <PlayingCardView
                  card={card}
                  flightId={card.id}
                  isFaceDown={hideHandFaces}
                  isSelected={selectedHandIndices.has(idx)}
                  isSelectable={isHandSelectable}
                  widthPx={cardWidthPx}
                  flipOnMount={flipHandOnMount}
                  animateDeal={animateDeal}
                  onClick={onHandClick ? () => onHandClick(idx) : undefined}
                />
              </div>
            ))}
          </div>

          {/* Discard Row */}
          <div
            className={`flex items-center gap-1.5 rounded-[4px] transition-colors ${
              compactMode ? 'px-1 py-1' : 'px-1.5 py-1'
            } ${
              isRecycleTarget
                ? 'bg-[#E5C07B]/20 border-[1.8px] border-[#E5C07B] shadow-[0_0_12px_rgba(229,192,123,0.22)]'
                : 'bg-[#060A16]/60 border border-[#25304D]'
            }`}
          >
            <span
              className={`text-[11px] font-bold shrink-0 ${
                isRecycleTarget ? 'text-[#E5C07B]' : 'text-[#B0B8C8]'
              }`}
            >
              {isRecycleTarget ? '拾' : '捨'}
            </span>
            {discard.length === 0 ? (
              <span className="text-[11px] text-[#B0B8C8]/55">なし</span>
            ) : (
              <div
                className={`flex items-center overflow-x-auto py-0.5 ${
                  isRecycleTarget && discard.length < 4
                    ? 'gap-1'
                    : isRecycleTarget
                      ? '-space-x-1'
                      : compactMode
                        ? '-space-x-2'
                        : '-space-x-1'
                }`}
              >
                {discard.map((card, idx) => {
                  const faceDown = hideDiscardFaces && idx >= revealLimit;
                  return (
                    <PlayingCardView
                      key={`${card.id}_d_${idx}`}
                      card={card}
                      isFaceDown={faceDown}
                      isSelected={selectedDiscardIndices.has(idx)}
                      isSelectable={isDiscardSelectable}
                      widthPx={effectiveDiscardWidth}
                      onClick={onDiscardClick ? () => onDiscardClick(idx) : undefined}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
