import React from 'react';
import { Card } from '../game/types';
import { PlayingCardView } from './PlayingCard';

interface PriorityRecyclePanelProps {
  targetName: string;
  targetDiscard: Card[];
  selectedIndices: Set<number>;
  maxPick: number;
  canInteract: boolean;
  confirmLabel: string;
  onToggleCard: (index: number) => void;
  onConfirm: () => void;
}

export const PriorityRecyclePanel: React.FC<PriorityRecyclePanelProps> = ({
  targetName,
  targetDiscard,
  selectedIndices,
  maxPick,
  canInteract,
  confirmLabel,
  onToggleCard,
  onConfirm,
}) => {
  return (
    <div className="w-full max-w-[520px] mx-auto rounded-lg border-2 border-[#E5C07B] bg-gradient-to-b from-[#172248] to-[#050811]/95 shadow-[0_14px_28px_rgba(0,0,0,0.65)] px-3 py-2.5 space-y-2 z-10">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-bold text-[#E5C07B] truncate">
          【{targetName}】の捨て札から拾う
        </span>
        <span className="text-xs font-bold text-[#E5C07B] bg-[#E5C07B]/15 border border-[#8C6E3B] rounded px-2 py-0.5 shrink-0 tabular-nums">
          {selectedIndices.size}/{maxPick}枚
        </span>
      </div>

      {targetDiscard.length === 0 ? (
        <p className="text-xs text-[#B0B8C8] text-center py-2">
          捨て札はありません（全て山札から引く）
        </p>
      ) : (
        <div className="flex flex-wrap items-center justify-center gap-2 py-1">
          {targetDiscard.map((card, index) => (
            <PlayingCardView
              key={`${card.id}_rec_${index}`}
              card={card}
              isFaceDown={false}
              isSelected={selectedIndices.has(index)}
              isSelectable={canInteract}
              widthPx={52}
              onClick={() => onToggleCard(index)}
            />
          ))}
        </div>
      )}

      <button
        type="button"
        disabled={!canInteract}
        onClick={onConfirm}
        className={`w-full min-h-[44px] rounded-md border-[1.6px] bg-[#1A254B] text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
          canInteract
            ? 'border-[#E5C07B] text-[#E5C07B] hover:bg-[#233163]'
            : 'border-[#8C6E3B]/40 text-[#F8F9FA]/50 cursor-not-allowed'
        }`}
      >
        {confirmLabel}
      </button>
    </div>
  );
};
