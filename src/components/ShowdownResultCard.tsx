import React from 'react';

export interface ShowdownRow {
  name: string;
  roleName: string;
  score: number;
  displayScore: string;
  damageTaken: number;
  isSelf: boolean;
}

export const ShowdownResultCard: React.FC<{ rows: ShowdownRow[] }> = ({ rows }) => {
  const maxScore = Math.max(0, ...rows.map((r) => r.score));

  return (
    <div className="w-full rounded-[10px] bg-[#0A1128]/95 border-[1.2px] border-[#E5C07B] p-2.5 space-y-1.5">
      <div className="text-sm font-bold text-[#E5C07B]">【判定結果】</div>
      <div className="h-px bg-[#8C6E3B]/50" />
      <div className="grid grid-cols-[1.1fr_1.5fr_0.65fr_0.65fr] gap-1 text-[11px] text-[#B0B8C8]">
        <span>人物</span>
        <span>役</span>
        <span>点</span>
        <span>結果</span>
      </div>
      <div className="space-y-1">
        {rows.map((row, i) => {
          const isTopScorer = row.score === maxScore && maxScore > 0;
          return (
            <div
              key={`${row.name}_${i}`}
              className="grid grid-cols-[1.1fr_1.5fr_0.65fr_0.65fr] gap-1 text-xs items-center"
            >
              <span
                className={`font-bold truncate ${
                  row.isSelf ? 'text-[#2ECC71]' : 'text-[#F8F9FA]'
                }`}
              >
                {row.name}
              </span>
              <span
                className={`truncate ${
                  isTopScorer ? 'text-[#E5C07B] font-bold' : 'text-[#F8F9FA]'
                }`}
              >
                {row.roleName}
              </span>
              <span className="text-[#F8F9FA] tabular-nums">{row.displayScore}</span>
              <span
                className={`font-bold tabular-nums ${
                  row.damageTaken === 0 ? 'text-[#E5C07B]' : 'text-[#FF4D4D]'
                }`}
              >
                {row.damageTaken === 0 ? '0' : `-${row.damageTaken}`}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
