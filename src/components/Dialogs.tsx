import React, { useRef, useState } from 'react';
import { Bell, Check, Image as ImageIcon, User, X } from 'lucide-react';
import { AnnouncementItem } from '../data/onlineModels';
import { cropImageFileToDataUrl, GameSettings, LocalProfilePrefs } from '../data/settingsStore';
import { AVATAR_CARD_OPTIONS, cardImageUrl } from '../game/types';
import { PlayerAvatarView } from './PlayingCard';

/* ─── Settings Dialog ─────────────────────────────────────────────────────── */

interface SettingsDialogProps {
  settings: GameSettings;
  inGame: boolean;
  returnButtonLabel?: string;
  onBgmChange: (v: number) => void;
  onSeChange: (v: number) => void;
  onReturnOrForfeit: () => void;
  onDismiss: () => void;
  onButtonSound: () => void;
}

export const SettingsDialog: React.FC<SettingsDialogProps> = ({
  settings,
  inGame,
  returnButtonLabel = 'タイトルへ戻る',
  onBgmChange,
  onSeChange,
  onReturnOrForfeit,
  onDismiss,
  onButtonSound,
}) => {
  const [showConfirm, setShowConfirm] = useState(false);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      onClick={() => {
        onButtonSound();
        onDismiss();
      }}
    >
      <div
        className="w-full max-w-[420px] rounded-[14px] bg-[#0A1128] border-[1.5px] border-[#E5C07B] p-5 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-xl font-bold text-[#E5C07B] text-center">設定</h2>

        <div className="space-y-1.5">
          <label className="block text-sm text-[#F8F9FA] tabular-nums">
            BGM 音量: {Math.round(settings.bgmVolume * 100)}%
          </label>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(settings.bgmVolume * 100)}
            onChange={(e) => onBgmChange(Number(e.target.value) / 100)}
            className="w-full accent-[#E5C07B] cursor-pointer"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-sm text-[#F8F9FA] tabular-nums">
            効果音 音量: {Math.round(settings.seVolume * 100)}%
          </label>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(settings.seVolume * 100)}
            onChange={(e) => onSeChange(Number(e.target.value) / 100)}
            className="w-full accent-[#E5C07B] cursor-pointer"
          />
        </div>

        <div className="rounded-lg bg-[#101935] border border-[#8C6E3B]/50 px-3 py-2.5">
          <p className="text-sm font-bold text-[#E5C07B]">HP固定：19／オンライン制限時間あり</p>
        </div>

        {inGame && (
          <button
            type="button"
            onClick={() => {
              onButtonSound();
              setShowConfirm(true);
            }}
            className="w-full min-h-[46px] rounded-md bg-[#101935] border-[1.2px] border-[#FF4D4D] text-[#FF4D4D] font-bold hover:bg-[#1A254B] transition-colors cursor-pointer"
          >
            {returnButtonLabel}
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            onButtonSound();
            onDismiss();
          }}
          className="w-full min-h-[46px] rounded-md bg-[#101935] border-[1.5px] border-[#E5C07B] text-[#F8F9FA] font-bold hover:bg-[#1A254B] transition-colors cursor-pointer"
        >
          閉じる
        </button>
      </div>

      {showConfirm && (
        <div
          className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-4"
          onClick={(e) => {
            e.stopPropagation();
            setShowConfirm(false);
          }}
        >
          <div
            className="w-full max-w-[360px] rounded-[14px] bg-[#0A1128] border-[1.5px] border-[#FF4D4D] p-5 space-y-3 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-[#F8F9FA]">対戦を終了して戻りますか？</h3>
            <p className="text-xs text-[#B0B8C8]">（進行状況は失われます）</p>
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  onButtonSound();
                  setShowConfirm(false);
                  onReturnOrForfeit();
                }}
                className="flex-1 min-h-[44px] rounded-md bg-[#101935] border-[1.2px] border-[#FF4D4D] text-[#FF4D4D] font-bold hover:bg-[#1A254B] cursor-pointer"
              >
                戻る
              </button>
              <button
                type="button"
                onClick={() => {
                  onButtonSound();
                  setShowConfirm(false);
                }}
                className="flex-1 min-h-[44px] rounded-md bg-[#101935] border border-[#8C6E3B] text-[#F8F9FA] hover:bg-[#1A254B] cursor-pointer"
              >
                やめる
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ─── Tutorial Dialog ─────────────────────────────────────────────────────── */

