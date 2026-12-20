import React from 'react';
import { ShieldAlert, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error): void {
    console.error('NK STORE ErrorBoundary:', error);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-screen bg-[#08080a] text-[#f5f3ee] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#14151b] border border-[#d9a94e]/25 p-8 text-center">
          <ShieldAlert className="w-10 h-10 text-[#d9a94e] mx-auto mb-4" />
          <h1 className="font-[var(--font-display)] text-xl font-semibold mb-2">Something went wrong</h1>
          <p className="text-sm text-[#b4b0a7] mb-6 break-words">
            Please refresh the page to return to NK STORE.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#d9a94e] text-[#08080a] font-semibold text-sm hover:bg-[#ecc472] transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            Reload Store
          </button>
        </div>
      </div>
    );
  }
}
