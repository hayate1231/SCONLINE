import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || '予期しないエラーが発生しました。' };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full bg-[#050811] text-[#F8F9FA] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#0A1128] border border-[#FF4D4D] rounded-xl p-6 text-center space-y-4">
            <h2 className="text-xl font-bold text-[#FF4D4D]">エラーが発生しました</h2>
            <p className="text-sm text-[#B0B8C8] break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 px-4 bg-[#101935] border border-[#E5C07B] text-[#E5C07B] font-bold rounded hover:bg-[#1A254B] transition-colors cursor-pointer"
            >
              再読み込みする
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
