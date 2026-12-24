import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { applyRememberedTheme } from './theme';
import './base.css';

class ErrorScreen extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="skeleton" role="alert">
        <p>This page hit a problem. Your data is safe.</p>
        <button className="btn" onClick={() => location.reload()}>Reload</button>
      </div>
    );
  }
}

export function mount(node: ReactNode) {
  applyRememberedTheme();
  createRoot(document.getElementById('root')!).render(<StrictMode><ErrorScreen>{node}</ErrorScreen></StrictMode>);
}
