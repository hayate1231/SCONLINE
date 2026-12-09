import React, { useState } from 'react';
import { ArrowLeft, Globe, UserCheck } from 'lucide-react';
import { signInWithGooglePopup } from '../firebase/auth';

interface AuthScreenProps {
  onBack: () => void;
  onClickSound: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onBack, onClickSound }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSignIn = async () => {
    onClickSound();
    setIsLoading(true);
    setErrorMessage(null);
    try {
      await signInWithGooglePopup();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Googleログインに失敗しました';
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen w-full flex flex-col items-center justify-center p-5 relative"
      style={{
        background: 'radial-gradient(circle at center, #151E3F 0%, #050811 100%)',
      }}
    >
      <button
        type="button"
        onClick={() => {
          onClickSound();
          onBack();
        }}
        aria-label="戻る"
        className="absolute top-4 left-4 w-12 h-12 flex items-center justify-center text-[#E5C07B] hover:bg-[#101935] rounded-lg cursor-pointer"
      >
        <ArrowLeft className="w-6 h-6" />
      </button>

      <div className="w-full max-w-[420px] rounded-2xl bg-[#0A1128] border-[1.5px] border-[#E5C07B] p-6 flex flex-col items-center text-center space-y-4 shadow-2xl">
        <Globe className="w-11 h-11 text-[#E5C07B]" />
        <h1 className="text-xl font-bold text-[#E5C07B]">オンライン対戦ログイン</h1>
        <p className="text-sm text-[#B0B8C8]">
          合言葉ルーム対戦やランダムマッチを行うには、Googleアカウントでサインインしてください。
        </p>

        <button
          type="button"
          disabled={isLoading}
          onClick={handleSignIn}
          className="w-full min-h-[52px] rounded-lg bg-[#101935] border-[1.5px] border-[#E5C07B] text-[#F8F9FA] font-bold flex items-center justify-center gap-2.5 hover:bg-[#1A254B] transition-colors cursor-pointer disabled:opacity-60"
        >
          <UserCheck className="w-5 h-5 text-[#E5C07B]" />
          <span>{isLoading ? '認証中...' : 'Googleでサインイン'}</span>
        </button>

        {errorMessage && (
          <div className="w-full rounded-lg bg-[#FF4D4D]/15 border border-[#FF4D4D]/50 p-2.5 text-xs text-[#FF4D4D] text-left">
            {errorMessage}
          </div>
        )}

        <p className="text-[11px] text-[#B0B8C8]/80">
          オフラインCPU戦はログイン不要で遊べます
        </p>
      </div>
    </div>
  );
};