const TutorialCardThumb: React.FC<{ char: string; star: number; widthPx: number }> = ({
  char,
  star,
  widthPx,
}) => {
  const heightPx = Math.round(widthPx / 0.68);
  return (
    <div
      style={{ width: `${widthPx}px`, height: `${heightPx}px` }}
      className="rounded-[2px] border border-[#222222] bg-[#050811] overflow-hidden shrink-0"
    >
      <img
        src={cardImageUrl(char, star)}
        alt={`${char} 星${star}`}
        referrerPolicy="no-referrer"
        className="w-full h-full object-fill block"
      />
    </div>
  );
};

export const TutorialDialog: React.FC<{
  onDismiss: () => void;
  onButtonSound: () => void;
}> = ({ onDismiss, onButtonSound }) => {
  const [page, setPage] = useState(1);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      onClick={() => {
        onButtonSound();
        onDismiss();
      }}
    >
      <div
        className="w-full max-w-[500px] max-h-[86vh] flex flex-col rounded-[10px] bg-[#0A1128] border-[1.5px] border-[#E5C07B] p-4 space-y-2.5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="text-center space-y-1">
          <h2 className="text-xl font-bold text-[#E5C07B]">指南書（説明書）</h2>
          <p className="text-xs text-[#B0B8C8]">HP制対戦ゲーム / 人数：2〜4人 / カード：54枚</p>
        </div>
        <div className="h-px bg-[#8C6E3B]/50" />

        <div className="overflow-y-auto flex-1 pr-1 space-y-2.5">
          {page === 1 && (
            <>
              <h3 className="text-base font-bold text-[#F8F9FA]">〜 ゲームの流れ 〜</h3>
              <p className="text-xs text-[#B0B8C8]">
                ※HP固定：19（0以下で脱落）／ オンライン制限時間：破棄24秒・回収14秒・次戦12秒
              </p>

              <div className="rounded-md bg-[#050811]/60 border border-[#8C6E3B]/60 p-2.5 space-y-1.5 text-center">
                <p className="text-xs font-bold text-[#E5C07B]">
                  例：手札を整えて5文字役を完成させる流れ
                </p>
                <div className="flex items-center justify-center gap-1 overflow-x-auto py-0.5">
                  <TutorialCardThumb char="お" star={1} widthPx={34} />
                  <TutorialCardThumb char="ち" star={1} widthPx={34} />
                  <TutorialCardThumb char="ん" star={1} widthPx={34} />
                  <TutorialCardThumb char="ち" star={2} widthPx={34} />
                  <TutorialCardThumb char="ん" star={1} widthPx={34} />
                  <span className="text-[#2ECC71] font-bold text-sm px-1">→</span>
                  <span className="text-xs font-bold text-[#E5C07B] whitespace-nowrap">
                    6+3=9点!
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 text-xs text-[#F8F9FA] leading-relaxed">
                <p>① 配布: 各プレイヤーに山札から5枚ずつ配る。</p>
                <p>② 捨てる: 要らないカードを好きな枚数捨てる。（0枚でも可）</p>
                <p>③ 表にする: 全員が捨てたら、捨て札が表になる。</p>
                <p>④ 拾い上げ: 左隣の捨て札から、手札5枚以内になるよう拾える。（0枚可）</p>
                <p>⑤ 山札補充: 手札が5枚に満たない分を山札から引く。</p>
                <p>⑥ 公開＆並び替え: 最善の役が並び、全員の手札が公開される。</p>
                <p>⑦ ダメージ計算: 最高得点との差分だけHPが減る。0以下で脱落。</p>
                <p>⑧ 勝敗: 残り1人になるまで繰り返す。</p>
              </div>
            </>
          )}

          {page === 2 && (
            <>
              <h3 className="text-base font-bold text-[#F8F9FA]">〜 カードリスト（全54枚） 〜</h3>
              <div className="space-y-1.5">
                {[
                  ['ん', 1, 'ん：12枚 (☆1:10, ☆2:1, ☆3:1)'],
                  ['ち', 1, 'ち：9枚 (☆1:7, ☆2:1, ☆3:1)'],
                  ['こ', 1, 'こ：7枚 (☆1:4, ☆2:2, ☆3:1)'],
                  ['お', 1, 'お：6枚 (☆1:3, ☆2:2, ☆3:1)'],
                  ['ぽ', 1, 'ぽ：5枚 (☆1:2, ☆2:2, ☆3:1)'],
                  ['ま', 1, 'ま：4枚 (☆1:1, ☆2:2, ☆3:1)'],
                  ['う', 2, 'う：3枚 (☆2:2, ☆3:1)'],
                  ['〇', 2, '〇：2枚 (☆2:2)'],
                  ['も', 4, 'も：1枚 (☆4:1)'],
                  ['せ', 4, 'せ：1枚 (☆4:1)'],
                  ['ていーだの', 4, 'ていーだの：2枚 (☆4:2)'],
                  ['きもちよすぎだろ！', 4, 'きもちよすぎだろ！：2枚 (☆4:2)'],
                ].map(([ch, st, desc]) => (
                  <div
                    key={String(ch)}
                    className="flex items-center gap-2 rounded bg-[#050811]/50 px-2 py-1"
                  >
                    <TutorialCardThumb char={String(ch)} star={Number(st)} widthPx={26} />
                    <span className="text-xs text-[#F8F9FA]">{desc}</span>
                  </div>
                ))}
              </div>

              <div className="rounded-md bg-[#050811]/60 border border-[#E5C07B] p-2.5 space-y-1.5">
                <p className="text-xs font-bold text-[#E5C07B]">ワイルドカード「〇」の使い方</p>
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  <TutorialCardThumb char="〇" star={2} widthPx={34} />
                  <span className="text-[#E5C07B] font-bold">＝</span>
                  {['ん', 'ち', 'こ', 'お', 'ぽ', 'ま', 'う'].map((c) => (
                    <TutorialCardThumb key={c} char={c} star={2} widthPx={28} />
                  ))}
                </div>
                <p className="text-[11px] text-[#B0B8C8]">
                  ※「〇」は、☆2の「ん、ち、こ、お、ぽ、ま、う」の好きな1文字として扱えます。（「も」「せ」等や2文字以上には不可）
                </p>
              </div>
            </>
          )}

          {page === 3 && (
            <>
              <h3 className="text-base font-bold text-[#F8F9FA]">〜 役リストと成立例 〜</h3>
              <p className="text-xs text-[#B0B8C8]">
                ※1・2文字の役はありません。役に使わない札の☆は加算されません。
              </p>

              <div className="rounded-md bg-[#050811]/60 border border-[#E5C07B] p-2.5 space-y-2">
                <p className="text-xs font-bold text-[#E5C07B]">
                  【5文字役】(合計☆数 ＋ ボーナス3点)
                </p>
                <div className="space-y-1">
                  <p className="text-xs text-[#F8F9FA]">例①：お・ち・ん・ち・ん（☆合計＋3点）</p>
                  <div className="flex gap-1 overflow-x-auto">
                    <TutorialCardThumb char="お" star={1} widthPx={38} />
                    <TutorialCardThumb char="ち" star={1} widthPx={38} />
                    <TutorialCardThumb char="ん" star={1} widthPx={38} />
                    <TutorialCardThumb char="ち" star={2} widthPx={38} />
                    <TutorialCardThumb char="ん" star={1} widthPx={38} />
                  </div>
                  <p className="text-[11px] text-[#2ECC71]">
                    この例は ☆(1+1+1+2+1) + ボーナス3 = 9点！
                  </p>
                </div>

                <div className="space-y-1">
                  <p className="text-xs text-[#F8F9FA]">例②：お・せ・ち・ん・こ（☆合計＋3点）</p>
                  <div className="flex gap-1 overflow-x-auto">
                    <TutorialCardThumb char="お" star={1} widthPx={38} />
                    <TutorialCardThumb char="せ" star={4} widthPx={38} />
                    <TutorialCardThumb char="ち" star={1} widthPx={38} />
                    <TutorialCardThumb char="ん" star={1} widthPx={38} />
                    <TutorialCardThumb char="こ" star={1} widthPx={38} />
                  </div>
                  <p className="text-[11px] text-[#2ECC71]">
                    この例は ☆(1+4+1+1+1) + ボーナス3 = 11点！
                  </p>
                </div>

                <div className="space-y-1">
                  <p className="text-xs text-[#F8F9FA]">
                    例③：ていーだの・ち・ん・ぽ・きもちよすぎだろ！
                  </p>
                  <div className="flex gap-1 overflow-x-auto">
                    <TutorialCardThumb char="ていーだの" star={4} widthPx={38} />
                    <TutorialCardThumb char="ち" star={1} widthPx={38} />
                    <TutorialCardThumb char="ん" star={1} widthPx={38} />
                    <TutorialCardThumb char="ぽ" star={1} widthPx={38} />
                    <TutorialCardThumb char="きもちよすぎだろ！" star={4} widthPx={38} />
                  </div>
                  <p className="text-[11px] text-[#2ECC71]">
                    この例は ☆(4+1+1+1+4) + ボーナス3 = 14点！
                  </p>
                </div>

                <div className="h-px bg-[#8C6E3B]/40" />
                <p className="text-xs text-[#F8F9FA] whitespace-pre-line">
                  ・お、ち、ん、ち、ん{'\n'}・お、せ、ち、ん、こ{'\n'}・お、も、ち、ん、こ{'\n'}
                  ・ていーだの、ち、ん、ぽ、きもちよすぎだろ！
                </p>
              </div>

              <div className="rounded-md bg-[#050811]/50 border border-[#8C6E3B] p-2.5 space-y-1.5">
                <p className="text-xs font-bold text-[#E5C07B]">【4文字役】(合計☆数)</p>
                <div className="flex items-center gap-1 overflow-x-auto">
                  <TutorialCardThumb char="お" star={2} widthPx={34} />
                  <TutorialCardThumb char="ち" star={1} widthPx={34} />
                  <TutorialCardThumb char="ん" star={2} widthPx={34} />
                  <TutorialCardThumb char="こ" star={1} widthPx={34} />
                  <span className="text-xs text-[#E5C07B] pl-1">例: 6点</span>
                </div>
                <p className="text-xs text-[#F8F9FA] whitespace-pre-line">
                  ・お、ち、ん、こ / お、ち、ん、ぽ{'\n'}・お、ま、ん、こ / ぽ、こ、ち、ん / ち、ん、ち、ん
                </p>
              </div>

              <div className="rounded-md bg-[#050811]/50 border border-[#8C6E3B] p-2.5 space-y-1.5">
                <p className="text-xs font-bold text-[#E5C07B]">【3文字役】(合計☆数)</p>
                <div className="flex items-center gap-1 overflow-x-auto">
                  <TutorialCardThumb char="ち" star={1} widthPx={34} />
                  <TutorialCardThumb char="ん" star={1} widthPx={34} />
                  <TutorialCardThumb char="こ" star={2} widthPx={34} />
                  <span className="text-xs text-[#E5C07B] pl-1">例: 4点</span>
                </div>
                <p className="text-xs text-[#F8F9FA] whitespace-pre-line">
                  ・ち、ん、こ / ち、ん、ぽ{'\n'}・う、ん、ち / う、ん、こ / ま、ん、こ
                </p>
              </div>
            </>
          )}
        </div>

        <div className="flex gap-2">
          {page > 1 && (
            <button
              type="button"
              onClick={() => {
                onButtonSound();
                setPage((p) => p - 1);
              }}
              className="flex-1 min-h-[44px] rounded-md bg-[#101935] border border-[#8C6E3B] text-[#F8F9FA] text-sm font-bold hover:bg-[#1A254B] cursor-pointer"
            >
              前へ
            </button>
          )}
          {page < 3 && (
            <button
              type="button"
              onClick={() => {
                onButtonSound();
                setPage((p) => p + 1);
              }}
              className="flex-1 min-h-[44px] rounded-md bg-[#101935] border border-[#E5C07B] text-[#E5C07B] text-sm font-bold hover:bg-[#1A254B] cursor-pointer"
            >
              {page === 1 ? '次へ（カード一覧）' : '次へ（役一覧）'}
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            onButtonSound();
            onDismiss();
          }}
          className="w-full min-h-[44px] rounded-md bg-[#101935] border-[1.5px] border-[#E5C07B] text-[#F8F9FA] font-bold hover:bg-[#1A254B] cursor-pointer"
        >
          閉じる
        </button>
      </div>
    </div>
  );
};

