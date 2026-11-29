import { useEffect, useState } from 'react';
import { BlockMath, InlineMath } from 'react-katex';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { metricCardStyle, toyStyles } from './styles';
import type { FiniteThetaWasmPayload, ToyPreset } from './types';
import { peekFiniteTheta, runFiniteTheta } from './wasmClient';

type ThetaConfig = NonNullable<ToyPreset['thetaConfig']>;

interface FiniteThetaPanelProps {
  config: ThetaConfig;
  onChangeConfig: (next: ThetaConfig) => void;
}

const CHAIN_PRESETS: { label: string; dims: number[] }[] = [
  { label: '2 → 1 → 2', dims: [2, 1, 2] },
  { label: '2 → 2 → 1 → 2', dims: [2, 2, 1, 2] },
  { label: '1 → 2 → 1', dims: [1, 2, 1] },
];

export function FiniteThetaPanel({ config, onChangeConfig }: FiniteThetaPanelProps) {
  const [data, setData] = useState<FiniteThetaWasmPayload | null>(() => peekFiniteTheta(config));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const cached = peekFiniteTheta(config);
    if (cached) {
      setData(cached);
      setLoading(false);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    runFiniteTheta(config)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err?.toString() ?? 'Failed to evaluate finite Weil theta chain');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [config]);

  const cmChartData =
    data?.cm_progression.map((row) => ({
      order: row.derivative_order_a,
      exact: row.exact_discrete_exponent,
      asymptotic: Number(row.asymptotic_series.toFixed(2)),
    })) ?? [];

  const svChartData =
    data?.theta_chain.steps.map((st) => ({
      step: `Step ${st.step_index} (dim ${st.target_dim})`,
      topSv: Number(st.top_singular_value.toFixed(4)),
      bottomSv: Number(st.bottom_singular_value.toFixed(4)),
      rank: st.effective_rank,
    })) ?? [];

  const update = (patch: Partial<ThetaConfig>) => onChangeConfig({ ...config, ...patch });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <section style={toyStyles.card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <h3 style={{ ...toyStyles.sectionTitle, margin: 0 }}>
            Finite Weil Dual Pairs &amp; Where Integers Diverge
          </h3>
          {loading && <span style={{ fontSize: '12px', color: '#38bdf8', fontFamily: 'monospace' }}>Computing SVD &amp; adjoint checks...</span>}
        </div>
        <p style={{ margin: '0.35rem 0 0 0', color: '#9ca3af', fontSize: '13px', lineHeight: 1.5 }}>
          Compares finite-field theta lifts and <InlineMath math="O(2,\mathbb{F}_p)" /> Gram positivity against the p-adic CM derivations and positivity windows required over <InlineMath math="\mathbb{Z}" />.
        </p>
      </section>

      {error && (
        <div style={{ padding: '0.85rem 1rem', background: '#450a0a', color: '#fca5a5', border: '1px solid #7f1d1d', borderRadius: '6px', fontSize: '13px' }}>
          {error}
        </div>
      )}

      {data && (
        <>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <div style={metricCardStyle('#10b981')}>
              <div style={toyStyles.label}>Weil Unitarity Residual</div>
              <div style={{ fontSize: '19px', fontWeight: 700, fontFamily: 'monospace', color: '#34d399', marginTop: '0.2rem' }}>
                {data.theta_chain.weil_unitarity_residual.toExponential(2)}
              </div>
              <div style={{ fontSize: '11px', color: '#9ca3af' }}>Fourier + chirp on C[V(F_q)]</div>
            </div>
            <div style={metricCardStyle('#10b981')}>
              <div style={toyStyles.label}>Adjoint Identity Error</div>
              <div style={{ fontSize: '19px', fontWeight: 700, fontFamily: 'monospace', color: '#34d399', marginTop: '0.2rem' }}>
                {data.theta_chain.composite_seesaw_error.toExponential(2)}
              </div>
              <div style={{ fontSize: '11px', color: '#9ca3af' }}>Effective rank: {data.theta_chain.composite_effective_rank}</div>
            </div>
            <div style={metricCardStyle('#38bdf8')}>
              <div style={toyStyles.label}>p-Adic CM Exponent (p={data.cm_inert.prime})</div>
              <div style={{ fontSize: '19px', fontWeight: 700, fontFamily: 'monospace', color: '#38bdf8', marginTop: '0.2rem' }}>
                p^{data.cm_inert.exact_discrete_exponent}
              </div>
              <div style={{ fontSize: '11px', color: '#9ca3af' }}>
                at order a = {data.cm_inert.derivative_order_a}
              </div>
            </div>
            <div style={metricCardStyle(data.ranks_params.invariants_hold ? '#a78bfa' : '#ef4444')}>
              <div style={toyStyles.label}>Rank Growth Step</div>
              <div style={{ fontSize: '19px', fontWeight: 700, fontFamily: 'monospace', color: '#a78bfa', marginTop: '0.2rem' }}>
                {data.ranks_params.n_at_m} vs {data.ranks_params.rank_x_prime}
              </div>
              <div style={{ fontSize: '11px', color: '#9ca3af' }}>
                Start signature ({data.ranks_params.sig_y0[0]}, {data.ranks_params.sig_y0[1]}) → definite
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))', gap: '1rem' }}>
            <div style={toyStyles.card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.65rem' }}>
                <h4 style={{ ...toyStyles.sectionTitle, margin: 0 }}>Iterated Theta Chain SVD</h4>
                <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                  <select
                    aria-label="Weil Field Prime"
                    id="th-prime"
                    value={config.prime}
                    onChange={(e) => update({ prime: Number(e.target.value), extensionDegree: 1 })}
                    style={{ ...toyStyles.input, fontSize: '11px', padding: '0.25rem 0.45rem' }}
                  >
                    <option value={3}>p = 3 (F₃)</option>
                    <option value={5}>p = 5 (F₅)</option>
                    <option value={7}>p = 7 (F₇)</option>
                  </select>
                  <select
                    aria-label="Space Dimension Chain"
                    id="th-chain"
                    value={JSON.stringify(config.dimensions)}
                    onChange={(e) => update({ dimensions: JSON.parse(e.target.value) as number[] })}
                    style={{ ...toyStyles.input, fontSize: '11px', padding: '0.25rem 0.45rem' }}
                  >
                    {CHAIN_PRESETS.map((cp) => (
                      <option key={cp.label} value={JSON.stringify(cp.dims)}>{cp.label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div style={{ width: '100%', height: '235px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={svChartData} margin={{ top: 10, right: 20, bottom: 10, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#32333f" />
                    <XAxis dataKey="step" tick={{ fontSize: 11, fill: '#9ca3af' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} />
                    <Tooltip contentStyle={{ backgroundColor: '#1a1b22', borderColor: '#32333f', color: '#f3f4f6', fontSize: '12px' }} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Line type="monotone" dataKey="topSv" name="Top Singular Value σ₁" stroke="#38bdf8" strokeWidth={2} />
                    <Line type="monotone" dataKey="bottomSv" name="Bottom Singular Value σ_min" stroke="#f59e0b" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <details style={{ marginTop: '0.6rem', overflowX: 'auto' }}>
                <summary style={{ ...toyStyles.detailsSummary, fontSize: '12px', color: '#9ca3af' }}>
                  Inspect stepwise matrix ranks &amp; adjoint residuals
                </summary>
                <div style={{ marginTop: '0.5rem' }}>
                  <table style={toyStyles.table}>
                    <thead>
                      <tr>
                        <th style={toyStyles.th}>Step</th>
                        <th style={toyStyles.th}>Size</th>
                        <th style={toyStyles.th}>Rank</th>
                        <th style={toyStyles.th}>Adjoint Error</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.theta_chain.steps.map((st) => (
                        <tr key={st.step_index}>
                          <td style={{ ...toyStyles.td, color: '#38bdf8' }}>{st.step_index}</td>
                          <td style={toyStyles.td}>{st.rows} × {st.cols}</td>
                          <td style={toyStyles.td}>{st.effective_rank}</td>
                          <td style={{ ...toyStyles.td, color: '#34d399' }}>{st.seesaw_adjoint_error.toExponential(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </div>

            <div style={toyStyles.card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.65rem' }}>
                <h4 style={{ ...toyStyles.sectionTitle, margin: 0 }}>Katz p-Adic CM Derivation</h4>
                <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  <select
                    aria-label="Inert CM Prime p"
                    id="th-cm-prime"
                    value={config.cmPrime}
                    onChange={(e) => update({ cmPrime: Number(e.target.value) })}
                    style={{ ...toyStyles.input, fontSize: '11px', padding: '0.25rem 0.45rem' }}
                  >
                    {[3, 5, 7, 11, 13].map((p) => (
                      <option key={p} value={p}>CM p = {p}</option>
                    ))}
                  </select>
                  <input
                    aria-label="Derivative Order a"
                    id="th-cm-a"
                    type="number"
                    min={1}
                    max={5000}
                    value={config.cmOrderA}
                    onChange={(e) => update({ cmOrderA: Math.max(1, Math.min(5000, Number(e.target.value) || 100)) })}
                    style={{ ...toyStyles.input, width: '70px', fontSize: '11px', padding: '0.25rem 0.45rem' }}
                    title="Iteration order a"
                  />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.55rem', marginBottom: '0.65rem', fontSize: '12px' }}>
                <div style={toyStyles.panel}>
                  <div style={{ color: '#9ca3af', fontWeight: 600, marginBottom: '0.2rem' }}>Ordinary (A = 1)</div>
                  <InlineMath math="D^p = A(E,\omega)D = D" />
                  <div style={{ color: '#9ca3af', fontSize: '11px', marginTop: '0.2rem' }}>Fixed; no extra p-divisibility.</div>
                </div>
                <div style={{ ...toyStyles.panel, borderLeft: '2px solid #38bdf8' }}>
                  <div style={{ color: '#38bdf8', fontWeight: 600, marginBottom: '0.2rem' }}>Inert / Supersingular (A = 0)</div>
                  <InlineMath math="D^p \equiv 0 \pmod{p}" />
                  <div style={{ color: '#cbd5e1', fontSize: '11px', marginTop: '0.2rem' }}>Yields ⌊a/p⌋ + ⌊a/p³⌋ + … factors.</div>
                </div>
              </div>
              <div style={{ width: '100%', height: '225px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={cmChartData} margin={{ top: 8, right: 16, bottom: 26, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#32333f" />
                    <XAxis dataKey="order" tick={{ fontSize: 11, fill: '#9ca3af' }} label={{ value: 'Iteration Order a', position: 'insideBottom', offset: -12, fill: '#9ca3af', fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} />
                    <Tooltip contentStyle={{ backgroundColor: '#1a1b22', borderColor: '#32333f', color: '#f3f4f6', fontSize: '12px' }} />
                    <Legend verticalAlign="top" height={24} wrapperStyle={{ fontSize: '11px' }} />
                    <Line type="monotone" dataKey="exact" name="Exact discrete exponent" stroke="#38bdf8" strokeWidth={2} />
                    <Line type="monotone" dataKey="asymptotic" name="Continuous estimate" stroke="#a78bfa" strokeDasharray="4 4" dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div style={toyStyles.card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
              <h4 style={{ ...toyStyles.sectionTitle, margin: 0 }}>
                Finite Orthogonal Pair, Positivity Window &amp; Siegel Check
              </h4>
              <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                <select
                  aria-label="Unitary Params (k, m, t)"
                  id="th-kmt"
                  value={`${config.paramsK},${config.paramsM},${config.paramsT}`}
                  onChange={(e) => {
                    const [k, m, t] = e.target.value.split(',').map(Number);
                    update({ paramsK: k, paramsM: m, paramsT: t });
                  }}
                  style={{ ...toyStyles.input, fontSize: '11px', padding: '0.25rem 0.45rem' }}
                >
                  <option value="10,4,21">Params (10,4,21) → 98 vs 97</option>
                  <option value="12,4,25">Params (12,4,25) → 116 vs 115</option>
                  <option value="14,6,31">Params (14,6,31) → 206 vs 205</option>
                </select>
                <select
                  aria-label="Siegel Field Q(√d, √2)"
                  id="th-siegel-d"
                  value={config.siegelD}
                  onChange={(e) => update({ siegelD: Number(e.target.value) })}
                  style={{ ...toyStyles.input, fontSize: '11px', padding: '0.25rem 0.45rem' }}
                >
                  <option value={-7}>Siegel d = -7</option>
                  <option value={-11}>Siegel d = -11</option>
                  <option value={-15}>Siegel d = -15</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.75rem', fontSize: '12px', color: '#d4d4d8', lineHeight: 1.55 }}>
              <div style={toyStyles.panel}>
                <div style={{ color: '#a78bfa', fontWeight: 600, marginBottom: '0.25rem' }}>
                  Dual Pair O(2, F_{data.orthogonal_dual_pair.prime}) × SL₂
                </div>
                <div style={{ fontFamily: 'monospace', fontSize: '11px' }}>
                  |O(2)| = {data.orthogonal_dual_pair.o_v_order}, residual = {data.orthogonal_dual_pair.o_v_equivariance_residual.toExponential(1)}<br />
                  Gram rank = {data.orthogonal_dual_pair.gram_rank}/{data.orthogonal_dual_pair.prime}, det(ΘΘ*) = {data.orthogonal_dual_pair.gram_nonzero_det.toFixed(4)}
                </div>
                <div style={{ color: '#9ca3af', fontSize: '11px', marginTop: '0.3rem' }}>
                  {data.orthogonal_dual_pair.mathematical_boundary_note}
                </div>
              </div>

              <div style={toyStyles.panel}>
                <div style={{ color: '#34d399', fontWeight: 600, marginBottom: '0.25rem' }}>
                  Two-Scale Positivity Window (u ∈ [t, t²])
                </div>
                <div style={{ fontFamily: 'monospace', fontSize: '11px' }}>
                  t = {data.window_positivity.grid_t.toFixed(1)}, X = {data.window_positivity.scale_x.toFixed(1)}<br />
                  avg = {data.window_positivity.weighted_average_bound.toExponential(2)} ≤ e^(-t) = {data.window_positivity.target_exp_neg_t.toExponential(2)}<br />
                  witness u* = {data.window_positivity.witness_u.toFixed(2)} (val = {data.window_positivity.witness_sub_val.toExponential(2)})
                </div>
              </div>
            </div>

            <div style={{ marginTop: '0.75rem', fontSize: '12px', color: '#9ca3af' }}>
              Biquadratic Siegel Check (<InlineMath math={`K = \\mathbb{Q}(\\sqrt{${data.siegel_contrast.fundamental_discriminant_d}}, \\sqrt{2})`} />): verified <InlineMath math="\theta^p \equiv g_p(\theta) \pmod p" /> at {data.siegel_contrast.admissible_primes_checked.length} primes; explicit Lemma 6 ratio at <InlineMath math={`H = ${data.siegel_contrast.weight_h}`} /> is <InlineMath math={`S_2/S_1 = ${data.siegel_contrast.weight_ratio_s2_over_s1.toExponential(2)}`} /> (asymptotic <InlineMath math="S_2/S_1 = O(1/H) \to 0" /> drives <InlineMath math="\frac{3}{4}(1 + S_2/S_1) \to \frac{3}{4} < \frac{7}{8}" />).
            </div>

            <details style={{ marginTop: '0.75rem' }}>
              <summary style={{ ...toyStyles.detailsSummary, fontSize: '12px', color: '#9ca3af' }}>
                Read the three ways finite fields diverge from the integers (ℤ) &amp; unitary signature check
              </summary>
              <div style={{ marginTop: '0.65rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.65rem', fontSize: '12px', color: '#d4d4d8', lineHeight: 1.5 }}>
                  {data.cm_inert.structural_breaks_from_fq.map((item, idx) => (
                    <div key={idx} style={toyStyles.panel}>
                      <strong style={{ color: '#38bdf8' }}>{idx + 1}. </strong>
                      {item}
                    </div>
                  ))}
                </div>
                <div style={{ fontSize: '12px', color: '#9ca3af' }}>
                  <BlockMath math={`r = k + m - 1 = ${data.ranks_params.r},\\quad \\mathrm{sig}(Y_0) = (${data.ranks_params.sig_y0[0]}, ${data.ranks_params.sig_y0[1]}),\\quad N(m) = ${data.ranks_params.n_at_m} = ${data.ranks_params.rank_x_prime} + 1`} />
                </div>
              </div>
            </details>
          </div>
        </>
      )}
    </div>
  );
}
