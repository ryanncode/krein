import { useMemo, useState } from 'react';
import { InlineMath } from 'react-katex';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { GUEDataPoint, SpacingStats } from './types';
import { runSliceTraversal } from './wasmClient';

const U64_MAX_BIGINT = 18446744073709551615n;

export function validateStartInteger(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return 'Enter an integer N from 2 to 18446744073709551615.';
  }
  if (!/^\d+$/.test(trimmed)) {
    return `Invalid N "${trimmed}": digits 0–9 only (2 to 18446744073709551615).`;
  }
  try {
    const parsed = BigInt(trimmed);
    if (parsed < 2n) {
      return `N must be at least 2 (got ${trimmed}).`;
    }
    if (parsed > U64_MAX_BIGINT) {
      return 'N exceeds max supported uint64 (18446744073709551615).';
    }
  } catch {
    return `Invalid integer "${trimmed}".`;
  }
  return null;
}

export function TraversalTab() {
  const [startVal, setStartVal] = useState('27720000');
  const [maxSteps, setMaxSteps] = useState(20);
  const [result, setResult] = useState<GUEDataPoint[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [startValError, setStartValError] = useState<string | null>(null);
  const [logs, setLogs] = useState<string[]>([]);
  const [beta, setBeta] = useState<number>(0.5);
  const [timeT, setTimeT] = useState<number>(14.134);
  const [currentPage, setCurrentPage] = useState(1);
  const [showUnobservable, setShowUnobservable] = useState(false);

  const handleCompute = async () => {
    const fieldErr = validateStartInteger(startVal);
    setStartValError(fieldErr);
    if (fieldErr) {
      setErrorMsg(null);
      return;
    }
    if (!Number.isFinite(maxSteps) || !Number.isFinite(beta) || !Number.isFinite(timeT)) {
      setErrorMsg('Slice Depth, Weight Exponent (β), and Phase Parameter (t) must be finite numbers.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setLogs([]);
    try {
      const res = await runSliceTraversal(startVal.trim(), maxSteps, beta, timeT, (msg) => {
        setLogs((prev) => [...prev, msg]);
      });
      setResult(res);
      setCurrentPage(1);
    } catch (e: any) {
      console.error(e);
      setErrorMsg(e?.toString?.() ?? String(e));
    } finally {
      setLoading(false);
    }
  };

  const spacingStats: SpacingStats | null = useMemo(() => {
    if (!result) return null;
    const byLevel = new Map<number, number[]>();
    result.forEach((pt) => {
      if (!showUnobservable && !pt.is_observable) return;
      if (Math.abs(pt.complex_im) < 1e-8) {
        const arr = byLevel.get(pt.level) ?? [];
        arr.push(pt.real_re);
        byLevel.set(pt.level, arr);
      }
    });
    const ratios: number[] = [];
    byLevel.forEach((vals) => {
      const sorted = [...vals].sort((a, b) => a - b);
      const uniq: number[] = [];
      for (const v of sorted) {
        if (uniq.length === 0 || Math.abs(v - uniq[uniq.length - 1]) > 1e-8) {
          uniq.push(v);
        }
      }
      if (uniq.length >= 3) {
        const s: number[] = [];
        for (let i = 0; i + 1 < uniq.length; i++) s.push(uniq[i + 1] - uniq[i]);
        for (let i = 0; i + 1 < s.length; i++) {
          const hi = Math.max(s[i], s[i + 1]);
          const lo = Math.min(s[i], s[i + 1]);
          if (hi > 1e-8) ratios.push(lo / hi);
        }
      }
    });
    if (ratios.length === 0) return null;
    const meanR = ratios.reduce((a, b) => a + b, 0) / ratios.length;
    const benchmarks = [
      { label: 'Poisson', val: 0.3863 },
      { label: 'GOE', val: 0.5307 },
      { label: 'GUE', val: 0.5996 },
      { label: 'Rigid', val: 1.0 },
    ];
    const nearest = benchmarks.reduce((best, cur) =>
      Math.abs(cur.val - meanR) < Math.abs(best.val - meanR) ? cur : best
    );
    return { meanR, sampleCount: ratios.length, nearest: nearest.label };
  }, [result, showUnobservable]);

  const histogramData = useMemo(() => {
    if (!result) return [];
    const spacingCounts: Record<number, number> = {};

    result.forEach((pt) => {
      if (!showUnobservable && !pt.is_observable) return;
      if (pt.eigenvalue_spacing > 0) {
        const bin = Math.round(pt.eigenvalue_spacing * 10) / 10;
        spacingCounts[bin] = (spacingCounts[bin] || 0) + 1;
      }
    });

    return Object.keys(spacingCounts)
      .map(Number)
      .sort((a, b) => a - b)
      .map((spacing) => ({
        spacing: spacing.toFixed(1),
        count: spacingCounts[spacing],
      }));
  }, [result, showUnobservable]);

  const filteredRows = useMemo(
    () => (result ? result.filter((row) => showUnobservable || row.is_observable) : []),
    [result, showUnobservable]
  );
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / 100));

  return (
    <div>
      <section
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
          marginBottom: '1.5rem',
          background: '#2a2b36',
          padding: '1.5rem',
          border: '1px solid #3f3f46',
          borderRadius: '8px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <h2
            style={{
              fontSize: '14px',
              margin: 0,
              textTransform: 'uppercase',
              color: '#e2e8f0',
              letterSpacing: '0.05em',
            }}
          >
            Operator Parameters
          </h2>
          <label
            htmlFor="show-unobservable"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              fontSize: '12px',
              fontWeight: 600,
              color: '#9ca3af',
              cursor: 'pointer',
            }}
          >
            <span>Include Negative &amp; Complex Modes</span>
            <input
              id="show-unobservable"
              type="checkbox"
              checked={showUnobservable}
              onChange={(e) => {
                setShowUnobservable(e.target.checked);
                setCurrentPage(1);
              }}
              style={{ cursor: 'pointer' }}
            />
          </label>
        </div>

        <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            <label
              htmlFor="start-val"
              style={{ fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', color: '#9ca3af' }}
            >
              Starting Integer (N)
            </label>
            <input
              id="start-val"
              type="text"
              value={startVal}
              aria-invalid={startValError !== null}
              aria-describedby="start-val-help"
              onChange={(e) => {
                const nextVal = e.target.value;
                setStartVal(nextVal);
                setStartValError(validateStartInteger(nextVal));
              }}
              style={{
                padding: '0.5rem',
                border: `1px solid ${startValError ? '#ef4444' : '#4b5563'}`,
                width: '195px',
                fontFamily: 'monospace',
                background: '#1e1e24',
                color: '#f3f4f6',
                borderRadius: '4px',
              }}
            />
            <span
              id="start-val-help"
              style={{
                fontSize: '11px',
                color: startValError ? '#fca5a5' : '#9ca3af',
                maxWidth: '220px',
                lineHeight: 1.35,
              }}
            >
              {startValError ?? 'Integer 2 to 18446744073709551615'}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            <label
              htmlFor="max-steps"
              style={{ fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', color: '#9ca3af' }}
            >
              Slice Depth
            </label>
            <input
              id="max-steps"
              type="number"
              value={maxSteps}
              onChange={(e) => setMaxSteps(Number(e.target.value))}
              style={{
                padding: '0.5rem',
                border: '1px solid #4b5563',
                width: '90px',
                fontFamily: 'monospace',
                background: '#1e1e24',
                color: '#f3f4f6',
                borderRadius: '4px',
              }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <label
                htmlFor="beta-val"
                style={{ fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', color: '#9ca3af' }}
              >
                Weight Exponent <span style={{ textTransform: 'none' }}>(β)</span>
              </label>
              <span
                style={{
                  fontSize: '10px',
                  padding: '0.15rem 0.4rem',
                  borderRadius: '4px',
                  fontWeight: 600,
                  background:
                    Math.abs(beta - 0.5) < 0.001
                      ? '#0369a1'
                      : beta >= 0.875
                      ? '#065f46'
                      : '#854d0e',
                  color:
                    Math.abs(beta - 0.5) < 0.001
                      ? '#7dd3fc'
                      : beta >= 0.875
                      ? '#6ee7b7'
                      : '#fde047',
                }}
              >
                {Math.abs(beta - 0.5) < 0.001
                  ? 'β = 1/2 (Critical)'
                  : beta < 0.5
                  ? 'β < 1/2'
                  : beta >= 11 / 12
                  ? 'β ≥ 11/12'
                  : beta >= 7 / 8
                  ? 'β ≥ 7/8'
                  : '1/2 < β < 7/8'}
              </span>
            </div>
            <input
              id="beta-val"
              type="number"
              step="0.01"
              value={beta}
              onChange={(e) => setBeta(Number(e.target.value))}
              style={{
                padding: '0.5rem',
                border: '1px solid #4b5563',
                width: '120px',
                fontFamily: 'monospace',
                background: '#1e1e24',
                color: '#f3f4f6',
                borderRadius: '4px',
              }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            <label
              htmlFor="time-t"
              style={{ fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', color: '#9ca3af' }}
            >
              Phase Parameter <span style={{ textTransform: 'none' }}>(t)</span>
            </label>
            <input
              id="time-t"
              type="number"
              step="0.01"
              value={timeT}
              onChange={(e) => setTimeT(Number(e.target.value))}
              style={{
                padding: '0.5rem',
                border: '1px solid #4b5563',
                width: '100px',
                fontFamily: 'monospace',
                background: '#1e1e24',
                color: '#f3f4f6',
                borderRadius: '4px',
              }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            <label
              htmlFor="preset-select"
              style={{ fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', color: '#9ca3af' }}
            >
              Composite Presets
            </label>
            <select
              id="preset-select"
              value={`${startVal},${maxSteps}`}
              onChange={(e) => {
                if (e.target.value) {
                  const [val, depth] = e.target.value.split(',');
                  setStartVal(val);
                  setStartValError(validateStartInteger(val));
                  setMaxSteps(Number(depth));
                }
              }}
              style={{
                padding: '0.5rem',
                border: '1px solid #4b5563',
                width: '180px',
                background: '#1e1e24',
                color: '#f3f4f6',
                borderRadius: '4px',
              }}
            >
              <option value="">Select preset...</option>
              <option value="27720000,20">27,720,000 (depth 20)</option>
              <option value="510510,10">Primorial 17# (510,510)</option>
              <option value="720720,15">Highly Composite (720,720)</option>
              <option value="3628800,20">10! (3,628,800)</option>
              <option value="6469693230,15">Primorial 29# (~6.5×10⁹)</option>
              <option value="200560490130,15">Primorial 31# (~2.0×10¹¹)</option>
            </select>
          </div>

          <button
            onClick={handleCompute}
            disabled={loading}
            style={{
              alignSelf: 'center',
              marginTop: '0.4rem',
              padding: '0.55rem 1.5rem',
              background: '#38bdf8',
              color: '#0f172a',
              border: 'none',
              fontWeight: 600,
              cursor: loading ? 'not-allowed' : 'pointer',
              borderRadius: '4px',
            }}
          >
            {loading ? 'Computing Spectrum...' : 'Run Operator'}
          </button>
        </div>
        {errorMsg && (
          <div
            role="alert"
            style={{
              padding: '0.75rem 1rem',
              background: '#450a0a',
              color: '#fca5a5',
              border: '1px solid #7f1d1d',
              borderRadius: '4px',
              fontSize: '13px',
            }}
          >
            <strong>Run failed (previous results preserved):</strong>{' '}
            <pre style={{ margin: '0.25rem 0 0 0', whiteSpace: 'pre-wrap', overflowX: 'auto' }}>
              {errorMsg}
            </pre>
          </div>
        )}
      </section>

      <div
        style={{
          marginBottom: '1.5rem',
          padding: '1rem 1.25rem',
          background: '#1e1e24',
          borderLeft: '4px solid #059669',
          color: '#d4d4d8',
          fontSize: '13px',
          lineHeight: '1.6',
          borderRadius: '0 8px 8px 0',
        }}
      >
        <h4
          style={{
            margin: '0 0 0.4rem 0',
            color: '#34d399',
            textTransform: 'uppercase',
            letterSpacing: '0.5px',
            fontSize: '11px',
          }}
        >
          How This Computation Works
        </h4>
        <p style={{ margin: '0 0 0.5rem 0' }}>
          Starting from <InlineMath math="N" />, each downward step divides every integer in the
          current level by each of its distinct prime factors. On each level, the engine builds a
          Hermitian matrix <InlineMath math="H" /> whose entries depend on shared prime factors{' '}
          <InlineMath math="\gcd(a,b)" /> and <InlineMath math="p" />
          -adic valuation distance <InlineMath math="d(a,b)" />, applies the parity sign matrix{' '}
          <InlineMath math="J = \operatorname{diag}((-1)^{\Omega(x)})" /> to form{' '}
          <InlineMath math="C = JH" />, and diagonalizes <InlineMath math="C" /> in WebAssembly.
        </p>
        <ul
          style={{
            margin: 0,
            paddingLeft: '1.25rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.2rem',
          }}
        >
          <li>
            <strong style={{ color: '#f3f4f6' }}>Starting Integer (N):</strong> Highly composite
            numbers and primorials produce wide intermediate slices with many interacting divisors.
          </li>
          <li>
            <strong style={{ color: '#f3f4f6' }}>Weight Exponent (β) &amp; Phase (t):</strong>{' '}
            <InlineMath math="\beta = 0.5" /> leaves <InlineMath math="H" /> unscaled; other values
            apply weight <InlineMath math="(ab)^{-(\beta-1/2)/2}" />. The phase{' '}
            <InlineMath math="t" /> evaluates the per-node Dirichlet term{' '}
            <InlineMath math="x^{-\beta} e^{-it \ln x}" /> shown in the Dirichlet Re and Dirichlet
            Im columns.
          </li>
          <li>
            <strong style={{ color: '#f3f4f6' }}>Spacing Ratio ⟨r⟩:</strong> Measures consecutive
            gap ratios <InlineMath math="\min(s_n, s_{n+1}) / \max(s_n, s_{n+1})" /> within each
            slice and compares the mean against Poisson (0.386), GOE (0.531), and GUE (0.600).
          </li>
        </ul>
      </div>

      {loading && logs.length > 0 && (
        <div
          style={{
            padding: '1rem',
            background: '#2a2b36',
            border: '1px solid #3f3f46',
            fontFamily: 'monospace',
            fontSize: '12px',
            color: '#9ca3af',
            height: '140px',
            overflowY: 'auto',
            borderRadius: '4px',
            marginBottom: '1.5rem',
          }}
        >
          {logs.map((log, i) => (
            <div key={i}>{log}</div>
          ))}
        </div>
      )}

      {result && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '1.5rem' }}>
          <div
            style={{
              border: '1px solid #3f3f46',
              padding: '1.5rem',
              background: '#2a2b36',
              borderRadius: '8px',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '0.75rem',
                marginBottom: '1rem',
              }}
            >
              <h2
                style={{
                  fontSize: '15px',
                  margin: 0,
                  textTransform: 'uppercase',
                  color: '#e2e8f0',
                  letterSpacing: '0.05em',
                }}
              >
                Eigenvalue Spacing Distribution
              </h2>
              {spacingStats && (
                <div
                  style={{
                    fontSize: '12px',
                    fontFamily: 'monospace',
                    background: '#1e1e24',
                    border: '1px solid #3f3f46',
                    padding: '0.4rem 0.75rem',
                    borderRadius: '6px',
                    color: '#e2e8f0',
                  }}
                >
                  <strong style={{ color: '#38bdf8' }}>
                    &lt;r&gt; = {spacingStats.meanR.toFixed(4)}
                  </strong>{' '}
                  ({spacingStats.nearest}, n={spacingStats.sampleCount})
                  <span style={{ color: '#9ca3af' }}>
                    {' '}
                    | Ref: Poisson 0.386, GOE 0.531, GUE 0.600
                  </span>
                </div>
              )}
            </div>
            <div style={{ height: '300px' }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={histogramData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#3f3f46" />
                  <XAxis
                    dataKey="spacing"
                    tick={{ fontSize: 12, fill: '#9ca3af' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: '#9ca3af' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#374151' }}
                    contentStyle={{
                      backgroundColor: '#1e1e24',
                      borderColor: '#3f3f46',
                      color: '#f3f4f6',
                    }}
                  />
                  <Bar dataKey="count" fill="#38bdf8" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div
            style={{
              border: '1px solid #3f3f46',
              padding: '1.5rem',
              overflowX: 'auto',
              background: '#2a2b36',
              borderRadius: '8px',
            }}
          >
            <h2
              style={{
                fontSize: '15px',
                margin: '0 0 1rem 0',
                textTransform: 'uppercase',
                color: '#e2e8f0',
                letterSpacing: '0.05em',
              }}
            >
              Per-Slice Eigenvalue Table
            </h2>
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: '13px',
                fontFamily: 'monospace',
              }}
            >
              <thead>
                <tr style={{ borderBottom: '2px solid #4b5563', textAlign: 'left' }}>
                  <th style={{ padding: '0.5rem', color: '#9ca3af' }}>Level (Ω)</th>
                  <th style={{ padding: '0.5rem', color: '#9ca3af' }}>Integer (x)</th>
                  <th style={{ padding: '0.5rem', color: '#9ca3af' }}>Diag. Entry</th>
                  <th style={{ padding: '0.5rem', color: '#9ca3af' }}>Ω(x)</th>
                  <th style={{ padding: '0.5rem', color: '#9ca3af' }}>Degenerate</th>
                  <th style={{ padding: '0.5rem', color: '#9ca3af' }}>Norm. Gap</th>
                  <th style={{ padding: '0.5rem', color: '#9ca3af' }}>Dirichlet Re</th>
                  <th style={{ padding: '0.5rem', color: '#9ca3af' }}>Dirichlet Im</th>
                  <th style={{ padding: '0.5rem', color: '#9ca3af' }}>Dist. to ℤ</th>
                  {showUnobservable && (
                    <>
                      <th style={{ padding: '0.5rem', color: '#fb923c' }}>Re(λ)</th>
                      <th style={{ padding: '0.5rem', color: '#fca5a5' }}>Im(λ)</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {filteredRows.slice((currentPage - 1) * 100, currentPage * 100).map((row, i) => (
                  <tr
                    key={i}
                    style={{
                      borderBottom: '1px solid #3f3f46',
                      opacity: row.is_observable ? 1 : 0.5,
                    }}
                  >
                    <td style={{ padding: '0.5rem' }}>{row.level}</td>
                    <td style={{ padding: '0.5rem', color: '#38bdf8' }}>{row.x}</td>
                    <td
                      style={{
                        padding: '0.5rem',
                        color: row.amplitude === 0 ? '#ef4444' : '#e2e8f0',
                      }}
                    >
                      {row.amplitude.toFixed(2)}
                    </td>
                    <td style={{ padding: '0.5rem' }}>{row.local_degree}</td>
                    <td
                      style={{
                        padding: '0.5rem',
                        color: row.jammed ? '#ef4444' : '#10b981',
                      }}
                    >
                      {row.jammed}
                    </td>
                    <td style={{ padding: '0.5rem' }}>{row.eigenvalue_spacing.toFixed(4)}</td>
                    <td style={{ padding: '0.5rem', color: '#34d399' }}>
                      {row.loschmidt_re.toFixed(4)}
                    </td>
                    <td style={{ padding: '0.5rem', color: '#38bdf8' }}>
                      {row.loschmidt_im.toFixed(4)}
                    </td>
                    <td
                      style={{
                        padding: '0.5rem',
                        color: row.spectral_integrality_deficit > 0 ? '#fb923c' : '#e2e8f0',
                      }}
                    >
                      {row.spectral_integrality_deficit.toFixed(4)}
                    </td>
                    {showUnobservable && (
                      <>
                        <td
                          style={{
                            padding: '0.5rem',
                            color: row.real_re <= 0 ? '#fb923c' : '#e2e8f0',
                          }}
                        >
                          {row.real_re.toFixed(4)}
                        </td>
                        <td style={{ padding: '0.5rem', color: '#fca5a5' }}>
                          {row.complex_im.toFixed(4)}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredRows.length > 100 && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '1rem',
                  color: '#9ca3af',
                  fontSize: '12px',
                  borderTop: '1px solid #3f3f46',
                }}
              >
                <button
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                  style={{
                    padding: '0.25rem 0.75rem',
                    background: '#374151',
                    color: currentPage <= 1 ? '#6b7280' : '#f3f4f6',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: currentPage <= 1 ? 'not-allowed' : 'pointer',
                  }}
                >
                  Previous
                </button>
                <span>
                  Page {Math.min(currentPage, totalPages)} of {totalPages} (Total:{' '}
                  {filteredRows.length} nodes)
                </span>
                <button
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                  style={{
                    padding: '0.25rem 0.75rem',
                    background: '#374151',
                    color: currentPage >= totalPages ? '#6b7280' : '#f3f4f6',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer',
                  }}
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
