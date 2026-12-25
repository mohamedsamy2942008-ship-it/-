import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  public state: State = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Unexpected error' };
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-[#080c14] p-6 text-slate-100">
          <div className="max-w-md border border-white/10 bg-[#111827] p-6">
            <h2 className="font-display text-2xl font-bold text-amber-400">GOAL FIGHT</h2>
            <p className="mt-2 text-sm text-slate-300">
              Something went wrong while loading the arena. Please reload to continue.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="mt-5 bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400"
            >
              Reload Game
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
