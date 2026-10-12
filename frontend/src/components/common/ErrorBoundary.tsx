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
        <div className="min-h-screen bg-[#0B0E14] text-[#F8FAFC] flex items-center justify-center p-6">
          <div className="max-w-2xl w-full rounded-2xl border border-[#F43F5E]/30 bg-[#131722] p-8 shadow-2xl">
            <div className="flex items-center gap-3 text-[#F43F5E] mb-4">
              <AlertTriangle className="h-7 w-7" />
              <h1 className="text-xl font-bold font-mono">Error de Renderizado (Terminal Crash Guard)</h1>
            </div>
            
            <p className="text-sm text-[#94A3B8] mb-4">
              Se interceptó una excepción en tiempo de ejecución para evitar la caída de la aplicación:
            </p>

            <div className="rounded-xl bg-[#0E121A] border border-white/[0.06] p-4 font-mono text-xs text-[#F43F5E] overflow-x-auto mb-6">
              <div className="font-bold">{this.state.error?.toString()}</div>
              {this.state.errorInfo?.componentStack && (
                <pre className="mt-2 text-[11px] text-[#64748B] whitespace-pre-wrap">
                  {this.state.errorInfo.componentStack}
                </pre>
              )}
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={this.handleReload}
                className="flex items-center gap-2 rounded-xl bg-[#2962FF] hover:bg-[#1E4BD8] px-4 py-2 text-xs font-bold text-white transition-all shadow-md"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Recargar Terminal</span>
              </button>
              <button
                onClick={() => this.setState({ hasError: false, error: null, errorInfo: null })}
                className="rounded-xl border border-white/[0.08] bg-[#0E121A] hover:bg-white/[0.04] px-4 py-2 text-xs font-semibold text-[#94A3B8] transition-all"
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
