import { Component, type ReactNode, useState } from 'react';
import 'katex/dist/katex.min.css';
import { InlineMath } from 'react-katex';
import { AlpogeToyTab } from './alpoge_toy/AlpogeToyTab';
import { Order6PositivityTab } from './tabs/Order6PositivityTab';
import { ResonanceTab } from './tabs/ResonanceTab';
import { TheoryTab } from './tabs/TheoryTab';
import { TraversalTab } from './tabs/TraversalTab';
import type { AppTabId } from './tabs/types';

class AppErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            padding: '1.5rem',
            background: '#450a0a',
            color: '#fca5a5',
            border: '1px solid #7f1d1d',
            borderRadius: '8px',
            margin: '1rem 0',
          }}
        >
          <strong>Render Error:</strong>
          <pre style={{ margin: '0.5rem 0 0 0', whiteSpace: 'pre-wrap', overflowX: 'auto' }}>
            {this.state.error.message}
          </pre>
        </div>
      );
    }
    return this.props.children;
  }
}

const TAB_ITEMS: ReadonlyArray<{ id: AppTabId; label: string }> = [
  { id: 'traversal', label: 'Slice Operator & Spacing' },
  { id: 'resonance', label: 'Weil Explicit Formula' },
  { id: 'alpoge_toy', label: 'GRH Prototype' },
  { id: 'order6_positivity', label: 'Order-6 Positivity' },
  { id: 'theory', label: 'Mathematical Guide' },
];

const VALID_TABS = new Set<string>(TAB_ITEMS.map((t) => t.id));

function getInitialTab(): AppTabId {
  if (typeof window === 'undefined') return 'traversal';
  const params = new URLSearchParams(window.location.search);
  const qTab = params.get('tab');
  if (qTab && VALID_TABS.has(qTab)) {
    return qTab as AppTabId;
  }
  if (window.location.hash === '#alpoge_toy' || params.has('preset') || params.has('subtab')) {
    return 'alpoge_toy';
  }
  return 'traversal';
}

function App() {
  const [activeTab, setActiveTab] = useState<AppTabId>(getInitialTab);

  const selectTab = (next: AppTabId) => {
    setActiveTab(next);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', next);
      if (next !== 'alpoge_toy') {
        url.searchParams.delete('subtab');
        url.searchParams.delete('preset');
      }
      window.history.replaceState({}, '', url.toString());
    }
  };

  return (
    <AppErrorBoundary>
      <div
        style={{
          fontFamily: 'system-ui, -apple-system, sans-serif',
          padding: 'clamp(1rem, 3vw, 2rem)',
          maxWidth: '1200px',
          margin: '0 auto',
          color: '#f3f4f6',
          background: '#1e1e24',
          minHeight: '100vh',
        }}
      >
        <header
          style={{
            borderBottom: '2px solid #3f3f46',
            marginBottom: '1.5rem',
            paddingBottom: '1rem',
          }}
        >
          <h1
            style={{
              fontSize: '24px',
              margin: 0,
              fontWeight: 700,
              letterSpacing: '-0.5px',
              color: '#ffffff',
            }}
          >
            Krein Spectral Explorer
          </h1>
          <p
            style={{
              margin: '0.5rem 0 1rem 0',
              color: '#9ca3af',
              fontSize: '14px',
              lineHeight: '1.5',
            }}
          >
            Interactive browser workbench for discrete <InlineMath math="J" />-self-adjoint
            divisibility operators, the Weil explicit formula for Riemann zeta zeros, the
            Alpöge finite-field GRH prototype, and the Order-6 Skolem positivity critical wall.
          </p>
          <div
            style={{
              display: 'flex',
              gap: '0.75rem',
              fontSize: '13px',
              alignItems: 'center',
              flexWrap: 'wrap',
            }}
          >
            <a
              href="https://thing.rodeo/tensor-sieve/"
              target="_blank"
              rel="noreferrer"
              style={{ color: '#38bdf8', textDecoration: 'none' }}
            >
              Research Article
            </a>
            <span style={{ color: '#52525b' }}>|</span>
            <a
              href="https://github.com/ryanncode/krein"
              target="_blank"
              rel="noreferrer"
              style={{ color: '#38bdf8', textDecoration: 'none' }}
            >
              Krein Engine (Rust/WASM)
            </a>
            <span style={{ color: '#52525b' }}>|</span>
            <a
              href="https://github.com/ryanncode/tensor-sieve"
              target="_blank"
              rel="noreferrer"
              style={{ color: '#38bdf8', textDecoration: 'none' }}
            >
              Tensor-Sieve Formalization (Lean 4)
            </a>
          </div>
        </header>

        <nav
          aria-label="Primary workbench views"
          style={{
            display: 'flex',
            gap: '0.5rem',
            marginBottom: '1.5rem',
            borderBottom: '1px solid #3f3f46',
            paddingBottom: '0.75rem',
            flexWrap: 'wrap',
          }}
        >
          {TAB_ITEMS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => selectTab(tab.id)}
              style={{
                padding: '0.6rem 1.25rem',
                background: activeTab === tab.id ? '#38bdf8' : '#27272a',
                color: activeTab === tab.id ? '#0f172a' : '#d4d4d8',
                border: 'none',
                borderRadius: '6px',
                fontWeight: 600,
                cursor: 'pointer',
                fontSize: '13px',
                transition: 'all 0.15s ease',
              }}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {activeTab === 'traversal' && <TraversalTab />}
        {activeTab === 'resonance' && <ResonanceTab />}
        {activeTab === 'alpoge_toy' && <AlpogeToyTab />}
        {activeTab === 'order6_positivity' && <Order6PositivityTab />}
        {activeTab === 'theory' && <TheoryTab />}
      </div>
    </AppErrorBoundary>
  );
}

export default App;
