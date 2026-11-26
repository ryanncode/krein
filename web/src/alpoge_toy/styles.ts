import type { CSSProperties } from 'react';

export const toyStyles = {
  card: {
    background: '#24252e',
    border: '1px solid #32333f',
    borderRadius: '8px',
    padding: '1.1rem 1.25rem',
  } as CSSProperties,

  panel: {
    background: '#1a1b22',
    border: '1px solid #2b2c36',
    borderRadius: '6px',
    padding: '0.85rem 1rem',
  } as CSSProperties,

  sectionTitle: {
    fontSize: '15px',
    fontWeight: 600,
    margin: '0 0 0.6rem 0',
    color: '#f1f5f9',
    letterSpacing: '-0.01em',
  } as CSSProperties,

  label: {
    fontSize: '11px',
    fontWeight: 600,
    color: '#9ca3af',
  } as CSSProperties,

  input: {
    padding: '0.4rem 0.6rem',
    border: '1px solid #3f414e',
    borderRadius: '5px',
    background: '#181920',
    color: '#f3f4f6',
    fontFamily: 'monospace',
    fontSize: '12px',
  } as CSSProperties,

  buttonPrimary: {
    padding: '0.55rem 1.25rem',
    background: '#38bdf8',
    color: '#0f172a',
    border: 'none',
    borderRadius: '6px',
    fontWeight: 700,
    cursor: 'pointer',
    fontSize: '13px',
  } as CSSProperties,

  codeChip: {
    color: '#e5e7eb',
    background: '#2b2d38',
    padding: '0.15rem 0.4rem',
    borderRadius: '4px',
    fontSize: '11px',
    fontFamily: 'monospace',
  } as CSSProperties,

  detailsBox: {
    background: '#1e1f27',
    border: '1px solid #2e2f3a',
    borderRadius: '8px',
    padding: '0.75rem 1rem',
  } as CSSProperties,

  detailsSummary: {
    cursor: 'pointer',
    fontSize: '13px',
    fontWeight: 600,
    color: '#cbd5e1',
    userSelect: 'none' as const,
  } as CSSProperties,

  takeawayBar: (accent = '#10b981'): CSSProperties => ({
    marginTop: '0.85rem',
    padding: '0.55rem 0.85rem',
    borderRadius: '5px',
    background: '#1a1b22',
    borderLeft: `3px solid ${accent}`,
    fontSize: '12.5px',
    color: '#e2e8f0',
    lineHeight: 1.5,
  }),

  table: {
    width: '100%',
    borderCollapse: 'collapse' as const,
    fontSize: '12px',
    fontFamily: 'monospace',
  } as CSSProperties,

  th: {
    padding: '0.5rem 0.75rem',
    borderBottom: '1px solid #383a47',
    textAlign: 'left' as const,
    color: '#9ca3af',
    fontWeight: 600,
  } as CSSProperties,

  td: {
    padding: '0.45rem 0.75rem',
    borderBottom: '1px solid #292a34',
    color: '#e2e8f0',
  } as CSSProperties,
};

export function metricCardStyle(accentColor?: string): CSSProperties {
  return {
    background: '#1a1b22',
    border: '1px solid #2e2f3a',
    borderTop: accentColor ? `2px solid ${accentColor}` : '1px solid #2e2f3a',
    borderRadius: '6px',
    padding: '0.7rem 0.9rem',
    minWidth: '140px',
    flex: '1 1 150px',
  };
}
