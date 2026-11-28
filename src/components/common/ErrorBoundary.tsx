import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred in the dashboard.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('Parksy Dashboard ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#f6f8f6] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#e4e9e4] rounded-2xl p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-[#10291a]">Something went wrong</h2>
            <p className="mt-2 text-sm text-[#4a5b50] leading-relaxed">
              We hit an unexpected issue while loading your Parksy workspace. Your saved data is safe.
            </p>
            <p className="mt-3 text-xs font-mono text-[#6b7c71] bg-[#f4f6f4] p-2.5 rounded-lg break-words">
              {this.state.message.slice(0, 240)}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
              }}
              className="mt-4 px-4 py-2 text-sm font-medium rounded-lg bg-[#10291a] text-white hover:bg-[#1a3e28] transition-colors"
            >
              Try again
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
