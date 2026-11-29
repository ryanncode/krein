import { useEffect, useState } from 'react';
import { BlockMath, InlineMath } from 'react-katex';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { metricCardStyle, toyStyles } from './styles';
import type { CurveFixture, PathQuadricWasmPayload } from './types';
import { peekPathQuadric, runPathQuadric } from './wasmClient';

interface PathQuadricPanelProps {
  fixtures: CurveFixture[];
  fixtureId: string;
  extensionDegree: number;
  kMax: number;
  onChangeFixtureId: (id: string) => void;
  onChangeExtensionDegree: (n: number) => void;
  onChangeKMax: (k: number) => void;
}

function fmtInt(val: string | number): string {
  const num = typeof val === 'number' ? val : Number(val);
  if (Number.isFinite(num) && Math.abs(num) < 1e15) {
    return Math.round(num).toLocaleString('en-US');
  }
  return String(val);
}

export function PathQuadricPanel({
  fixtures,
  fixtureId,
  extensionDegree,
  kMax,
  onChangeFixtureId,
  onChangeExtensionDegree,
  onChangeKMax,
}: PathQuadricPanelProps) {
  const [data, setData] = useState<PathQuadricWasmPayload | null>(() =>
    peekPathQuadric(fixtureId, extensionDegree, kMax)
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const cached = peekPathQuadric(fixtureId, extensionDegree, kMax);
    if (cached) {
      setData(cached);
      setLoading(false);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    runPathQuadric(fixtureId, extensionDegree, kMax)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err?.toString() ?? 'Failed to evaluate path quadric');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fixtureId, extensionDegree, kMax]);

  const maxResidual =
    data && data.points.length > 0
      ? Math.max(...data.points.map((pt) => pt.identity_residual))
      : null;
  const overshootsSqrt = data ? Math.abs(data.trace_m) > Math.sqrt(data.q) : false;
  const hasOppositeSigns = data ? data.points.some((pt) => pt.numerical_signs_opposite) : false;

  const convergenceData =
    data?.points.map((pt) => ({
      k: pt.k,
      rKthRoot: pt.r_kth_root,
      parsevalKthRoot: pt.parseval_kth_root,
      targetSqrtQ: pt.target_sqrt_q,
    })) ?? [];

  const towerChartData =
    data?.extension_tower.map((row) => ({
      n: `n=${row.extension_n}`,
      normTrace: row.normalized_abs_m,
      singleSqrtLimit: 1.0,
      weilLimit: 2.0 * (data.fixture.genus || 1),
    })) ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <section style={toyStyles.card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.65rem' }}>
          <h3 style={{ ...toyStyles.sectionTitle, margin: 0 }}>
            Weil Bounds Without Curve Geometry (<InlineMath math="q^n N_{k,n} = M_n^k + R_{k,n}" />)
          </h3>
          {loading && <span style={{ fontSize: '12px', color: '#38bdf8', fontFamily: 'monospace' }}>Computing...</span>}
        </div>

        <div style={{ display: 'flex', gap: '0.85rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', minWidth: '220px', flex: '1 1 220px' }}>
            <label htmlFor="pq-fixture" style={toyStyles.label}>Finite-Field Curve</label>
            <select
              id="pq-fixture"
              value={fixtureId}
              onChange={(e) => onChangeFixtureId(e.target.value)}
              style={toyStyles.input}
            >
              {fixtures.map((fx) => (
                <option key={fx.id} value={fx.id}>
                  {fx.label}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <label htmlFor="pq-ext" style={toyStyles.label}>Extension Degree (n)</label>
            <select
              id="pq-ext"
              value={extensionDegree}
              onChange={(e) => onChangeExtensionDegree(Number(e.target.value))}
              style={toyStyles.input}
            >
              <option value={1}>n = 1 (base field F_p)</option>
              <option value={2}>n = 2 (quadratic F_p²)</option>
              <option value={3}>n = 3 (cubic F_p³)</option>
            </select>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <label htmlFor="pq-kmax" style={toyStyles.label}>Chain Length (k)</label>
            <input
              id="pq-kmax"
              type="number"
              min={2}
              max={10}
              value={kMax}
              onChange={(e) => onChangeKMax(Math.max(2, Math.min(10, Number(e.target.value) || 8)))}
              style={{ ...toyStyles.input, width: '80px' }}
            />
          </div>
        </div>

        {data && (
          <div style={toyStyles.takeawayBar(overshootsSqrt || hasOppositeSigns ? '#f59e0b' : '#10b981')}>
            <strong>Takeaway: </strong>
            {data.dp_skipped_reason
              ? `Field size q = ${data.q} exceeds the interactive path-quadric DP cap (q ≤ 49), so the double-sum sweep is skipped while the exact Frobenius extension tower below remains live.`
              : overshootsSqrt
              ? `Single-prime overshoot: M = ${data.trace_m} exceeds √${data.q} ≈ ${Math.sqrt(data.q).toFixed(2)}, yet across extensions n = 1…${towerChartData.length} the normalized trace |M_n|/√q^n stays within the genus-${data.fixture.genus} Hasse–Weil ceiling of ${2 * data.fixture.genus}.`
              : hasOppositeSigns
              ? `Finite-field sign flip at n = ${extensionDegree}: qN_k and M^k carry opposite numerical signs. Evaluating the full extension tower (n = 1, 2, 3…) ensures matching-sign poles in the generating series cannot cancel.`
              : data.fixture.curve.kind === 'artin_schreier_quadratic'
              ? `Exact match on ${data.fixture.label} within ${maxResidual !== null ? maxResidual.toExponential(1) : 'machine precision'}. Because Artin–Schreier weights have ‖t‖∞ = ${data.fixture.prime - 1} > 1, the generalized Parseval envelope (bound)^(1/k) approaches (${data.fixture.prime - 1})√q rather than √q.`
              : `Exact match on ${data.fixture.label}: the geometric sum (qN_k) equals M^k + R_k within ${maxResidual !== null ? maxResidual.toExponential(1) : 'exact precision'}, and larger k drives the Parseval bound toward √q.`}
          </div>
        )}

        <details style={{ marginTop: '0.75rem' }}>
          <summary style={{ ...toyStyles.detailsSummary, fontSize: '12px', color: '#9ca3af' }}>
            How does the chain double sum work?
          </summary>
          <p style={{ margin: '0.5rem 0 0 0', color: '#cbd5e1', fontSize: '12.5px', lineHeight: 1.55 }}>
            Evaluates <InlineMath math="S_{k,n} = \sum_{h, x} t_n(x_1)\cdots t_n(x_k)\, e(h\,Q_k(x))" /> along the tridiagonal chain <InlineMath math="Q_k = x_1x_2 + \dots + x_{k-1}x_k" /> in two summation orders: over frequency <InlineMath math="h" /> first (<InlineMath math="q_n N_{k,n}" />) and over coordinates <InlineMath math="x" /> first (<InlineMath math="M_n^k + R_{k,n}" />).
          </p>
        </details>
      </section>

      {error && (
        <div style={{ padding: '0.85rem 1rem', background: '#450a0a', color: '#fca5a5', border: '1px solid #7f1d1d', borderRadius: '6px', fontSize: '13px' }}>
          {error}
        </div>
      )}

      {data && (
        <>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <div style={metricCardStyle()}>
              <div style={toyStyles.label}>Field Size (q_n)</div>
              <div style={{ fontSize: '19px', fontWeight: 700, fontFamily: 'monospace', color: '#38bdf8', marginTop: '0.2rem' }}>{fmtInt(data.q)}</div>
              <div style={{ fontSize: '11px', color: '#9ca3af' }}>√q_n = {Math.sqrt(data.q).toFixed(3)}</div>
            </div>
            <div style={metricCardStyle()}>
              <div style={toyStyles.label}>Curve Points (N_q)</div>
              <div style={{ fontSize: '19px', fontWeight: 700, fontFamily: 'monospace', color: '#f3f4f6', marginTop: '0.2rem' }}>{fmtInt(data.projective_points)}</div>
              <div style={{ fontSize: '11px', color: '#9ca3af' }}>Baseline q + 1 = {data.q + 1}</div>
            </div>
            <div style={metricCardStyle(Math.abs(data.trace_m) > Math.sqrt(data.q) ? '#f59e0b' : '#10b981')}>
              <div style={toyStyles.label}>Frobenius Trace (M_n)</div>
              <div style={{ fontSize: '19px', fontWeight: 700, fontFamily: 'monospace', color: Math.abs(data.trace_m) > Math.sqrt(data.q) ? '#f59e0b' : '#34d399', marginTop: '0.2rem' }}>
                {data.trace_m >= 0 ? `+${data.trace_m}` : data.trace_m}
              </div>
              <div style={{ fontSize: '11px', color: '#9ca3af' }}>
                {Math.abs(data.trace_m) > Math.sqrt(data.q)
                  ? `Exceeds √q_n at n = ${extensionDegree}`
                  : 'Within √q_n'}
              </div>
            </div>
            {data.eigenvalues && (
              <div style={metricCardStyle()}>
                <div style={toyStyles.label}>Eigenvalue Norm (|αᵢ|)</div>
                <div style={{ fontSize: '19px', fontWeight: 700, fontFamily: 'monospace', color: '#a78bfa', marginTop: '0.2rem' }}>
                  {data.eigenvalues.norm.toFixed(4)}
                </div>
                <div style={{ fontSize: '11px', color: '#9ca3af' }}>
                  α₁ = {data.eigenvalues.alpha1_re.toFixed(2)} ± {Math.abs(data.eigenvalues.alpha1_im).toFixed(2)}i
                </div>
              </div>
            )}
            <div style={metricCardStyle('#10b981')}>
              <div style={toyStyles.label}>Double-Sum Residual</div>
              <div style={{ fontSize: '19px', fontWeight: 700, fontFamily: 'monospace', color: '#34d399', marginTop: '0.2rem' }}>
                {maxResidual !== null ? maxResidual.toExponential(1) : 'Skipped (q > 49)'}
              </div>
              <div style={{ fontSize: '11px', color: '#9ca3af' }}>|qN_k − (M^k + R_k)|</div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))', gap: '1rem' }}>
            {data.dp_skipped_reason ? (
              <div style={{ ...toyStyles.panel, borderColor: '#f59e0b', color: '#fde68a', fontSize: '13px', display: 'flex', alignItems: 'center' }}>
                {data.dp_skipped_reason}
              </div>
            ) : (
              <div style={toyStyles.card}>
                <h4 style={toyStyles.sectionTitle}>
                  Parseval Convergence (
                  {data.fixture.curve.kind === 'artin_schreier_quadratic'
                    ? <InlineMath math={`\\|t\\|_\\infty = ${data.fixture.prime - 1} \\Rightarrow |\\text{Bound}|^{1/k} \\to ${data.fixture.prime - 1}\\sqrt{q_n}`} />
                    : <InlineMath math="q_n^{1/2 + 3/(2k)} \to \sqrt{q_n}" />}
                  )
                </h4>
                <div style={{ width: '100%', height: '275px' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={convergenceData} margin={{ top: 10, right: 20, bottom: 26, left: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#32333f" />
                      <XAxis dataKey="k" tick={{ fontSize: 11, fill: '#9ca3af' }} label={{ value: 'Chain Length k', position: 'insideBottom', offset: -12, fill: '#9ca3af', fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} domain={['auto', 'auto']} tickFormatter={(v: number) => Number(v).toFixed(1)} />
                      <Tooltip contentStyle={{ backgroundColor: '#1a1b22', borderColor: '#32333f', color: '#f3f4f6', fontSize: '12px' }} />
                      <Legend verticalAlign="top" height={24} wrapperStyle={{ fontSize: '11px' }} />
                      <Line type="monotone" dataKey="parsevalKthRoot" name="Parseval Envelope |Bound|^(1/k)" stroke="#f59e0b" strokeWidth={2} />
                      <Line type="monotone" dataKey="rKthRoot" name="Actual |R_k|^(1/k)" stroke="#38bdf8" strokeWidth={2} />
                      <Line type="monotone" dataKey="targetSqrtQ" name="Weil Target √q_n" stroke="#34d399" strokeDasharray="5 5" dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {towerChartData.length > 0 && (() => {
              const weilCeiling = 2 * data.fixture.genus;
              const yMax = Math.ceil(weilCeiling * 1.15 * 10) / 10;
              return (
                <div style={toyStyles.card}>
                  <h4 style={toyStyles.sectionTitle}>
                    Extension Tower (<InlineMath math="|M_n| / \sqrt{q^n}" /> for <InlineMath math={`n = 1 \\dots ${towerChartData.length}`} />)
                  </h4>
                  <div style={{ width: '100%', height: '275px' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={towerChartData} margin={{ top: 10, right: 20, bottom: 26, left: 4 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#32333f" />
                        <XAxis dataKey="n" tick={{ fontSize: 11, fill: '#9ca3af' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} domain={[0, yMax]} tickFormatter={(v: number) => Number(v).toFixed(1)} />
                        <Tooltip contentStyle={{ backgroundColor: '#1a1b22', borderColor: '#32333f', color: '#f3f4f6', fontSize: '12px' }} formatter={(v) => (v !== undefined ? Number(v).toFixed(3) : '')} />
                        <Legend verticalAlign="top" height={24} wrapperStyle={{ fontSize: '11px' }} />
                        <ReferenceLine y={1.0} stroke="#f59e0b" strokeDasharray="4 4" label={{ value: '1·√q^n (Single-n Overshoot)', fill: '#f59e0b', fontSize: 10, position: 'top' }} />
                        <ReferenceLine y={weilCeiling} stroke="#34d399" strokeDasharray="4 4" label={{ value: `${weilCeiling}·√q^n (Hasse–Weil Ceiling)`, fill: '#34d399', fontSize: 10, position: 'insideBottomRight' }} />
                        <Line type="monotone" dataKey="normTrace" name="|M_n| / √q^n" stroke="#a78bfa" strokeWidth={2.5} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              );
            })()}
          </div>

          {data.points.length > 0 && (
            <details style={{ ...toyStyles.detailsBox, overflowX: 'auto' }}>
              <summary style={toyStyles.detailsSummary}>
                Inspect Exact Double-Sum Breakdown ({data.points.length} chain lengths)
              </summary>
              <div style={{ marginTop: '0.75rem' }}>
                <table style={toyStyles.table}>
                  <thead>
                    <tr>
                      <th style={toyStyles.th}>k</th>
                      <th style={toyStyles.th}>q_n · N_k</th>
                      <th style={toyStyles.th}>M_n^k</th>
                      <th style={toyStyles.th}>Remainder R_k</th>
                      <th style={toyStyles.th}>|R_k| Share</th>
                      <th style={toyStyles.th}>Exp 1/2 + 3/(2k)</th>
                      <th style={toyStyles.th}>Signs at n = {extensionDegree}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.points.map((pt) => (
                      <tr key={pt.k}>
                        <td style={{ ...toyStyles.td, color: '#38bdf8', fontWeight: 700 }}>{pt.k}</td>
                        <td style={toyStyles.td}>{fmtInt(pt.q_times_n)}</td>
                        <td style={toyStyles.td}>{fmtInt(pt.m_pow_k)}</td>
                        <td style={toyStyles.td}>{fmtInt(Math.round(pt.r_remainder))}</td>
                        <td style={toyStyles.td}>{(pt.parseval_ratio * 100).toFixed(2)}%</td>
                        <td style={toyStyles.td}>{pt.asymptotic_exponent.toFixed(4)}</td>
                        <td style={{ ...toyStyles.td, color: pt.numerical_signs_opposite ? '#f59e0b' : '#34d399' }}>
                          {pt.numerical_signs_opposite ? 'Opposite' : 'Same sign'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}

          {(data.transfer_steps.length > 0 || data.complete_vs_path.length > 0) && (
            <details style={{ ...toyStyles.detailsBox, overflowX: 'auto' }}>
              <summary style={toyStyles.detailsSummary}>
                Inspect Transfer Operator Norms &amp; Complete-Graph Pruning (K_k vs. Q_k)
              </summary>
              <div style={{ marginTop: '0.85rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                {data.transfer_steps.length > 0 && (
                  <div>
                    <h4 style={toyStyles.sectionTitle}>
                      Transfer Operator Step Norms (<InlineMath math="(L_h f)(y) = t(y)(\mathcal{F}_h f)(y)" />, {data.transfer_h_label})
                    </h4>
                    <div style={{ marginBottom: '0.6rem', fontSize: '12px', color: '#cbd5e1' }}>
                      <BlockMath math="T_{k,n}(h) = \langle \mathbf{1}, L_h^{k-1} t \rangle, \qquad \|L_h f\|_2 \le \sqrt{q_n}\,\|f\|_2, \qquad |T_{k,n}(h)| \le q_n^{(k+1)/2}" />
                    </div>
                    <table style={toyStyles.table}>
                      <thead>
                        <tr>
                          <th style={toyStyles.th}>Step j (k = j + 1)</th>
                          <th style={toyStyles.th}>||F_h L_h^(j-1) t||_2</th>
                          <th style={toyStyles.th}>||L_h^j t||_2</th>
                          <th style={toyStyles.th}>Bound q_n^((j+1)/2)</th>
                          <th style={toyStyles.th}>|T_(k,n)(h)|</th>
                          <th style={toyStyles.th}>Pairing Bound q_n^((k+1)/2)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.transfer_steps.map((step) => (
                          <tr key={step.step_j}>
                            <td style={{ ...toyStyles.td, color: '#38bdf8' }}>{step.step_j} (k={step.step_j + 1})</td>
                            <td style={toyStyles.td}>{step.norm_after_fourier.toFixed(2)}</td>
                            <td style={{ ...toyStyles.td, color: '#34d399' }}>{step.norm_after_weight.toFixed(2)}</td>
                            <td style={toyStyles.td}>{step.theoretical_norm_bound.toFixed(2)}</td>
                            <td style={toyStyles.td}>{step.pairing_abs_th.toFixed(2)}</td>
                            <td style={toyStyles.td}>{step.pairing_bound.toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div style={{ marginTop: '0.5rem', fontSize: '12px', color: '#9ca3af' }}>
                      1D Finite Weil Fourier Link (<InlineMath math="h=1" />):{' '}
                      <code style={toyStyles.codeChip}>‖F₁ − √p · W_J‖_∞ = {data.weil_1d_fourier_residual.toExponential(1)}</code>
                    </div>
                  </div>
                )}

                {data.complete_vs_path.length > 0 && (
                  <div>
                    <h4 style={toyStyles.sectionTitle}>
                      Pruning the Complete Graph <InlineMath math="K_k" /> to the Path Chain <InlineMath math="Q_k" />
                    </h4>
                    <p style={{ margin: '0 0 0.65rem 0', fontSize: '12px', color: '#cbd5e1', lineHeight: 1.55 }}>
                      Gauss-sum reciprocity preserves unit modulus (<InlineMath math={`|y_1| = ${data.complete_vs_path[0].normalized_gauss_abs.toFixed(6)}`} />, order {data.complete_vs_path[0].gauss_order}), while dropping non-adjacent couplings shrinks <InlineMath math="O(q^k)" /> evaluation down to <InlineMath math="O(k q^2)" /> transfer steps.
                    </p>
                    <table style={toyStyles.table}>
                      <thead>
                        <tr>
                          <th style={toyStyles.th}>k</th>
                          <th style={toyStyles.th}>Path q·N_path</th>
                          <th style={toyStyles.th}>Complete q·N_comp</th>
                          <th style={toyStyles.th}>|R_path| / Env</th>
                          <th style={toyStyles.th}>|R_comp| / Env</th>
                          <th style={toyStyles.th}>Operations (k·q² vs q^k)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.complete_vs_path.map((row) => (
                          <tr key={row.k}>
                            <td style={{ ...toyStyles.td, color: '#38bdf8' }}>{row.k}</td>
                            <td style={toyStyles.td}>{fmtInt(row.q_times_n_path)}</td>
                            <td style={toyStyles.td}>{fmtInt(row.q_times_n_complete)}</td>
                            <td style={{ ...toyStyles.td, color: '#34d399' }}>{(row.parseval_ratio_path * 100).toFixed(2)}%</td>
                            <td style={toyStyles.td}>{(row.parseval_ratio_complete * 100).toFixed(2)}%</td>
                            <td style={toyStyles.td}>{fmtInt(row.eval_ops_path)} vs {fmtInt(row.eval_ops_complete)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </details>
          )}
        </>
      )}
    </div>
  );
}
