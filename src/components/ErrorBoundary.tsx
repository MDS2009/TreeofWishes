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
      message: error.message || 'Произошла непредвиденная ошибка.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('ErrorBoundary caught:', error);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex h-dvh w-full items-center justify-center bg-[#363d49] p-6 text-[#232a45]">
          <div className="w-full max-w-md rounded-2xl border border-[#d9cdb8] bg-[#fff8ec] p-6 text-center shadow-xl">
            <h1 className="font-display mb-2 text-2xl text-[#c73549]">
              Что-то пошло не так
            </h1>
            <p className="mb-5 text-sm leading-relaxed text-[#464e66]">
              Не удалось отобразить сцену или загрузить данные. Попробуйте обновить страницу.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-full bg-[#2f8f6b] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#247254]"
            >
              Обновить страницу
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
