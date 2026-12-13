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
import { peekStepanovSweep, runStepanovSweep } from './wasmClient';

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
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem', gap: '0.5rem' }}>
        <strong style={{ fontSize: '13px', color: '#f3f4f6' }}>{title}</strong>
        <span style={{ fontSize: '11px', fontFamily: 'monospace', color: rep.phi_nonzero_verified && rep.vanishing_verified ? '#34d399' : '#fbbf24' }}>
          {rep.phi_nonzero_verified && rep.vanishing_verified ? 'VERIFIED Φ ≠ 0' : 'NO SOLUTION'}
        </span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.3rem 0.75rem', fontSize: '12px', fontFamily: 'monospace', color: '#d4d4d8' }}>
        <div>Matrix: {rep.equations} × {rep.unknowns}</div>
        <div>Rank / Null: {rep.matrix_rank} / {rep.nullspace_dim}</div>
        <div>deg(Φ): {rep.phi_nonzero_verified ? rep.poly_degree : '—'}</div>
        <div>Bound N_q ≤ {rep.bound_n_q !== null && Number.isFinite(rep.bound_n_q) ? rep.bound_n_q.toFixed(1) : '∞'}</div>
        <div>Trivial Bound: {rep.trivial_bound_n_q.toFixed(0)}</div>
        <div>True N_q: {rep.projective_points}</div>
      </div>
      <div style={{ marginTop: '0.45rem', display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
        <span style={toyStyles.codeChip}>
          m {rep.crossed_characteristic_p ? '≥' : '<'} p ({rep.multiplicity_m} vs {rep.prime})
        </span>
        <span style={{ ...toyStyles.codeChip, color: rep.classical_factorial_valid ? '#a7f3d0' : '#fca5a5' }}>
          1/k!: {rep.classical_factorial_valid ? 'defined' : 'fails (p! ≡ 0)'}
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
  const [data, setData] = useState<StepanovWasmPayload | null>(() =>
    peekStepanovSweep(fixtureId, extensionDegree, degreeA, blocksB, multiplicityM)
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hoveredCell, setHoveredCell] = useState<FeasibilityWedgePoint | null>(null);
  const [copiedCert, setCopiedCert] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const cached = peekStepanovSweep(fixtureId, extensionDegree, degreeA, blocksB, multiplicityM);
    if (cached) {
      setData(cached);
      setLoading(false);
      setError(null);
      return;
    }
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
      if (pt.is_feasible && pt.bound_n_q !== null && Number.isFinite(pt.bound_n_q)) {
        const arr = byM.get(pt.multiplicity_m) ?? [];
        arr.push(pt);
        byM.set(pt.multiplicity_m, arr);
      }
    });
    const out: { m: number; bestBound: number; optimalA: number; trivial: number; hasseUpper: number }[] = [];
    Array.from(byM.entries())
      .sort((a, b) => a[0] - b[0])
      .forEach(([m, pts]) => {
        const best = pts.reduce(
          (acc, cur) => ((cur.bound_n_q ?? Infinity) < (acc.bound_n_q ?? Infinity) ? cur : acc),
          pts[0]
        );
        out.push({
          m,
          bestBound: Number((best.bound_n_q ?? 0).toFixed(2)),
          optimalA: best.degree_a,
          trivial: data.wedge_sweep.trivial_n_q,
          hasseUpper: Number(data.wedge_sweep.hasse_upper_n_q.toFixed(2)),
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
  const activeFixture = fixtures.find((f) => f.id === fixtureId);
  const canUseExt2 = activeFixture ? Math.pow(activeFixture.prime, 2) <= 49 : false;
  const safeExt = canUseExt2 ? Math.min(extensionDegree, 2) : 1;
  const currentQ = activeFixture ? Math.pow(activeFixture.prime, safeExt) : 29;
  const maxDegreeA = Math.min(40, Math.max(1, currentQ - 1));
  const maxMultiplicityM = activeFixture?.curve.kind === 'artin_schreier_quadratic'
    ? Math.min(currentQ - 1, 16)
    : Math.min(Math.floor((currentQ - 1) / 2) + 1, currentQ - 1);
  const hasBlueTiles = Boolean(
    data?.wedge_sweep.points.some((pt) => pt.is_feasible && pt.beats_trivial && pt.crossed_characteristic_p)
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <section style={toyStyles.card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.65rem' }}>
          <h3 style={{ ...toyStyles.sectionTitle, margin: 0 }}>
            High-Multiplicity Vanishing (<InlineMath math="m \ge p" />) vs. Siegel&apos;s <InlineMath math="m = 1" /> Method
          </h3>
          {loading && <span style={{ fontSize: '12px', color: '#38bdf8', fontFamily: 'monospace' }}>Solving RREF over F_q...</span>}
        </div>

        <div style={{ display: 'flex', gap: '0.85rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', minWidth: '210px', flex: '1 1 210px' }}>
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

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <label htmlFor="st-ext" style={toyStyles.label}>Extension (n)</label>
            <select
              id="st-ext"
              value={safeExt}
              onChange={(e) => onChangeExtensionDegree(Number(e.target.value))}
              style={toyStyles.input}
            >
              <option value={1}>n = 1</option>
              {canUseExt2 && <option value={2}>n = 2</option>}
            </select>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <label htmlFor="st-a" style={toyStyles.label}>x-Degree (A)</label>
            <input id="st-a" type="number" min={1} max={maxDegreeA} value={degreeA} onChange={(e) => onChangeDegreeA(Math.max(1, Math.min(maxDegreeA, Number(e.target.value) || 1)))} style={{ ...toyStyles.input, width: '70px' }} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <label htmlFor="st-b" style={toyStyles.label}>Frobenius Blocks (B)</label>
            <input id="st-b" type="number" min={1} max={12} value={blocksB} onChange={(e) => onChangeBlocksB(Math.max(1, Math.min(12, Number(e.target.value) || 1)))} style={{ ...toyStyles.input, width: '70px' }} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <label htmlFor="st-m" style={toyStyles.label}>Multiplicity (m)</label>
            <input id="st-m" type="number" min={1} max={maxMultiplicityM} value={multiplicityM} onChange={(e) => onChangeMultiplicityM(Math.max(1, Math.min(maxMultiplicityM, Number(e.target.value) || 1)))} style={{ ...toyStyles.input, width: '70px' }} />
          </div>
        </div>

        {data && (
          <div style={toyStyles.takeawayBar(data.hasse_report.crossed_characteristic_p ? '#38bdf8' : data.hasse_report.phi_nonzero_verified ? '#10b981' : '#f59e0b')}>
            <strong>Takeaway: </strong>
            {data.hasse_report.crossed_characteristic_p && data.hasse_report.bound_n_q !== null
              ? `Multiplicity m = ${multiplicityM} crosses prime characteristic p = ${data.fixture.prime}. Standard 1/k! division fails (highlighted red below), while Lucas hyperderivatives yield a degree-${data.hasse_report.poly_degree} polynomial proving N_q ≤ ${data.hasse_report.bound_n_q.toFixed(1)}.`
              : data.hasse_report.phi_nonzero_verified && data.hasse_report.bound_n_q !== null
              ? `Auxiliary polynomial found (deg ${data.hasse_report.poly_degree}), proving N_q ≤ ${data.hasse_report.bound_n_q.toFixed(1)} vs. the trivial bound ${data.hasse_report.trivial_bound_n_q.toFixed(0)}. ${hasBlueTiles ? 'Click any blue tile in the heatmap below to push m ≥ p.' : 'Click tiles in the heatmap below to explore tighter (A, m) bounds (or switch to F₂₅ to cross m ≥ p).'}`
              : `No nonzero auxiliary polynomial at (A=${degreeA}, B=${blocksB}, m=${multiplicityM}) because constraints exceed unknowns. Increase A or B, or click a green/blue tile in the heatmap.`}
          </div>
        )}

        <details style={{ marginTop: '0.75rem' }}>
          <summary style={{ ...toyStyles.detailsSummary, fontSize: '12px', color: '#9ca3af' }}>
            How does Stepanov vanishing compare with OpenAI&apos;s m = 1 determinant?
          </summary>
          <p style={{ margin: '0.5rem 0 0 0', color: '#cbd5e1', fontSize: '12.5px', lineHeight: 1.55 }}>
            OpenAI Result 003&apos;s Siegel-zero determinant constrains evaluation at target points to order <InlineMath math="m = 1" /> (reaching <InlineMath math="1 \le 7/8" />). Raising multiplicity to <InlineMath math="m \approx \sqrt{q}" /> multiplies leverage <InlineMath math="m" />-fold; when <InlineMath math="m \ge p" />, ordinary <InlineMath math="1/k!" /> derivatives fail mod <InlineMath math="p" />, so both solvers use division-free Hasse hyperderivatives via Lucas&apos;s theorem.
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
            <SolverCard title="Hasse Hyperderivative Solver" rep={data.hasse_report} />
            <SolverCard title="Frobenius–Wronskian Solver" rep={data.wronskian_report} />
            {siegelM1 && (
              <div style={metricCardStyle('#38bdf8')}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                  <strong style={{ fontSize: '13px', color: '#38bdf8' }}>Siegel m = 1 &amp; Local-Ring Comparison</strong>
                  <span style={{ fontSize: '11px', fontFamily: 'monospace', color: '#34d399' }}>
                    {siegelM1.frobenius_congruence_verified ? 'θ^p ≡ g_p(θ) OK' : 'Check failed'}
                  </span>
                </div>
                <div style={{ fontSize: '12px', fontFamily: 'monospace', color: '#d4d4d8', lineHeight: 1.55 }}>
                  <div>Siegel (m = 1): explicit S₂/S₁ = {siegelM1.weight_ratio_s2_over_s1.toExponential(2)} (O(1/H) → 0)</div>
                  <div>Curve Stepanov: m·|S_+| = {data.stepanov_root_cost.curve_product_m_s} ≤ deg(Φ) = {data.stepanov_root_cost.poly_degree}</div>
                  <div>Local-ring bound: E ≤ ⌊deg(Φ)/q⌋ = {data.stepanov_root_cost.local_ring_max_order_e} (q = {data.stepanov_root_cost.field_size_q})</div>
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))', gap: '1rem' }}>
            <div style={toyStyles.card}>
              <h4 style={{ ...toyStyles.sectionTitle, marginBottom: '0.2rem' }}>Symbolic Degree-Budget Envelope vs. Multiplicity (<InlineMath math="m" />)</h4>
              <p style={{ margin: '0 0 0.5rem 0', fontSize: '11.5px', color: '#9ca3af', lineHeight: 1.45 }}>
                Plots the a-priori worst-case degree bound across <InlineMath math="(A, m)" />; live RREF solver cards above can beat this when leading nullspace coefficients cancel.
              </p>
              <div style={{ width: '100%', height: '250px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={ridgeCurveData} margin={{ top: 12, right: 20, bottom: 26, left: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#32333f" />
                    <XAxis dataKey="m" tick={{ fontSize: 11, fill: '#9ca3af' }} label={{ value: 'Multiplicity m', position: 'insideBottom', offset: -12, fill: '#9ca3af', fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} domain={['auto', 'auto']} />
                    <Tooltip contentStyle={{ backgroundColor: '#1a1b22', borderColor: '#32333f', color: '#f3f4f6', fontSize: '12px' }} />
                    <Legend verticalAlign="top" height={24} wrapperStyle={{ fontSize: '11px' }} />
                    <ReferenceLine x={1} stroke="#38bdf8" strokeDasharray="4 4" label={{ value: 'm=1', fill: '#38bdf8', fontSize: 10, position: 'insideTopRight' }} />
                    <ReferenceLine x={data.fixture.prime} stroke="#ef4444" strokeDasharray="4 4" label={{ value: `p=${data.fixture.prime}`, fill: '#ef4444', fontSize: 10, position: 'top' }} />
                    <ReferenceLine y={data.wedge_sweep.trivial_n_q} stroke="#9ca3af" strokeDasharray="3 3" label={{ value: 'Trivial', fill: '#9ca3af', fontSize: 10 }} />
                    <Line type="monotone" dataKey="bestBound" name="Symbolic Envelope B(A*, m)" stroke="#f59e0b" strokeWidth={2.5} />
                    <Line type="monotone" dataKey="hasseUpper" name="Hasse–Weil q + 1 + 2g√q" stroke="#34d399" dot={false} strokeDasharray="5 5" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div style={{ fontSize: '11px', color: '#9ca3af', marginTop: '0.35rem', lineHeight: 1.45 }}>
                Symbolic envelope optimum: (A*, B*, m*) = ({data.wedge_sweep.optimal_degree_a}, {data.wedge_sweep.optimal_blocks_b}, {data.wedge_sweep.optimal_multiplicity_m}), giving worst-case N_q ≤ {data.wedge_sweep.optimal_bound_n_q !== null ? data.wedge_sweep.optimal_bound_n_q.toFixed(1) : '∞'} (√q ≈ {Math.sqrt(data.q).toFixed(2)}).
                {data.hasse_report.bound_n_q !== null &&
                  ` Active RREF cards at (${degreeA}, ${blocksB}, ${multiplicityM}) beat/refine this via nullspace degree drop to N_q ≤ ${data.hasse_report.bound_n_q.toFixed(1)} (Hasse)${data.wronskian_report.bound_n_q !== null ? ` and N_q ≤ ${data.wronskian_report.bound_n_q.toFixed(1)} (Wronskian)` : ''}.`}
              </div>
            </div>

            <div style={{ ...toyStyles.card, overflowX: 'auto' }}>
              <h4 style={toyStyles.sectionTitle}>Classical <InlineMath math="1/k!" /> Failure vs. Lucas Hyperderivatives</h4>
              <div style={{ marginBottom: '0.5rem', fontSize: '12px', color: '#cbd5e1' }}>
                <BlockMath math={`D^{(k)}(X^{${data.classical_vs_lucas[0]?.n_binom ?? data.fixture.prime}}) = \\binom{${data.classical_vs_lucas[0]?.n_binom ?? data.fixture.prime}}{k} \\bmod ${data.fixture.prime}`} />
              </div>
              <table style={toyStyles.table}>
                <thead>
                  <tr>
                    <th style={toyStyles.th}>Order k</th>
                    <th style={toyStyles.th}>Lucas mod {data.fixture.prime}</th>
                    <th style={toyStyles.th}>Classical (1/k!) mod {data.fixture.prime}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.classical_vs_lucas.map((row) => {
                    const isBreak = row.k === data.fixture.prime;
                    return (
                      <tr key={row.k} style={isBreak ? { background: 'rgba(239, 68, 68, 0.14)' } : undefined}>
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
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.65rem' }}>
              <h4 style={{ ...toyStyles.sectionTitle, margin: 0 }}>Parameter Sweep: Multiplicity (<InlineMath math="m" />) vs. Degree (<InlineMath math="A" />)</h4>
              <span style={{ fontSize: '11px', color: '#9ca3af', fontFamily: 'monospace' }}>
                {hoveredCell
                  ? `(A=${hoveredCell.degree_a}, B=${hoveredCell.blocks_b}, m=${hoveredCell.multiplicity_m}): ${hoveredCell.is_feasible && hoveredCell.bound_n_q !== null ? `Symbolic envelope N_q ≤ ${hoveredCell.bound_n_q.toFixed(1)}` : 'Infeasible (2A ≤ m)'}`
                  : `Click any cell to run that (A, m); p = ${data.fixture.prime} highlighted`}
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
                        return <div key={`${m}:${a}`} style={{ height: '16px', background: '#1a1b22', borderRadius: '2px' }} />;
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
                            onChangeDegreeA(Math.min(a, maxDegreeA));
                            onChangeMultiplicityM(Math.min(m, maxMultiplicityM));
                            if (pt.blocks_b > 0) onChangeBlocksB(Math.min(pt.blocks_b, 12));
                          }}
                          style={{
                            height: '16px',
                            background: bg,
                            opacity: pt.beats_trivial && pt.bound_n_q !== null ? Math.max(0.45, Math.min(1, data.wedge_sweep.trivial_n_q / (pt.bound_n_q * 1.15))) : 0.45,
                            borderRadius: '2px',
                            cursor: 'pointer',
                            outline: isCurrent ? '2px solid #f59e0b' : isOptimal ? '2px solid #f3f4f6' : 'none',
                          }}
                          title={`A=${a}, B=${pt.blocks_b}, m=${m}: Symbolic envelope N_q ≤ ${pt.bound_n_q !== null ? pt.bound_n_q.toFixed(1) : '∞'}`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
            <div style={{ display: 'flex', gap: '1rem', marginTop: '0.55rem', fontSize: '11px', color: '#9ca3af', flexWrap: 'wrap' }}>
              <span>■ Emerald: Beats trivial (m &lt; p)</span>
              <span style={{ color: '#38bdf8' }}>■ Blue: Beats trivial (m ≥ p)</span>
              <span style={{ outline: '1px solid #f3f4f6', padding: '0 4px' }}>White: Envelope optimum m*</span>
              <span style={{ outline: '1px solid #f59e0b', padding: '0 4px', color: '#f59e0b' }}>Amber: Selected (A, m)</span>
            </div>
          </div>

          {data.certificate && (
            <details style={toyStyles.detailsBox}>
              <summary style={toyStyles.detailsSummary}>
                Inspect / Copy Lean-Compatible Witness Certificate JSON
              </summary>
              <div style={{ marginTop: '0.75rem' }}>
                <div style={{ marginBottom: '0.5rem', display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(JSON.stringify(data.certificate, null, 2));
                      setCopiedCert(true);
                      setTimeout(() => setCopiedCert(false), 1500);
                    }}
                    style={{ ...toyStyles.input, cursor: 'pointer', fontSize: '11px', padding: '0.25rem 0.6rem' }}
                  >
                    {copiedCert ? 'Copied' : 'Copy JSON'}
                  </button>
                </div>
                <pre style={{ margin: 0, padding: '0.75rem', background: '#16171d', borderRadius: '4px', fontSize: '11px', color: '#a7f3d0', overflowX: 'auto', maxHeight: '220px' }}>
                  {JSON.stringify(data.certificate, null, 2)}
                </pre>
              </div>
            </details>
          )}
        </>
      )}
    </div>
  );
}
