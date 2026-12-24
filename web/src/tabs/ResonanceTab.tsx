import { useMemo, useState } from 'react';
import { InlineMath } from 'react-katex';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { PeakComparisonRow, ZeroResonancePoint } from './types';
import { runZeroResonance } from './wasmClient';

export const CERTIFIED_ZEROS = [
  14.134725, 21.02204, 25.010858, 30.424876, 32.935062, 37.586178, 40.918719, 43.327073, 48.005151,
  49.773832,
];

export function ResonanceTab() {
  const [resonanceData, setResonanceData] = useState<ZeroResonancePoint[] | null>(null);
  const [resonanceLoading, setResonanceLoading] = useState(false);
  const [resonanceError, setResonanceError] = useState<string | null>(null);
  const [primorialBound, setPrimorialBound] = useState(1000);

  const handleScanZeros = async () => {
    setResonanceLoading(true);
    setResonanceError(null);
    try {
      const data = await runZeroResonance(primorialBound, 12.0, 52.0, 400, 0.15);
      setResonanceData(data);
    } catch (e: any) {
      console.error(e);
      setResonanceError(e?.toString?.() ?? String(e));
    } finally {
      setResonanceLoading(false);
    }
  };

  const peakComparison: PeakComparisonRow[] = useMemo(() => {
    if (!resonanceData || resonanceData.length === 0) return [];
    const peaks = resonanceData.filter((pt) => pt.is_peak);
    if (peaks.length === 0) return [];

    return CERTIFIED_ZEROS.map((g, idx) => {
      const closest = peaks.reduce(
        (best, curr) => (Math.abs(curr.t - g) < Math.abs(best.t - g) ? curr : best),
        peaks[0]
      );
      const absErr = Math.abs(closest.t - g);
      const relErr = (absErr / g) * 100;
      return {
        index: idx + 1,
        certified: g,
        detected: closest.t,
        absError: absErr,
        relError: relErr,
        passed: relErr < 0.5,
      };
    });
  }, [resonanceData]);

  return (
    <div>
      <section
        style={{
          marginBottom: '1.5rem',
          background: '#22232e',
          padding: '1.5rem',
          border: '1px solid #3f3f46',
          borderRadius: '8px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            marginBottom: '1rem',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          <div style={{ maxWidth: '680px' }}>
            <h2
              style={{
                margin: 0,
                fontSize: '15px',
                fontWeight: 700,
                color: '#38bdf8',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              }}
            >
              Weil Explicit-Formula Zero Scanner
            </h2>
            <p
              style={{
                margin: '0.4rem 0 0 0',
                color: '#9ca3af',
                fontSize: '13px',
                lineHeight: '1.85',
              }}
            >
              Evaluates the smoothed Fourier sum of the Weil explicit formula over prime powers{' '}
              <InlineMath math="p^k" />: summing <InlineMath math="\cos(t \ln p^k)" /> with
              Gaussian-damped von Mangoldt weights{' '}
              <InlineMath math="(\ln p / p^{k/2}) e^{-\sigma^2 (\ln p^k)^2 / 2}" /> produces peaks
              at the imaginary parts <InlineMath math="\gamma_n" /> of the non-trivial zeros of{' '}
              <InlineMath math="\zeta(s)" />. This is a standalone classical Fourier reference
              separate from the slice matrices in Tab 1.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
            <label
              htmlFor="prime-cutoff"
              style={{
                fontSize: '11px',
                fontWeight: 600,
                textTransform: 'uppercase',
                color: '#9ca3af',
              }}
            >
              Prime Cutoff
            </label>
            <select
              id="prime-cutoff"
              value={primorialBound}
              onChange={(e) => setPrimorialBound(Number(e.target.value))}
              style={{
                padding: '0.45rem',
                border: '1px solid #4b5563',
                background: '#1e1e24',
                color: '#f3f4f6',
                borderRadius: '4px',
                fontSize: '13px',
              }}
            >
              <option value="199">Primes up to 199</option>
              <option value="500">Primes up to 500</option>
              <option value="1000">Primes up to 1,000</option>
              <option value="3000">Primes up to 3,000</option>
            </select>
            <button
              onClick={handleScanZeros}
              disabled={resonanceLoading}
              style={{
                padding: '0.5rem 1.25rem',
                background: '#10b981',
                color: '#0f172a',
                border: 'none',
                fontWeight: 600,
                cursor: resonanceLoading ? 'not-allowed' : 'pointer',
                borderRadius: '4px',
                fontSize: '13px',
              }}
            >
              {resonanceLoading ? 'Evaluating Sum...' : 'Compute Zero Peaks'}
            </button>
          </div>
        </div>

        {resonanceError && (
          <div
            role="alert"
            style={{
              marginBottom: '1rem',
              padding: '0.75rem 1rem',
              background: '#450a0a',
              color: '#fca5a5',
              border: '1px solid #7f1d1d',
              borderRadius: '4px',
              fontSize: '13px',
            }}
          >
            <strong>Error:</strong>{' '}
            <pre style={{ margin: '0.25rem 0 0 0', whiteSpace: 'pre-wrap', overflowX: 'auto' }}>
              {resonanceError}
            </pre>
          </div>
        )}

        {resonanceData && (
          <div>
            <div style={{ height: '320px', marginTop: '1.25rem' }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={resonanceData} margin={{ top: 20, right: 30, left: 10, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#3f3f46" />
                  <XAxis
                    dataKey="t"
                    type="number"
                    domain={[12, 52]}
                    tick={{ fontSize: 11, fill: '#9ca3af' }}
                    tickFormatter={(val) => Number(val).toFixed(0)}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1e1e24',
                      borderColor: '#3f3f46',
                      color: '#f3f4f6',
                      fontSize: '12px',
                    }}
                    formatter={(val: any) => [Number(val).toFixed(4), 'Smoothed Density R(t)']}
                    labelFormatter={(label: any) => `Height t = ${Number(label).toFixed(2)}`}
                  />
                  {CERTIFIED_ZEROS.map((zero, idx) => (
                    <ReferenceLine
                      key={idx}
                      x={zero}
                      stroke="#ef4444"
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                      label={
                        idx < 5
                          ? { value: `γ${idx + 1}`, fill: '#ef4444', fontSize: 10, position: 'top' }
                          : undefined
                      }
                    />
                  ))}
                  <Line type="monotone" dataKey="density" stroke="#38bdf8" dot={false} strokeWidth={1.5} />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginTop: '0.75rem',
                fontSize: '12px',
                color: '#9ca3af',
                flexWrap: 'wrap',
                gap: '0.5rem',
              }}
            >
              <span>
                Blue curve: Smoothed explicit-formula density <InlineMath math="R(t)" />
              </span>
              <span style={{ color: '#ef4444', fontWeight: 600 }}>
                Red dashed lines: Certified LMFDB zeros (<InlineMath math="\gamma_1 \dots \gamma_{10}" />)
              </span>
            </div>

            {peakComparison.length > 0 && (
              <div
                style={{
                  marginTop: '1.5rem',
                  background: '#1e1e24',
                  border: '1px solid #3f3f46',
                  borderRadius: '6px',
                  overflowX: 'auto',
                }}
              >
                <div
                  style={{
                    padding: '0.75rem 1rem',
                    borderBottom: '1px solid #3f3f46',
                    fontWeight: 600,
                    fontSize: '13px',
                    color: '#e2e8f0',
                  }}
                >
                  Detected Peaks vs. Certified Riemann Zeros
                </div>
                <table
                  style={{
                    width: '100%',
                    borderCollapse: 'collapse',
                    fontSize: '12px',
                    fontFamily: 'monospace',
                  }}
                >
                  <thead>
                    <tr style={{ borderBottom: '1px solid #4b5563', textAlign: 'left', color: '#9ca3af' }}>
                      <th style={{ padding: '0.5rem 1rem' }}>Index (n)</th>
                      <th style={{ padding: '0.5rem 1rem' }}>LMFDB Zero (γₙ)</th>
                      <th style={{ padding: '0.5rem 1rem' }}>Detected Peak (t)</th>
                      <th style={{ padding: '0.5rem 1rem' }}>Abs. Error</th>
                      <th style={{ padding: '0.5rem 1rem' }}>Rel. Error</th>
                      <th style={{ padding: '0.5rem 1rem' }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {peakComparison.map((row) => (
                      <tr key={row.index} style={{ borderBottom: '1px solid #2d2d38' }}>
                        <td style={{ padding: '0.5rem 1rem', color: '#9ca3af' }}>{row.index}</td>
                        <td style={{ padding: '0.5rem 1rem', color: '#ef4444' }}>
                          {row.certified.toFixed(6)}
                        </td>
                        <td style={{ padding: '0.5rem 1rem', color: '#38bdf8' }}>
                          {row.detected.toFixed(6)}
                        </td>
                        <td style={{ padding: '0.5rem 1rem' }}>{row.absError.toFixed(6)}</td>
                        <td style={{ padding: '0.5rem 1rem' }}>{row.relError.toFixed(3)}%</td>
                        <td
                          style={{
                            padding: '0.5rem 1rem',
                            color: row.passed ? '#34d399' : '#fb923c',
                          }}
                        >
                          {row.passed ? '✓ < 0.5%' : '~ Near'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
