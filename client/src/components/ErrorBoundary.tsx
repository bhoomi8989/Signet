import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { SignetWaxSeal } from './SignetLogo.tsx';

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
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  override componentDidCatch(_error: Error, _info: React.ErrorInfo) {
    // Captured in getDerivedStateFromError for fallback rendering
  }

  handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen parchment-surface flex items-center justify-center p-6">
          <div className="notary-card max-w-lg w-full p-8 text-center space-y-5">
            <div className="flex justify-center">
              <SignetWaxSeal size={56} />
            </div>
            <div className="inline-flex items-center gap-2 text-[#7A1F2B] dark:text-[#E26D7B] font-stamp text-sm uppercase tracking-wider">
              <AlertTriangle className="w-4 h-4" />
              Ledger View Interrupted
            </div>
            <h1 className="font-display text-2xl font-bold text-[#1B2A41] dark:text-[#F5EFE0]">
              Something went wrong on this page
            </h1>
            <p className="text-sm text-[#4B5568] dark:text-[#C7B99E]">
              {this.state.message}
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={this.handleReset}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-sm font-medium rounded transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Try Again
              </button>
              <a
                href="/"
                className="px-5 py-2.5 border border-[#B8913F]/50 text-[#1B2A41] dark:text-[#F5EFE0] text-sm font-medium rounded hover:bg-[#ECE3CE] dark:hover:bg-[#292019] transition-colors"
              >
                Return Home
              </a>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
