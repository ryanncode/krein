import type { CSSProperties } from 'react';

export const toyStyles = {
  card: {
    background: '#27272a',
    border: '1px solid #3f3f46',
    borderRadius: '8px',
    padding: '1.25rem',
  } as CSSProperties,

  panel: {
    background: '#1e1e24',
    border: '1px solid #3f3f46',
    borderRadius: '6px',
    padding: '1rem',
  } as CSSProperties,

  sectionTitle: {
    fontSize: '14px',
    margin: '0 0 0.75rem 0',
    textTransform: 'uppercase' as const,
    color: '#e2e8f0',
    letterSpacing: '0.05em',
  } as CSSProperties,

  label: {
    fontSize: '11px',
    fontWeight: 600,
    textTransform: 'uppercase' as const,
    color: '#9ca3af',
  } as CSSProperties,

  input: {
    padding: '0.45rem 0.6rem',
    border: '1px solid #4b5563',
    borderRadius: '4px',
    background: '#1e1e24',
    color: '#f3f4f6',
    fontFamily: 'monospace',
    fontSize: '13px',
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
    color: '#f3f4f6',
    background: '#374151',
    padding: '0.15rem 0.35rem',
    borderRadius: '4px',
    fontSize: '12px',
    fontFamily: 'monospace',
  } as CSSProperties,

  table: {
    width: '100%',
    borderCollapse: 'collapse' as const,
    fontSize: '12px',
    fontFamily: 'monospace',
  } as CSSProperties,

  th: {
    padding: '0.5rem 0.75rem',
    borderBottom: '1px solid #4b5563',
    textAlign: 'left' as const,
    color: '#9ca3af',
    fontWeight: 600,
  } as CSSProperties,

  td: {
    padding: '0.45rem 0.75rem',
    borderBottom: '1px solid #2d2d38',
    color: '#e2e8f0',
  } as CSSProperties,
};

export function metricCardStyle(accentColor = '#3f3f46'): CSSProperties {
  return {
    background: '#1e1e24',
    border: `1px solid ${accentColor}`,
    borderRadius: '6px',
    padding: '0.75rem 1rem',
    minWidth: '140px',
    flex: '1 1 150px',
  };
}