/* ─── Profile Edit Dialog ─────────────────────────────────────────────────── */

interface ProfileEditDialogProps {
  currentProfile: LocalProfilePrefs;
  currentRating: number;
  onSave: (
    name: string,
    avatarType: 'card' | 'image',
    avatarCardId: string,
    localImagePath: string
  ) => void;
  onDismiss: () => void;
  onButtonSound: () => void;
}

export const ProfileEditDialog: React.FC<ProfileEditDialogProps> = ({
  currentProfile,
  currentRating,
  onSave,
  onDismiss,
  onButtonSound,
}) => {
  const [nameInput, setNameInput] = useState(currentProfile.playerName.slice(0, 10));
  const [selectedType, setSelectedType] = useState<'card' | 'image'>(currentProfile.avatarType);
  const [selectedCardId, setSelectedCardId] = useState(currentProfile.avatarCardId);
  const [selectedImagePath, setSelectedImagePath] = useState(currentProfile.localAvatarImagePath);
  const [isProcessing, setIsProcessing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsProcessing(true);
    const dataUrl = await cropImageFileToDataUrl(file);
    if (dataUrl) {
      setSelectedImagePath(dataUrl);
      setSelectedType('image');
    }
    setIsProcessing(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      onClick={() => {
        onButtonSound();
        onDismiss();
      }}
    >
      <div
        className="w-full max-w-[460px] max-h-[88vh] flex flex-col rounded-[10px] bg-[#0A1128] border-2 border-[#E5C07B] p-4 space-y-3 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <User className="w-5 h-5 text-[#E5C07B]" />
            <h2 className="text-lg font-bold text-[#E5C07B]">プレイヤー設定</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              onButtonSound();
              onDismiss();
            }}
            aria-label="閉じる"
            className="w-10 h-10 flex items-center justify-center text-[#B0B8C8] hover:text-[#F8F9FA] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 pr-1 space-y-3">
          <div className="flex items-center gap-3">
            <PlayerAvatarView
              avatarType={selectedType}
              avatarCardId={selectedCardId}
              localImagePath={selectedImagePath}
              sizePx={58}
            />
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-bold text-[#F8F9FA] truncate">
                {nameInput.trim() || '旅人'}
              </p>
              <p className="text-sm font-bold text-[#E5C07B] tabular-nums">
                現在レート: {currentRating}
              </p>
              <p className="text-[11px] text-[#B0B8C8]">
                {selectedType === 'image'
                  ? '端末画像（ローカル保存）'
                  : 'カードアイコン（オンライン同期）'}
              </p>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs text-[#E5C07B]">プレイヤー名（最大10文字）</label>
            <input
              type="text"
              value={nameInput}
              maxLength={10}
              onChange={(e) => setNameInput(e.target.value.slice(0, 10))}
              className="w-full rounded bg-[#050811] border border-[#8C6E3B] focus:border-[#E5C07B] px-3 py-2 text-sm text-[#F8F9FA] outline-none"
              placeholder="旅人"
            />
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => {
              onButtonSound();
              fileInputRef.current?.click();
            }}
            className={`w-full min-h-[44px] rounded-md border flex items-center justify-center gap-2 text-xs font-bold cursor-pointer transition-colors ${
              selectedType === 'image'
                ? 'border-[#E5C07B] bg-[#E5C07B]/15 text-[#E5C07B]'
                : 'border-[#8C6E3B] bg-[#101935] text-[#E5C07B] hover:bg-[#1A254B]'
            }`}
          >
            <ImageIcon className="w-4 h-4" />
            <span>{isProcessing ? '画像を読み込み中...' : '端末の画像からアイコンを設定'}</span>
          </button>

          <div className="h-px bg-[#8C6E3B]/40" />

          <p className="text-xs font-bold text-[#E5C07B]">好きな札をアイコンにする</p>
          <div className="flex flex-wrap justify-center gap-2">
            {AVATAR_CARD_OPTIONS.map((option) => {
              const isSelected = selectedType === 'card' && selectedCardId === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  title={option.label}
                  onClick={() => {
                    onButtonSound();
                    setSelectedType('card');
                    setSelectedCardId(option.id);
                  }}
                  className={`relative w-[46px] h-[64px] rounded-[3px] overflow-hidden cursor-pointer ${
                    isSelected
                      ? 'border-2 border-[#E5C07B]'
                      : 'border border-[#334166] hover:border-[#8C6E3B]'
                  }`}
                >
                  <img
                    src={option.imageUrl}
                    alt={option.label}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-fill block"
                  />
                  {isSelected && (
                    <div className="absolute inset-0 bg-[#E5C07B]/25 flex items-center justify-center">
                      <Check className="w-5 h-5 text-[#E5C07B]" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => {
              onButtonSound();
              onDismiss();
            }}
            className="flex-1 min-h-[44px] rounded-md bg-[#101935] border border-[#8C6E3B] text-[#F8F9FA] text-sm hover:bg-[#1A254B] cursor-pointer"
          >
            キャンセル
          </button>
          <button
            type="button"
            onClick={() => {
              onButtonSound();
              const cleanName = nameInput.trim().slice(0, 10) || '旅人';
              onSave(cleanName, selectedType, selectedCardId, selectedImagePath);
            }}
            className="flex-1 min-h-[44px] rounded-md bg-[#101935] border-[1.6px] border-[#E5C07B] text-[#E5C07B] text-sm font-bold hover:bg-[#1A254B] cursor-pointer"
          >
            保存する
          </button>
        </div>
      </div>
    </div>
  );
};

/* ─── Announcements Dialog ────────────────────────────────────────────────── */

export const AnnouncementsDialog: React.FC<{
  announcements: AnnouncementItem[];
  onDismiss: () => void;
  onButtonSound: () => void;
}> = ({ announcements, onDismiss, onButtonSound }) => {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      onClick={() => {
        onButtonSound();
        onDismiss();
      }}
    >
      <div
        className="w-full max-w-[460px] max-h-[82vh] flex flex-col rounded-[10px] bg-[#0A1128] border-2 border-[#E5C07B] p-4 space-y-3 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-[#E5C07B]" />
            <h2 className="text-lg font-bold text-[#E5C07B]">お知らせ</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              onButtonSound();
              onDismiss();
            }}
            aria-label="閉じる"
            className="w-10 h-10 flex items-center justify-center text-[#B0B8C8] hover:text-[#F8F9FA] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="h-px bg-[#8C6E3B]/40" />

        <div className="overflow-y-auto flex-1 pr-1 space-y-2.5">
          {announcements.length === 0 ? (
            <p className="text-sm text-[#B0B8C8] text-center py-8">お知らせはありません</p>
          ) : (
            announcements.map((notice) => {
              const catColor =
                notice.category === '重要'
                  ? '#FF4D4D'
                  : notice.category === '更新'
                    ? '#E5C07B'
                    : notice.category === '仕様'
                      ? '#2ECC71'
                      : '#B0B8C8';
              return (
                <div
                  key={notice.id}
                  className="rounded-lg bg-[#101935] border border-[#8C6E3B]/65 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span style={{ color: catColor }} className="font-bold">
                      {notice.category || '案内'}
                    </span>
                    <span className="text-[#B0B8C8]">{notice.publishedLabel}</span>
                  </div>
                  <h3 className="text-sm font-bold text-[#F8F9FA]">{notice.title}</h3>
                  <p className="text-xs text-[#F8F9FA]/85 whitespace-pre-line">{notice.body}</p>
                </div>
              );
            })
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            onButtonSound();
            onDismiss();
          }}
          className="w-full min-h-[44px] rounded-md bg-[#101935] border-[1.5px] border-[#E5C07B] text-[#E5C07B] font-bold hover:bg-[#1A254B] cursor-pointer"
        >
          閉じる
        </button>
      </div>
    </div>
  );
};
