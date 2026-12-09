import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  DoorOpen,
  LogOut,
  Plus,
  Shuffle,
  Trophy,
} from 'lucide-react';
import { PlayerAvatarView } from '../components/PlayingCard';
import { AnnouncementItem, OnlineRoom, PlayerProfile } from '../data/onlineModels';
import {
  createRoom,
  findOrCreateRandomMatch,
  joinRoomByCode,
  observeLeaderboard,
  observeMyProfile,
  observeMyWaitingRooms,
} from '../data/onlineRepository';
import { LocalProfilePrefs } from '../data/settingsStore';
import { INITIAL_RATING } from '../game/elo';

interface OnlineLobbyScreenProps {
  currentUserId: string;
  userDisplayName: string;
  localProfile: LocalProfilePrefs;
  onEnteredRoom: (roomCode: string) => void;
  onSignOut: () => void;
  onBack: () => void;
  onClickSound: () => void;
}

export const OnlineLobbyScreen: React.FC<OnlineLobbyScreenProps> = ({
  currentUserId,
  userDisplayName,
  localProfile,
  onEnteredRoom,
  onSignOut,
  onBack,
  onClickSound,
}) => {
  const [myProfile, setMyProfile] = useState<PlayerProfile | null>(null);
  const [leaderboard, setLeaderboard] = useState<PlayerProfile[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(true);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);

  const [activeRooms, setActiveRooms] = useState<OnlineRoom[]>([]);
  const [roomsError, setRoomsError] = useState<string | null>(null);

  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [showLeaderboard, setShowLeaderboard] = useState(false);

  useEffect(() => {
    const unsubProfile = observeMyProfile(
      (profile) => setMyProfile(profile),
      (err) => setErrorMessage(err.message)
    );
    const unsubBoard = observeLeaderboard(
      (list) => {
        setLeaderboard(list);
        setLeaderboardLoading(false);
        setLeaderboardError(null);
      },
      (err) => {
        setLeaderboardError(err.message);
        setLeaderboardLoading(false);
      }
    );
    const unsubRooms = observeMyWaitingRooms(
      (rooms) => {
        setActiveRooms(rooms);
        setRoomsError(null);
      },
      (err) => setRoomsError(err.message)
    );

    return () => {
      unsubProfile();
      unsubBoard();
      unsubRooms();
    };
  }, [currentUserId]);

  const displayedName = myProfile?.displayName?.trim() || userDisplayName || '旅人';
  const displayedRating = myProfile?.rating ?? localProfile.cachedRating ?? INITIAL_RATING;
  const displayedAvatarCard = myProfile?.avatarCardId?.trim() || localProfile.avatarCardId;
  const matchesPlayed = myProfile?.matchesPlayed ?? 0;
  const wins = myProfile?.wins ?? 0;
  const losses = myProfile?.losses ?? 0;

  const handleRandomMatch = async () => {
    if (isBusy) return;
    onClickSound();
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const code = await findOrCreateRandomMatch(19, 24);
      onEnteredRoom(code);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'ランダムマッチに失敗しました');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCreatePrivate = async () => {
    if (isBusy) return;
    onClickSound();
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const code = await createRoom('private', 19, 24);
      onEnteredRoom(code);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'ルーム作成に失敗しました');
    } finally {
      setIsBusy(false);
    }
  };

  const handleJoinPrivate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = roomCodeInput.trim();
    if (isBusy || cleaned.length < 4) return;
    onClickSound();
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const code = await joinRoomByCode(cleaned);
      onEnteredRoom(code);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '入室に失敗しました');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div
      className="min-h-screen w-full flex flex-col items-center px-4 py-4 overflow-y-auto"
      style={{
        background: 'radial-gradient(circle at center, #151E3F 0%, #050811 100%)',
      }}
    >
      {/* Top Bar */}
      <header className="w-full max-w-[560px] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            onClickSound();
            onBack();
          }}
          aria-label="タイトルへ戻る"
          className="w-12 h-12 flex items-center justify-center text-[#E5C07B] hover:bg-[#101935] rounded-lg cursor-pointer"
        >
          <ArrowLeft className="w-6 h-6" />
        </button>

        <div className="text-center min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-[#E5C07B]">オンライン対戦ロビー</h1>
          <p className="text-xs text-[#2ECC71] font-bold truncate">
            プレイヤー: {displayedName}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            onClickSound();
            onSignOut();
          }}
          aria-label="サインアウト"
          title="サインアウト"
          className="w-12 h-12 flex items-center justify-center text-[#B0B8C8] hover:text-[#F8F9FA] hover:bg-[#101935] rounded-lg cursor-pointer"
        >
          <LogOut className="w-5 h-5" />
        </button>
      </header>

      {/* Main Content */}
      <main className="w-full max-w-[520px] mt-3 space-y-3 pb-6">
        {/* Rating & Leaderboard Summary */}
        <section className="rounded-[10px] bg-[#0A1128] border-[1.5px] border-[#E5C07B] px-3 py-3 flex items-center gap-3">
          <PlayerAvatarView
            avatarType={localProfile.avatarType}
            avatarCardId={displayedAvatarCard}
            localImagePath={localProfile.localAvatarImagePath}
            sizePx={46}
          />
          <div className="flex-1 min-w-0">
            <p className="text-lg font-bold text-[#E5C07B] tabular-nums">
              現在レート: {displayedRating}
            </p>
            <p className="text-xs text-[#B0B8C8] tabular-nums">
              {matchesPlayed}戦 {wins}勝 {losses}敗
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onClickSound();
              setShowLeaderboard(true);
            }}
            className="min-h-[44px] px-3 rounded-lg bg-[#101935] border-[1.2px] border-[#E5C07B] text-[#E5C07B] text-xs font-bold flex items-center gap-1.5 hover:bg-[#1A254B] transition-colors cursor-pointer shrink-0"
          >
            <Trophy className="w-4 h-4" />
            <span>ランキング</span>
          </button>
        </section>

        {errorMessage && (
          <div className="rounded-[10px] bg-[#FF4D4D]/15 border border-[#FF4D4D] p-3 text-xs text-[#FF4D4D]">
            {errorMessage}
          </div>
        )}

        {/* Rule Summary */}
        <section className="rounded-xl bg-[#0A1128] border border-[#8C6E3B] p-3.5 space-y-1">
          <h2 className="text-sm font-bold text-[#F8F9FA]">ルール</h2>
          <p className="text-sm font-bold text-[#E5C07B]">HP固定：19／制限時間あり</p>
        </section>

        {/* Random Match Card */}
        <section className="rounded-[14px] bg-[#0A1128] border-[1.5px] border-[#E5C07B] p-4 space-y-2.5">
          <h2 className="text-lg font-bold text-[#E5C07B]">ランダムマッチ</h2>
          <p className="text-xs text-[#B0B8C8]">
            公開ルームへ自動参加（対人戦のみレート変動）
          </p>
          <button
            type="button"
            disabled={isBusy}
            onClick={handleRandomMatch}
            className="w-full min-h-[50px] rounded-lg bg-[#101935] border-[1.8px] border-[#E5C07B] text-[#E5C07B] font-bold flex items-center justify-center gap-2 hover:bg-[#1A254B] transition-colors cursor-pointer disabled:opacity-60"
          >
            {isBusy ? (
              <span className="text-sm">通信中...</span>
            ) : (
              <>
                <Shuffle className="w-4 h-4" />
                <span>ランダムマッチ開始</span>
              </>
            )}
          </button>
        </section>

        {/* Private Room Card */}
        <section className="rounded-[14px] bg-[#0A1128] border-[1.2px] border-[#8C6E3B] p-4 space-y-3">
          <h2 className="text-lg font-bold text-[#F8F9FA]">合言葉ルーム対戦</h2>
          <button
            type="button"
            disabled={isBusy}
            onClick={handleCreatePrivate}
            className="w-full min-h-[48px] rounded-lg bg-[#101935] border-[1.4px] border-[#E5C07B] text-[#F8F9FA] font-bold flex items-center justify-center gap-2 hover:bg-[#1A254B] transition-colors cursor-pointer disabled:opacity-60"
          >
            <Plus className="w-4 h-4 text-[#E5C07B]" />
            <span>合言葉ルームを作成する</span>
          </button>

          <form onSubmit={handleJoinPrivate} className="flex items-stretch gap-2">
            <input
              type="text"
              value={roomCodeInput}
              maxLength={12}
              onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase().slice(0, 12))}
              placeholder="合言葉 (例: K7M2P9)"
              aria-label="合言葉"
              className="flex-1 min-w-0 rounded-lg bg-[#050811] border border-[#8C6E3B] focus:border-[#E5C07B] px-3 py-2.5 text-sm text-[#F8F9FA] placeholder:text-[#B0B8C8]/60 outline-none uppercase"
            />
            <button
              type="submit"
              disabled={isBusy || roomCodeInput.trim().length < 4}
              className="min-h-[48px] px-4 rounded-lg bg-[#101935] border-[1.4px] border-[#E5C07B] text-[#E5C07B] font-bold flex items-center justify-center gap-1.5 hover:bg-[#1A254B] transition-colors cursor-pointer disabled:opacity-45 shrink-0"
            >
              <DoorOpen className="w-4 h-4" />
              <span>入室</span>
            </button>
          </form>
        </section>

        {/* Active / Rejoinable Rooms */}
        {roomsError && (
          <p className="text-xs text-[#FF4D4D] text-center">{roomsError}</p>
        )}
        {activeRooms.length > 0 && (
          <section className="rounded-xl bg-[#0A1128] border border-[#2ECC71]/70 p-3.5 space-y-2">
            <h2 className="text-sm font-bold text-[#2ECC71]">参加中のルーム</h2>
            <div className="space-y-2">
              {activeRooms.map((room) => (
                <button
                  key={room.roomCode}
                  type="button"
                  onClick={() => {
                    onClickSound();
                    onEnteredRoom(room.roomCode);
                  }}
                  className="w-full min-h-[46px] rounded-lg bg-[#101935] border border-[#8C6E3B] hover:border-[#E5C07B] text-[#F8F9FA] text-sm font-bold px-3 py-2 hover:bg-[#1A254B] transition-colors cursor-pointer"
                >
                  合言葉: {room.roomCode} ({room.seats.length}/4人・
                  {room.status === 'waiting' ? '待機中' : '対戦中'})
                </button>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Leaderboard Modal */}
      {showLeaderboard && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => {
            onClickSound();
            setShowLeaderboard(false);
          }}
        >
          <div
            className="w-full max-w-[460px] max-h-[82vh] flex flex-col rounded-xl bg-[#0A1128] border-[1.5px] border-[#E5C07B] p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-xl font-bold text-[#E5C07B] text-center">レートランキング</h2>
            <div className="h-px bg-[#8C6E3B]/50" />

            <div className="overflow-y-auto flex-1 pr-1 space-y-1.5">
              {leaderboardLoading ? (
                <div className="py-12 text-center text-sm text-[#E5C07B]">読み込み中...</div>
              ) : leaderboardError ? (
                <p className="py-6 text-center text-xs text-[#FF4D4D]">{leaderboardError}</p>
              ) : leaderboard.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#B0B8C8]">
                  ランキングデータがまだありません
                </p>
              ) : (
                leaderboard.map((profile, idx) => {
                  const isMe = profile.uid === currentUserId;
                  const rankColor =
                    idx === 0
                      ? '#E5C07B'
                      : idx === 1
                        ? '#D8DEE9'
                        : idx === 2
                          ? '#CD7F32'
                          : '#B0B8C8';
                  return (
                    <div
                      key={profile.uid}
                      className={`rounded-md border px-2.5 py-2 flex items-center justify-between gap-2 ${
                        isMe
                          ? 'bg-[#E5C07B]/15 border-[#E5C07B]'
                          : 'bg-[#101935] border-[#8C6E3B]/35'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span
                          style={{ color: rankColor }}
                          className="text-sm font-bold w-8 shrink-0 tabular-nums"
                        >
                          {idx + 1}位
                        </span>
                        <PlayerAvatarView
                          avatarType={isMe ? localProfile.avatarType : 'card'}
                          avatarCardId={profile.avatarCardId}
                          localImagePath={isMe ? localProfile.localAvatarImagePath : ''}
                          sizePx={34}
                        />
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-bold truncate ${
                              isMe ? 'text-[#2ECC71]' : 'text-[#F8F9FA]'
                            }`}
                          >
                            {profile.displayName}
                          </p>
                          <p className="text-[11px] text-[#B0B8C8] tabular-nums">
                            {profile.matchesPlayed}戦 {profile.wins}勝 {profile.losses}敗
                          </p>
                        </div>
                      </div>
                      <span className="text-base font-bold text-[#E5C07B] shrink-0 tabular-nums">
                        {profile.rating}
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                onClickSound();
                setShowLeaderboard(false);
              }}
              className="w-full min-h-[46px] rounded-lg bg-[#101935] border-[1.4px] border-[#E5C07B] text-[#F8F9FA] font-bold hover:bg-[#1A254B] cursor-pointer"
            >
              閉じる
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export type { AnnouncementItem };
