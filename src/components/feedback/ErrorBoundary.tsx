import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  public state: ErrorBoundaryState = {
    hasError: false,
  };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Erro inesperado na aplicação:', error, info.componentStack);
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex min-h-screen flex-col items-center justify-center bg-[#0c0c0e] px-6 text-center text-[#f8f5f0]"
        >
          <h1 className="text-xl font-semibold">
            Ocorreu um erro inesperado
          </h1>
          <p className="mt-2 max-w-md text-sm text-[#a1a1aa]">
            Recarregue a página para tentar novamente. Se o problema persistir,
            entre em contato com o suporte.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 rounded-lg bg-[#dc2626] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#b91c1c]"
          >
            Recarregar página
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
