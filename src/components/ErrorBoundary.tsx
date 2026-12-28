import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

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
    let readable = error.message || 'Ocurrió un error inesperado.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string; path?: string };
      if (parsed && parsed.error) {
        if (parsed.error.toLowerCase().includes('permission') || parsed.error.toLowerCase().includes('insufficient')) {
          readable = 'No tienes permisos suficientes para realizar esta operación en Cloud Firestore.';
        } else if (parsed.error.toLowerCase().includes('quota')) {
          readable = 'Se alcanzó el límite diario gratuito de Cloud Firestore. Intenta nuevamente mañana.';
        } else {
          readable = `${parsed.error}${parsed.path ? ` (${parsed.path})` : ''}`;
        }
      }
    } catch {
      // Keep original message
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FBF8F4] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white rounded-2xl border border-[#E7DDD2] p-8 text-center shadow-[0_12px_36px_rgba(59,47,42,0.06)]">
            <div className="w-12 h-12 rounded-full bg-[#F6ECEA] text-[#C4938E] mx-auto flex items-center justify-center mb-4">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h1 className="font-editorial text-3xl font-semibold text-[#3B2F2A] mb-2">
              Algo no salió como esperábamos
            </h1>
            <p className="text-sm text-[#6E5D55] leading-relaxed mb-6">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#3B2F2A] text-white text-sm font-medium hover:bg-[#52433C] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
