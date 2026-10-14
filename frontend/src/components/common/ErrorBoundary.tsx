// src/components/common/ErrorBoundary.tsx
import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
    this.setState({ errorInfo });
  }

  private handleReload = () => {
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#E6E9EF] text-[#0F172A] flex items-center justify-center p-6 font-sans">
          <div className="max-w-2xl w-full rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-8 shadow-2xl">
            <div className="flex items-center gap-3 text-[#E11D48] mb-4">
              <AlertTriangle className="h-7 w-7" />
              <h1 className="text-xl font-extrabold tracking-tight">Error de Renderizado (Terminal Crash Guard)</h1>
            </div>
            
            <p className="text-sm text-[#64748B] mb-4 font-semibold">
              Se interceptó una excepción en tiempo de ejecución para evitar la caída de la aplicación:
            </p>

            <div className="rounded-xl bg-[#FFF1F2] border border-[#FECDD3] p-4 text-xs text-[#E11D48] overflow-x-auto mb-6">
              <div className="font-extrabold">{this.state.error?.toString()}</div>
              {this.state.errorInfo?.componentStack && (
                <pre className="mt-2 text-[11px] text-[#64748B] whitespace-pre-wrap font-sans">
                  {this.state.errorInfo.componentStack}
                </pre>
              )}
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={this.handleReload}
                className="flex items-center gap-2 rounded-xl bg-[#0052FF] hover:bg-[#0042D0] px-4 py-2 text-xs font-bold text-white transition-all shadow-md"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Recargar Terminal</span>
              </button>
              <button
                onClick={() => this.setState({ hasError: false, error: null, errorInfo: null })}
                className="rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] hover:bg-[#E2E8F0] px-4 py-2 text-xs font-bold text-[#64748B] transition-all"
              >
                Reintentar Renderizado
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
