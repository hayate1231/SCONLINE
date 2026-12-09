import React from 'react';
import { Bell, Globe, HelpCircle, Pencil, Settings, Users } from 'lucide-react';
import { LocalProfilePrefs } from '../data/settingsStore';
import { PlayerAvatarView } from '../components/PlayingCard';

interface TitleScreenProps {
  hasEnteredRitual: boolean;
  profile: LocalProfilePrefs;
  displayedRating: number;
  hasUnreadAnnouncements: boolean;
  onEnterRitual: () => void;
  onOpenProfileEdit: () => void;
  onOpenAnnouncements: () => void;
  onStartOffline: (playerCount: number) => void;
  onOpenOnline: () => void;
  onOpenTutorial: () => void;
  onOpenSettings: () => void;
  onClickSound: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hasEnteredRitual,
  profile,
  displayedRating,
  hasUnreadAnnouncements,
  onEnterRitual,
  onOpenProfileEdit,
  onOpenAnnouncements,
  onStartOffline,
  onOpenOnline,
  onOpenTutorial,
  onOpenSettings,
  onClickSound,
}) => {
  return (
    <div className="relative min-h-screen w-full bg-black overflow-x-hidden flex flex-col">
      {/* Card-back full-bleed artwork */}
      <img
        src="/cards/card_back.png"
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="fixed inset-0 w-full h-full object-cover opacity-85 pointer-events-none select-none"
      />
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(6,11,24,0.34) 0%, rgba(6,11,24,0.20) 50%, rgba(4,7,18,0.38) 100%)',
        }}
      />
      <div className="fixed inset-0 diagonal-lattice pointer-events-none" />

      {/* Double gold frame */}
      <div className="relative z-10 flex-1 flex flex-col border-4 border-[#E5C07B] p-2">
        <div className="flex-1 border-[1.5px] border-[#E5C07B] flex flex-col justify-between px-4 py-3 overflow-y-auto">
          {/* Top Header: Profile + Announcements */}
          <div className="w-full max-w-[520px] mx-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClickSound();
                onOpenProfileEdit();
              }}
              className="flex-1 min-h-[54px] rounded-[6px] bg-[#0A1128]/90 border-[1.2px] border-[#8C6E3B] hover:border-[#E5C07B] px-2.5 py-1.5 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
            >
              <PlayerAvatarView
                avatarType={profile.avatarType}
                avatarCardId={profile.avatarCardId}
                localImagePath={profile.localAvatarImagePath}
                sizePx={42}
                borderColor="#E5C07B"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold text-[#F8F9FA] truncate">
                    {profile.playerName}
                  </span>
                  <Pencil className="w-3.5 h-3.5 text-[#E5C07B] shrink-0" />
                </div>
                <p className="text-xs font-bold text-[#E5C07B] tabular-nums">
                  レート {displayedRating}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onClickSound();
                onOpenAnnouncements();
              }}
              aria-label="お知らせ"
              className="relative w-[54px] h-[54px] rounded-[6px] bg-[#0A1128]/90 border-[1.2px] border-[#8C6E3B] hover:border-[#E5C07B] flex items-center justify-center text-[#E5C07B] transition-colors cursor-pointer shrink-0"
            >
              <Bell className="w-6 h-6" />
              {hasUnreadAnnouncements && (
                <span className="absolute top-2.5 right-2.5 w-2.5 h-2.5 rounded-full bg-[#FF4D4D] border border-[#F8F9FA]" />
              )}
            </button>
          </div>

          {/* Center Hero + Modes */}
          <div className="w-full max-w-[480px] mx-auto my-3 space-y-3.5">
            {/* Title Plaque */}
            <div className="rounded-[6px] bg-[#0A1128]/85 border border-[#8C6E3B]/70 px-3 py-3 text-center space-y-1">
              <h1
                className="text-[clamp(1.65rem,5.2vw,2.35rem)] font-bold text-[#F8F9FA] tracking-[0.08em] whitespace-nowrap"
                style={{ textShadow: '3px 3px 8px #000' }}
              >
                さいれんとこねくと
              </h1>
              <p
                className="text-sm sm:text-base font-bold text-[#E5C07B] tracking-[0.2em]"
                style={{ textShadow: '0 0 10px rgba(229,192,123,0.45)' }}
              >
                - 命を賭した言霊の儀 -
              </p>
            </div>

            {/* Online Mode Card */}
            <div className="rounded-[6px] bg-[#0A1128]/90 border-[1.2px] border-[#E5C07B] p-3.5 text-center space-y-2">
              <h2 className="text-lg font-bold text-[#E5C07B]">オンライン対戦</h2>
              <p className="text-xs text-[#B0B8C8]">合言葉・ランダムマッチ</p>
              <button
                type="button"
                onClick={() => {
                  onClickSound();
                  onOpenOnline();
                }}
                className="w-full min-h-[48px] rounded-[4px] bg-[#101935] border-[1.5px] border-[#E5C07B] text-[#E5C07B] font-bold flex items-center justify-center gap-2 hover:bg-[#1A254B] transition-colors cursor-pointer"
              >
                <Globe className="w-5 h-5" />
                <span>オンラインの儀へ</span>
              </button>
            </div>

            {/* Offline CPU Mode Card */}
            <div className="rounded-[6px] bg-[#0A1128]/88 border border-[#8C6E3B] p-3.5 space-y-2.5 text-center">
              <div className="flex items-center justify-center gap-1.5 text-[#F8F9FA]">
                <Users className="w-4 h-4" />
                <span className="text-sm font-bold">参加人数を選択（CPU戦）</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { count: 2, label: '弐人戦', sub: '2人' },
                  { count: 3, label: '参人戦', sub: '3人' },
                  { count: 4, label: '肆人戦', sub: '4人' },
                ].map((opt) => (
                  <button
                    key={opt.count}
                    type="button"
                    onClick={() => onStartOffline(opt.count)}
                    className="min-h-[54px] rounded-[4px] bg-[#101935] border-[1.2px] border-[#E5C07B] hover:bg-[#1A254B] transition-colors flex flex-col items-center justify-center cursor-pointer px-2 py-1"
                  >
                    <span className="text-sm font-bold text-[#E5C07B]">{opt.label}</span>
                    <span className="text-[11px] text-[#F8F9FA]/80">{opt.sub}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Tutorial & Settings */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  onClickSound();
                  onOpenTutorial();
                }}
                className="min-h-[48px] rounded-[4px] bg-[#101935] border border-[#E5C07B] text-[#E5C07B] font-bold flex items-center justify-center gap-1.5 hover:bg-[#1A254B] transition-colors cursor-pointer"
              >
                <HelpCircle className="w-4 h-4" />
                <span>指南書</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClickSound();
                  onOpenSettings();
                }}
                className="min-h-[48px] rounded-[4px] bg-[#101935] border border-[#E5C07B] text-[#E5C07B] font-bold flex items-center justify-center gap-1.5 hover:bg-[#1A254B] transition-colors cursor-pointer"
              >
                <Settings className="w-4 h-4" />
                <span>設定</span>
              </button>
            </div>
          </div>

          {/* Credits Footer */}
          <div className="w-full flex justify-end">
            <div className="rounded-[4px] bg-[#0A1128]/85 border border-[#8C6E3B]/55 px-2.5 py-1 text-right">
              <p className="text-[11px] text-[#E5C07B]">制作：nezu1234</p>
              <p className="text-[11px] text-[#B0B8C8]">音楽：魔王魂 / 効果音ラボ</p>
            </div>
          </div>
        </div>
      </div>

      {/* TAP TO START overlay */}
      {!hasEnteredRitual && (
        <button
          type="button"
          onClick={onEnterRitual}
          className="fixed inset-0 z-40 bg-black flex flex-col items-center justify-center gap-5 p-6 cursor-pointer border-0"
        >
          <span className="text-3xl font-bold text-[#F8F9FA] tracking-[0.15em] animate-tap-blink">
            TAP TO START
          </span>
          <span className="text-sm text-[#AAAAAA] text-center">
            ※音が出ます。音量は設定画面から変更できます。
          </span>
        </button>
      )}
    </div>
  );
};
