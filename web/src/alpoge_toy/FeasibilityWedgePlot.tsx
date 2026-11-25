import { useEffect, useMemo, useState } from 'react';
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
import type { CurveFixture, FeasibilityWedgePoint, MultiplicitySolveReport, StepanovWasmPayload } from './types';
import { runStepanovSweep } from './wasmClient';

interface FeasibilityWedgePlotProps {
  fixtures: CurveFixture[];
  fixtureId: string;
  extensionDegree: number;
  degreeA: number;
  blocksB: number;
  multiplicityM: number;
  onChangeFixtureId: (id: string) => void;
  onChangeExtensionDegree: (n: number) => void;
  onChangeDegreeA: (a: number) => void;
  onChangeBlocksB: (b: number) => void;
  onChangeMultiplicityM: (m: number) => void;
}

function SolverCard({ title, rep }: { title: string; rep: MultiplicitySolveReport }) {
  return (
    <div style={metricCardStyle(rep.phi_nonzero_verified && rep.vanishing_verified ? '#10b981' : '#f59e0b')}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
        <strong style={{ fontSize: '13px', color: '#f3f4f6' }}>{title}</strong>
        <span style={{ fontSize: '11px', fontFamily: 'monospace', color: rep.phi_nonzero_verified && rep.vanishing_verified ? '#34d399' : '#fbbf24' }}>
          {rep.phi_nonzero_verified && rep.vanishing_verified ? 'VERIFIED Φ ≠ 0' : 'NO KERNEL ELEMENT'}
        </span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem 0.75rem', fontSize: '12px', fontFamily: 'monospace', color: '#d4d4d8' }}>
        <div>Matrix: {rep.equations} × {rep.unknowns}</div>
        <div>Rank / Null: {rep.matrix_rank} / {rep.nullspace_dim}</div>
        <div>deg(Φ): {rep.phi_nonzero_verified ? rep.poly_degree : '—'}</div>
        <div>Deduced N_q ≤ {Number.isFinite(rep.bound_n_q) ? rep.bound_n_q.toFixed(1) : '∞'}</div>
        <div>Trivial Bound: {rep.trivial_bound_n_q.toFixed(0)}</div>
        <div>True N_q: {rep.projective_points}</div>
      </div>
      <div style={{ marginTop: '0.5rem', display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
        <span style={toyStyles.codeChip}>
          m {rep.crossed_characteristic_p ? '≥' : '<'} p ({rep.multiplicity_m} vs {rep.prime})
        </span>
        <span style={{ ...toyStyles.codeChip, color: rep.classical_factorial_valid ? '#a7f3d0' : '#fca5a5' }}>
          1/k!: {rep.classical_factorial_valid ? 'defined' : 'breaks (p! ≡ 0)'}
        </span>
      </div>
    </div>
  );
}

export function FeasibilityWedgePlot({
  fixtures,
  fixtureId,
  extensionDegree,
  degreeA,
  blocksB,
  multiplicityM,
  onChangeFixtureId,
  onChangeExtensionDegree,
  onChangeDegreeA,
  onChangeBlocksB,
  onChangeMultiplicityM,
}: FeasibilityWedgePlotProps) {
  const [data, setData] = useState<StepanovWasmPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hoveredCell, setHoveredCell] = useState<FeasibilityWedgePoint | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    runStepanovSweep(fixtureId, extensionDegree, degreeA, blocksB, multiplicityM)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err?.toString() ?? 'Stepanov solver error');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fixtureId, extensionDegree, degreeA, blocksB, multiplicityM]);

  const ridgeCurveData = useMemo(() => {
    if (!data) return [];
    const byM = new Map<number, FeasibilityWedgePoint[]>();
    data.wedge_sweep.points.forEach((pt) => {
      if (pt.is_feasible && Number.isFinite(pt.bound_n_q)) {
        const arr = byM.get(pt.multiplicity_m) ?? [];
        arr.push(pt);
        byM.set(pt.multiplicity_m, arr);
      }
    });
    const out: { m: number; bestBound: number; optimalA: number; trivial: number; hasseUpper: number }[] = [];
    Array.from(byM.entries())
      .sort((a, b) => a[0] - b[0])
      .forEach(([m, pts]) => {
        const best = pts.reduce((acc, cur) => (cur.bound_n_q < acc.bound_n_q ? cur : acc), pts[0]);
        out.push({
          m,
          bestBound: best.bound_n_q,
          optimalA: best.degree_a,
          trivial: data.wedge_sweep.trivial_n_q,
          hasseUpper: data.wedge_sweep.hasse_upper_n_q,
        });
      });
    return out;
  }, [data]);

  const heatmapGrid = useMemo(() => {
    if (!data) return { mVals: [] as number[], aVals: [] as number[], cellMap: new Map<string, FeasibilityWedgePoint>() };
    const cellMap = new Map<string, FeasibilityWedgePoint>();
    const mSet = new Set<number>();
    const aSet = new Set<number>();
    data.wedge_sweep.points.forEach((pt) => {
      mSet.add(pt.multiplicity_m);
      aSet.add(pt.degree_a);
      cellMap.set(`${pt.multiplicity_m}:${pt.degree_a}`, pt);
    });
    return {
      mVals: Array.from(mSet).sort((x, y) => x - y),
      aVals: Array.from(aSet).sort((x, y) => x - y),
      cellMap,
    };
  }, [data]);

  const siegelM1 = data?.siegel_baseline;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <section style={toyStyles.card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.75rem' }}>
          <h2 style={{ ...toyStyles.sectionTitle, margin: 0 }}>
            Stepanov High-Multiplicity Solvers (<InlineMath math="m \ge p" />) &amp; Order-1 Contrast
          </h2>
          {loading && <span style={{ fontSize: '12px', color: '#38bdf8', fontFamily: 'monospace' }}>Running RREF over F_q...</span>}
        </div>

        <p style={{ margin: '0 0 1rem 0', color: '#d4d4d8', fontSize: '13px', lineHeight: 1.6 }}>
          Contrasts OpenAI Family 003&apos;s order-1 Siegel-zero evaluation determinant (<InlineMath math="m = 1" />, stopping at contradiction bound <InlineMath math="1 \le 7/8" />) against finite-field Stepanov vanishing at order <InlineMath math="m \approx \sqrt{q}" /> computed cleanly past <InlineMath math="m \ge p" /> via Lucas&apos;s theorem on Hasse hyperderivatives.
        </p>

        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', minWidth: '220px', flex: '1 1 220px' }}>
            <label htmlFor="st-fixture" style={toyStyles.label}>Finite-Field Curve</label>
            <select
              id="st-fixture"
              value={fixtureId}
              onChange={(e) => onChangeFixtureId(e.target.value)}
              style={toyStyles.input}
            >
              {fixtures.filter((f) => Math.pow(f.prime, f.extension_degree) <= 49).map((fx) => (
                <option key={fx.id} value={fx.id}>{fx.label}</option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <label htmlFor="st-ext" style={toyStyles.label}>Extension n</label>
            <select
              id="st-ext"
              value={extensionDegree}
              onChange={(e) => onChangeExtensionDegree(Number(e.target.value))}
              style={toyStyles.input}
            >
              <option value={1}>n = 1</option>
              <option value={2}>n = 2</option>
            </select>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <label htmlFor="st-a" style={toyStyles.label}>x-Degree (A)</label>
            <input id="st-a" type="number" min={1} max={40} value={degreeA} onChange={(e) => onChangeDegreeA(Math.max(1, Math.min(40, Number(e.target.value) || 1)))} style={{ ...toyStyles.input, width: '75px' }} />
            <span style={{ fontSize: '10px', color: '#9ca3af' }}>Degree budget</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <label htmlFor="st-b" style={toyStyles.label}>Frobenius Blocks (B)</label>
            <input id="st-b" type="number" min={1} max={12} value={blocksB} onChange={(e) => onChangeBlocksB(Math.max(1, Math.min(12, Number(e.target.value) || 1)))} style={{ ...toyStyles.input, width: '75px' }} />
            <span style={{ fontSize: '10px', color: '#9ca3af' }}>x^(p·j) terms</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <label htmlFor="st-m" style={toyStyles.label}>Multiplicity (m)</label>
            <input id="st-m" type="number" min={1} max={24} value={multiplicityM} onChange={(e) => onChangeMultiplicityM(Math.max(1, Math.min(24, Number(e.target.value) || 1)))} style={{ ...toyStyles.input, width: '75px' }} />
            <span style={{ fontSize: '10px', color: '#9ca3af' }}>Zeros per point</span>
          </div>
        </div>

        {data && (
          <div style={{ marginTop: '0.9rem', padding: '0.65rem 0.85rem', borderRadius: '6px', background: '#1e1e24', borderLeft: `3px solid ${data.hasse_report.crossed_characteristic_p ? '#38bdf8' : data.hasse_report.phi_nonzero_verified ? '#10b981' : '#f59e0b'}`, fontSize: '12px', color: '#e2e8f0', lineHeight: 1.5 }}>
            <strong>Live Takeaway: </strong>
            {data.hasse_report.crossed_characteristic_p
              ? `Multiplicity m = ${multiplicityM} crossed prime characteristic p = ${data.fixture.prime}! Standard 1/k! calculus breaks (see red k = p row below), while Lucas hyperderivatives still prove a valid degree-${data.hasse_report.poly_degree} bound N_q ≤ ${data.hasse_report.bound_n_q.toFixed(1)}.`
              : data.hasse_report.phi_nonzero_verified
              ? `Valid auxiliary polynomial found (deg ${data.hasse_report.poly_degree}), proving N_q ≤ ${data.hasse_report.bound_n_q.toFixed(1)} vs trivial ${data.hasse_report.trivial_bound_n_q.toFixed(0)}. Tip: click any cyan cell in the heatmap below to cross m ≥ p, or click emerald cells near m*.`
              : `Insufficient degree budget at (A=${degreeA}, B=${blocksB}, m=${multiplicityM}): constraint equations outnumber unknowns. Increase A/B or click any green/cyan tile in the heatmap below.`}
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
          <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
            <SolverCard title="Hasse Hyperderivative Solver (Algebraic)" rep={data.hasse_report} />
            <SolverCard title="Frobenius-Wronskian Solver (Point Evaluation)" rep={data.wronskian_report} />
            {siegelM1 && (
              <div style={metricCardStyle('#38bdf8')}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <strong style={{ fontSize: '13px', color: '#38bdf8' }}>Order-1 Siegel &amp; Local-Ring Stepanov</strong>
                  <span style={{ fontSize: '11px', fontFamily: 'monospace', color: '#34d399' }}>
                    {siegelM1.frobenius_congruence_verified ? 'θ^p ≡ g_p(θ) OK' : 'Check failed'}
                  </span>
                </div>
                <div style={{ fontSize: '12px', fontFamily: 'monospace', color: '#d4d4d8', lineHeight: 1.55 }}>
                  <div>Siegel m = 1: 3/4·(1+S₂/S₁) = {siegelM1.contradiction_limit_ratio.toFixed(4)}</div>
                  <div>Curve Stepanov: m·|S_+| = {data.stepanov_root_cost.curve_product_m_s} ≤ deg(Φ) = {data.stepanov_root_cost.poly_degree}</div>
                  <div>Local-ring stepanov_count: E ≤ ⌊deg(Φ)/q⌋ = {data.stepanov_root_cost.local_ring_max_order_e} (q = {data.stepanov_root_cost.field_size_q})</div>
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.25rem' }}>
            <div style={toyStyles.card}>
              <h3 style={toyStyles.sectionTitle}>Optimal Bound vs. Multiplicity <InlineMath math="m" /></h3>
              <div style={{ width: '100%', height: '270px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={ridgeCurveData} margin={{ top: 12, right: 20, bottom: 10, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#3f3f46" />
                    <XAxis dataKey="m" tick={{ fontSize: 11, fill: '#9ca3af' }} label={{ value: 'Multiplicity m', position: 'insideBottom', offset: -4, fill: '#9ca3af', fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} domain={['auto', 'auto']} />
                    <Tooltip contentStyle={{ backgroundColor: '#1e1e24', borderColor: '#3f3f46', color: '#f3f4f6', fontSize: '12px' }} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <ReferenceLine x={1} stroke="#38bdf8" strokeDasharray="4 4" label={{ value: 'm=1 (Order-1)', fill: '#38bdf8', fontSize: 10, position: 'insideTopRight' }} />
                    <ReferenceLine x={data.fixture.prime} stroke="#ef4444" strokeDasharray="4 4" label={{ value: `p=${data.fixture.prime}`, fill: '#ef4444', fontSize: 10, position: 'top' }} />
                    <ReferenceLine y={data.wedge_sweep.trivial_n_q} stroke="#9ca3af" strokeDasharray="3 3" label={{ value: 'Trivial', fill: '#9ca3af', fontSize: 10 }} />
                    <Line type="monotone" dataKey="bestBound" name="Min Upper Bound B(A*, m)" stroke="#f59e0b" strokeWidth={2.5} />
                    <Line type="monotone" dataKey="hasseUpper" name="Hasse-Weil q + 1 + 2g√q" stroke="#34d399" dot={false} strokeDasharray="5 5" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div style={{ fontSize: '11px', color: '#9ca3af', marginTop: '0.4rem' }}>
                Optimal ridge: (A*, B*, m*) = ({data.wedge_sweep.optimal_degree_a}, {data.wedge_sweep.optimal_blocks_b}, {data.wedge_sweep.optimal_multiplicity_m}) giving N_q ≤ {data.wedge_sweep.optimal_bound_n_q.toFixed(1)} vs √q ≈ {Math.sqrt(data.q).toFixed(2)}.
              </div>
            </div>

            <div style={toyStyles.card}>
              <h3 style={toyStyles.sectionTitle}>Classical <InlineMath math="1/k!" /> Failure vs. Lucas Hyperderivatives</h3>
              <div style={{ marginBottom: '0.5rem', fontSize: '12px', color: '#cbd5e1' }}>
                <BlockMath math={`D^{(k)}(X^{${data.classical_vs_lucas[0]?.n_binom ?? data.fixture.prime}}) = \\binom{${data.classical_vs_lucas[0]?.n_binom ?? data.fixture.prime}}{k} \\bmod ${data.fixture.prime}`} />
              </div>
              <table style={toyStyles.table}>
                <thead>
                  <tr>
                    <th style={toyStyles.th}>Order k</th>
                    <th style={toyStyles.th}>Lucas mod {data.fixture.prime}</th>
                    <th style={toyStyles.th}>Classical (n! / k!(n-k)!) mod {data.fixture.prime}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.classical_vs_lucas.map((row) => {
                    const isBreak = row.k === data.fixture.prime;
                    return (
                      <tr key={row.k} style={isBreak ? { background: 'rgba(239, 68, 68, 0.12)' } : undefined}>
                        <td style={{ ...toyStyles.td, color: isBreak ? '#fca5a5' : '#38bdf8', fontWeight: isBreak ? 700 : 400 }}>
                          k = {row.k} {isBreak ? '(k = p)' : row.k > data.fixture.prime ? '(k > p)' : ''}
                        </td>
                        <td style={{ ...toyStyles.td, color: '#34d399' }}>{row.lucas_mod_p}</td>
                        <td style={{ ...toyStyles.td, color: row.factorial_defined ? '#d4d4d8' : '#ef4444' }}>
                          {row.classical_factorial_mod_p !== null ? row.classical_factorial_mod_p : 'Undefined (p! ≡ 0 mod p)'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div style={toyStyles.card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
              <h3 style={{ ...toyStyles.sectionTitle, margin: 0 }}>(A, m) Feasibility Wedge Heatmap (Click/Hover Cell)</h3>
              <span style={{ fontSize: '11px', color: '#9ca3af', fontFamily: 'monospace' }}>
                {hoveredCell
                  ? `(A=${hoveredCell.degree_a}, B=${hoveredCell.blocks_b}, m=${hoveredCell.multiplicity_m}): ${hoveredCell.is_feasible ? `N_q ≤ ${hoveredCell.bound_n_q.toFixed(1)}` : 'Infeasible (2A ≤ m)'}`
                  : `Red line marks m = p (${data.fixture.prime}); green cells beat trivial bound`}
              </span>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <div style={{ display: 'inline-grid', gridTemplateColumns: `48px repeat(${heatmapGrid.aVals.length}, minmax(16px, 22px))`, gap: '2px', fontSize: '10px', fontFamily: 'monospace' }}>
                <div style={{ color: '#9ca3af', textAlign: 'right', paddingRight: '4px' }}>m \ A</div>
                {heatmapGrid.aVals.map((a) => (
                  <div key={a} style={{ textAlign: 'center', color: a % 5 === 0 || a === 1 ? '#9ca3af' : '#52525b' }}>{a}</div>
                ))}
                {heatmapGrid.mVals.map((m) => (
                  <div key={m} style={{ display: 'contents' }}>
                    <div style={{ color: m === data.fixture.prime ? '#ef4444' : m === data.wedge_sweep.optimal_multiplicity_m ? '#34d399' : '#9ca3af', textAlign: 'right', paddingRight: '4px', fontWeight: m === data.fixture.prime || m === data.wedge_sweep.optimal_multiplicity_m ? 700 : 400 }}>
                      m={m}
                    </div>
                    {heatmapGrid.aVals.map((a) => {
                      const pt = heatmapGrid.cellMap.get(`${m}:${a}`);
                      if (!pt || !pt.is_feasible) {
                        return <div key={`${m}:${a}`} style={{ height: '16px', background: '#1e1e24', borderRadius: '2px' }} />;
                      }
                      const isOptimal = a === data.wedge_sweep.optimal_degree_a && m === data.wedge_sweep.optimal_multiplicity_m;
                      const isCurrent = a === degreeA && m === multiplicityM;
                      const bg = !pt.beats_trivial
                        ? '#3f3f46'
                        : pt.crossed_characteristic_p
                        ? '#0284c7'
                        : '#059669';
                      return (
                        <div
                          key={`${m}:${a}`}
                          onMouseEnter={() => setHoveredCell(pt)}
                          onClick={() => {
                            onChangeDegreeA(a);
                            onChangeMultiplicityM(m);
                            if (pt.blocks_b > 0 && pt.blocks_b <= 12) onChangeBlocksB(pt.blocks_b);
                          }}
                          style={{
                            height: '16px',
                            background: bg,
                            opacity: pt.beats_trivial ? Math.max(0.45, Math.min(1, data.wedge_sweep.trivial_n_q / (pt.bound_n_q * 1.15))) : 0.45,
                            borderRadius: '2px',
                            cursor: 'pointer',
                            outline: isCurrent ? '2px solid #f59e0b' : isOptimal ? '2px solid #f3f4f6' : 'none',
                          }}
                          title={`A=${a}, B=${pt.blocks_b}, m=${m}: N_q ≤ ${pt.bound_n_q.toFixed(1)}`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
            <div style={{ display: 'flex', gap: '1rem', marginTop: '0.6rem', fontSize: '11px', color: '#9ca3af', flexWrap: 'wrap' }}>
              <span>■ Emerald: Feasible &lt; Trivial (m &lt; p)</span>
              <span style={{ color: '#38bdf8' }}>■ Cyan: Feasible &lt; Trivial (m ≥ p crossed)</span>
              <span style={{ outline: '1px solid #f3f4f6', padding: '0 4px' }}>White border: Optimal m*</span>
              <span style={{ outline: '1px solid #f59e0b', padding: '0 4px', color: '#f59e0b' }}>Amber border: Active (A, m)</span>
            </div>
          </div>

          {data.certificate && (
            <div style={toyStyles.card}>
              <h3 style={toyStyles.sectionTitle}>Exportable Lean-Compatible Certificate JSON</h3>
              <pre style={{ margin: 0, padding: '0.75rem', background: '#1e1e24', borderRadius: '4px', fontSize: '11px', color: '#a7f3d0', overflowX: 'auto', maxHeight: '220px' }}>
                {JSON.stringify(data.certificate, null, 2)}
              </pre>
            </div>
          )}
        </>
      )}
    </div>
  );
}
