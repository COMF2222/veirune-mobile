import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = { children: ReactNode };
type State = { error: Error | null };

/** Keeps a render failure from turning the whole app into a blank screen. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Veirune interface error", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    const ru = (document.documentElement.lang || navigator.language).startsWith("ru");
    return (
      <div className="fatal-screen" role="alert">
        <div className="fatal-card">
          <span className="fatal-icon" aria-hidden="true">♪</span>
          <h1>{ru ? "Что-то пошло не так" : "Something went wrong"}</h1>
          <p>
            {ru
              ? "Интерфейс столкнулся с ошибкой. Музыка и данные не потеряны — попробуй восстановить экран."
              : "The interface hit an error. Your music and data are safe — try restoring the screen."}
          </p>
          <button className="primary" onClick={() => window.location.reload()}>
            {ru ? "Перезапустить" : "Reload"}
          </button>
          <button
            className="secondary-button"
            onClick={() => this.setState({ error: null })}
          >
            {ru ? "Продолжить" : "Continue"}
          </button>
          <details>
            <summary>{ru ? "Технические детали" : "Technical details"}</summary>
            <code>{this.state.error.message}</code>
          </details>
        </div>
      </div>
    );
  }
}
