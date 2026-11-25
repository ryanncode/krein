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
import { runPathQuadric } from './wasmClient';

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
  const [data, setData] = useState<PathQuadricWasmPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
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

  const maxResidual = data && data.points.length > 0
    ? Math.max(...data.points.map((pt) => pt.identity_residual))
    : null;
  const overshootsSqrt = data ? Math.abs(data.trace_m) > Math.sqrt(data.q) : false;
  const hasOppositeSigns = data ? data.points.some((pt) => pt.numerical_signs_opposite) : false;

  const convergenceData = data?.points.map((pt) => ({
    k: pt.k,
    rKthRoot: pt.r_kth_root,
    parsevalKthRoot: pt.parseval_kth_root,
    targetSqrtQ: pt.target_sqrt_q,
  })) ?? [];

  const towerChartData = data?.extension_tower.map((row) => ({
    n: `n=${row.extension_n}`,
    normTrace: row.normalized_abs_m,
    singleSqrtLimit: 1.0,
    weilLimit: 2.0 * (data.fixture.genus || 1),
  })) ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <section style={toyStyles.card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.75rem' }}>
          <h2 style={{ ...toyStyles.sectionTitle, margin: 0 }}>
            Sign-Only Path Quadric: <InlineMath math="q^n N_{k,n} = M_n^k + R_{k,n}" />
          </h2>
          {loading && <span style={{ fontSize: '12px', color: '#38bdf8', fontFamily: 'monospace' }}>Computing in WASM...</span>}
        </div>

        <p style={{ margin: '0 0 1rem 0', color: '#d4d4d8', fontSize: '13px', lineHeight: 1.6 }}>
          Evaluates <InlineMath math="S_{k,n} = \sum_{h, x} t_n(x_1)\cdots t_n(x_k)\, e(h\,Q_k(x))" /> along the chain <InlineMath math="Q_k = x_1x_2 + \dots + x_{k-1}x_k" /> in both geometric (<InlineMath math="q_n N_{k,n}" />) and harmonic (<InlineMath math="M_n^k + R_{k,n}" />) orders.
        </p>

        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', minWidth: '240px', flex: '1 1 240px' }}>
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
            <span style={{ fontSize: '11px', color: '#9ca3af' }}>Try p=19 for overshoot, p=29 for sign flip</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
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
            <span style={{ fontSize: '11px', color: '#9ca3af' }}>Climb n to outlast single-prime noise</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <label htmlFor="pq-kmax" style={toyStyles.label}>Chain Length Max (k)</label>
            <input
              id="pq-kmax"
              type="number"
              min={2}
              max={10}
              value={kMax}
              onChange={(e) => onChangeKMax(Math.max(2, Math.min(10, Number(e.target.value) || 8)))}
              style={{ ...toyStyles.input, width: '90px' }}
            />
            <span style={{ fontSize: '11px', color: '#9ca3af' }}>Higher k squeezes bound → √q</span>
          </div>
        </div>

        {data && (
          <div style={{ marginTop: '0.9rem', padding: '0.65rem 0.85rem', borderRadius: '6px', background: '#1e1e24', borderLeft: `3px solid ${overshootsSqrt || hasOppositeSigns ? '#f59e0b' : '#10b981'}`, fontSize: '12px', color: '#e2e8f0', lineHeight: 1.5 }}>
            <strong>Live Takeaway: </strong>
            {overshootsSqrt
              ? `Single-prime mirage caught! Trace M = ${data.trace_m} exceeds √${data.q} ≈ ${Math.sqrt(data.q).toFixed(2)}, yet the Extension Tower chart confirms |M_n|/√q^n never breaks the 2·√q^n ceiling across n = 1…6.`
              : hasOppositeSigns
              ? `Sign-flip warning: geometric qN_k and zero-mode M^k flip to opposite numerical signs at finite n = ${extensionDegree}. Only tower growth n = 1, 2, 3… prevents inverse-root poles from canceling.`
              : `Clean match on ${data.fixture.label}: algebraic geometry (qN_k) equals Fourier energy (M^k + R_k) to ${maxResidual !== null ? maxResidual.toExponential(1) : 'exact precision'}, and larger k drives the remainder bound toward √q.`}
          </div>
        )}
      </section>

      {error && (
        <div style={{ padding: '0.9rem 1rem', background: '#450a0a', color: '#fca5a5', border: '1px solid #7f1d1d', borderRadius: '6px', fontSize: '13px' }}>
          {error}
        </div>
      )}

      {data && (
        <>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <div style={metricCardStyle('#3f3f46')}>
              <div style={toyStyles.label}>Field Size q_n</div>
              <div style={{ fontSize: '20px', fontWeight: 700, fontFamily: 'monospace', color: '#38bdf8', marginTop: '0.2rem' }}>{fmtInt(data.q)}</div>
              <div style={{ fontSize: '11px', color: '#9ca3af' }}>√q_n = {Math.sqrt(data.q).toFixed(3)}</div>
            </div>
            <div style={metricCardStyle('#3f3f46')}>
              <div style={toyStyles.label}>Projective Count N_q</div>
              <div style={{ fontSize: '20px', fontWeight: 700, fontFamily: 'monospace', color: '#f3f4f6', marginTop: '0.2rem' }}>{fmtInt(data.projective_points)}</div>
              <div style={{ fontSize: '11px', color: '#9ca3af' }}>Baseline q + 1 = {data.q + 1}</div>
            </div>
            <div style={metricCardStyle(Math.abs(data.trace_m) > Math.sqrt(data.q) ? '#f59e0b' : '#10b981')}>
              <div style={toyStyles.label}>Frobenius Trace M_n</div>
              <div style={{ fontSize: '20px', fontWeight: 700, fontFamily: 'monospace', color: Math.abs(data.trace_m) > Math.sqrt(data.q) ? '#f59e0b' : '#34d399', marginTop: '0.2rem' }}>
                {data.trace_m >= 0 ? `+${data.trace_m}` : data.trace_m}
              </div>
              <div style={{ fontSize: '11px', color: '#9ca3af' }}>
                {Math.abs(data.trace_m) > Math.sqrt(data.q)
                  ? `Exceeds √q_n at single n = ${extensionDegree}`
                  : 'Within single √q_n'}
              </div>
            </div>
            {data.eigenvalues && (
              <div style={metricCardStyle('#3f3f46')}>
                <div style={toyStyles.label}>Eigenvalue Norm |αᵢ|</div>
                <div style={{ fontSize: '20px', fontWeight: 700, fontFamily: 'monospace', color: '#a78bfa', marginTop: '0.2rem' }}>
                  {data.eigenvalues.norm.toFixed(4)}
                </div>
                <div style={{ fontSize: '11px', color: '#9ca3af' }}>
                  α₁ = {data.eigenvalues.alpha1_re.toFixed(2)} ± {Math.abs(data.eigenvalues.alpha1_im).toFixed(2)}i
                </div>
              </div>
            )}
            <div style={metricCardStyle('#10b981')}>
              <div style={toyStyles.label}>Max Identity Residual</div>
              <div style={{ fontSize: '20px', fontWeight: 700, fontFamily: 'monospace', color: '#34d399', marginTop: '0.2rem' }}>
                {maxResidual !== null ? maxResidual.toExponential(1) : 'Skipped (q > 49)'}
              </div>
              <div style={{ fontSize: '11px', color: '#9ca3af' }}>Exact double-sum equality</div>
            </div>
          </div>

          {data.dp_skipped_reason ? (
            <div style={{ ...toyStyles.panel, borderColor: '#f59e0b', color: '#fde68a', fontSize: '13px' }}>
              {data.dp_skipped_reason}
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.25rem' }}>
              <div style={toyStyles.card}>
                <h3 style={toyStyles.sectionTitle}>Asymptotic Convergence: <InlineMath math="q_n^{1/2 + 3/(2k)} \to \sqrt{q_n}" /></h3>
                <div style={{ width: '100%', height: '270px' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={convergenceData} margin={{ top: 10, right: 20, bottom: 10, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#3f3f46" />
                      <XAxis dataKey="k" tick={{ fontSize: 11, fill: '#9ca3af' }} label={{ value: 'Chain Length k', position: 'insideBottom', offset: -4, fill: '#9ca3af', fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} domain={['auto', 'auto']} />
                      <Tooltip contentStyle={{ backgroundColor: '#1e1e24', borderColor: '#3f3f46', color: '#f3f4f6', fontSize: '12px' }} />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Line type="monotone" dataKey="parsevalKthRoot" name="Parseval Envelope |Bound|^(1/k)" stroke="#f59e0b" strokeWidth={2} />
                      <Line type="monotone" dataKey="rKthRoot" name="Actual |R_k|^(1/k)" stroke="#38bdf8" strokeWidth={2} />
                      <Line type="monotone" dataKey="targetSqrtQ" name="Weil Target √q_n" stroke="#34d399" strokeDasharray="5 5" dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div style={toyStyles.card}>
                <h3 style={toyStyles.sectionTitle}>Extension Tower <InlineMath math="|M_n| / \sqrt{q^n}" /> Across <InlineMath math="n = 1 \dots 6" /></h3>
                <div style={{ width: '100%', height: '270px' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={towerChartData} margin={{ top: 10, right: 20, bottom: 10, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#3f3f46" />
                      <XAxis dataKey="n" tick={{ fontSize: 11, fill: '#9ca3af' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} domain={[0, 2.2]} />
                      <Tooltip contentStyle={{ backgroundColor: '#1e1e24', borderColor: '#3f3f46', color: '#f3f4f6', fontSize: '12px' }} />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <ReferenceLine y={1.0} stroke="#f59e0b" strokeDasharray="4 4" label={{ value: '1·√q^n (Single-n Overshoot Threshold)', fill: '#f59e0b', fontSize: 10, position: 'top' }} />
                      <ReferenceLine y={2.0} stroke="#34d399" strokeDasharray="4 4" label={{ value: '2·√q^n (Hasse-Weil Ceiling)', fill: '#34d399', fontSize: 10, position: 'insideBottomRight' }} />
                      <Line type="monotone" dataKey="normTrace" name="|M_n| / √q^n" stroke="#a78bfa" strokeWidth={2.5} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {data.points.length > 0 && (
            <div style={{ ...toyStyles.card, overflowX: 'auto' }}>
              <h3 style={toyStyles.sectionTitle}>Exact Double-Sum Breakdown (<InlineMath math="q_n N_{k,n} = M_n^k + R_{k,n}" />)</h3>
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
                        {pt.numerical_signs_opposite ? 'Opposite at n=1' : 'Same sign'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {data.transfer_steps.length > 0 && (
            <div style={{ ...toyStyles.card, overflowX: 'auto' }}>
              <h3 style={toyStyles.sectionTitle}>
                Single-Step Transfer Operator Norms (<InlineMath math="(L_h f)(y) = t(y)(\mathcal{F}_h f)(y)" />, sample <span style={{ textTransform: 'none', color: '#38bdf8' }}>{data.transfer_h_label}</span>)
              </h3>
              <div style={{ marginBottom: '0.75rem', fontSize: '12px', color: '#cbd5e1' }}>
                <BlockMath math="T_{k,n}(h) = \langle \mathbf{1}, L_h^{k-1} t \rangle, \qquad \|L_h f\|_2 \le \sqrt{q_n}\,\|f\|_2, \qquad |T_{k,n}(h)| \le q_n^{(k+1)/2}" />
              </div>
              <table style={toyStyles.table}>
                <thead>
                  <tr>
                    <th style={toyStyles.th}>Hop j (k = j + 1)</th>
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
              <div style={{ marginTop: '0.65rem', fontSize: '12px', color: '#9ca3af' }}>
                1D Finite Weil Fourier Link (<InlineMath math="h=1" />):{' '}
                <code style={toyStyles.codeChip}>‖F₁ − √p · W_J‖_∞ = {data.weil_1d_fourier_residual.toExponential(1)}</code>
              </div>
            </div>
          )}

          {data.complete_vs_path.length > 0 && (
            <div style={{ ...toyStyles.card, overflowX: 'auto' }}>
              <h3 style={toyStyles.sectionTitle}>
                Why Path Quadric <InlineMath math="Q_k" /> Prunes the Complete Graph <InlineMath math="K_k" /> (<InlineMath math="\sum_{i<j} x_i x_j" />)
              </h3>
              <p style={{ margin: '0 0 0.75rem 0', fontSize: '12px', color: '#cbd5e1', lineHeight: 1.55 }}>
                Normalized Gauss-sum reciprocity has unit modulus <InlineMath math={`|y_1| = ${data.complete_vs_path[0].normalized_gauss_abs.toFixed(6)}`} /> (order {data.complete_vs_path[0].gauss_order}), coupling all pairs before edge pruning collapses <InlineMath math="O(q^k)" /> summation to <InlineMath math="O(k q^2)" /> transfer steps.
              </p>
              <table style={toyStyles.table}>
                <thead>
                  <tr>
                    <th style={toyStyles.th}>k</th>
                    <th style={toyStyles.th}>Path q·N_path</th>
                    <th style={toyStyles.th}>Complete q·N_comp</th>
                    <th style={toyStyles.th}>|R_path| / Env</th>
                    <th style={toyStyles.th}>|R_comp| / Env</th>
                    <th style={toyStyles.th}>Ops Collapse (k·q² vs q^k)</th>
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
        </>
      )}
    </div>
  );
}
