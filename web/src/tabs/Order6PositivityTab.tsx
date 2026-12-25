import { useEffect, useMemo, useState } from 'react';
import { BlockMath, InlineMath } from 'react-katex';
import {
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { JumpEvaluation, Order6PositivityPayload, Order6Preset } from './order6Types';
import { fetchOrder6Presets, runOrder6Positivity } from './wasmClient';

interface PlotPoint {
  log10_m: number;
  abs_scaled_tan: number;
  m: number;
  source: string;
  crit_lo: number;
  crit_hi: number;
  tier: string;
}

function formatSci(x: number): string {
  if (!Number.isFinite(x)) return '∞';
  if (x === 0) return '0';
  const ax = Math.abs(x);
  if (ax >= 1e-3 && ax < 1e4) return x.toFixed(4);
  return x.toExponential(3);
}

function toPlotPoint(j: JumpEvaluation): PlotPoint | null {
  if (!Number.isFinite(j.scaled_tan_lo) || !Number.isFinite(j.scaled_tan_hi)) {
    return null;
  }
  const mid = 0.5 * (Math.abs(j.scaled_tan_lo) + Math.abs(j.scaled_tan_hi));
  if (!Number.isFinite(mid)) return null;
  return {
    log10_m: j.log10_m,
    abs_scaled_tan: Math.min(mid, 12.0),
    m: j.m,
    source: j.source,
    crit_lo: j.crit_lo,
    crit_hi: j.crit_hi,
    tier: j.tier,
  };
}

export function Order6PositivityTab() {
  const [presets, setPresets] = useState<Order6Preset[]>([]);
  const [activePresetId, setActivePresetId] = useState<string>('pyth_2_1_subwall');
  const [a, setA] = useState<number>(2);
  const [b, setB] = useState<number>(1);
  const [uZ, setUZ] = useState<number>(1);
  const [vZ, setVZ] = useState<number>(0);
  const [ratioBOverA, setRatioBOverA] = useState<number>(6.0);
  const [cOverA, setCOverA] = useState<number>(0.0);
  const [bSign, setBSign] = useState<number>(-1);
  const [maxHorizon, setMaxHorizon] = useState<number>(1e15);
  const [exactLimit, setExactLimit] = useState<number>(250);

  const [payload, setPayload] = useState<Order6PositivityPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCert, setCopiedCert] = useState<boolean>(false);

  const executeScan = async (params: {
    a: number;
    b: number;
    uZ: number;
    vZ: number;
    ratioBOverA: number;
    cOverA: number;
    bSign: number;
    maxHorizon: number;
    exactLimit: number;
  }) => {
    setLoading(true);
    setErrorMsg(null);
    setCopiedCert(false);
    try {
      const res = await runOrder6Positivity(params);
      setPayload(res);
    } catch (e: any) {
      console.error(e);
      setErrorMsg(e?.toString?.() ?? String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await fetchOrder6Presets();
        if (cancelled) return;
        setPresets(list);
        const first = list[0];
        if (first) {
          setActivePresetId(first.id);
          setA(first.a);
          setB(first.b);
          setUZ(first.u_z);
          setVZ(first.v_z);
          setRatioBOverA(first.ratio_b_over_a);
          setCOverA(first.c_over_a);
          setBSign(first.b_sign);
          setMaxHorizon(first.max_horizon);
          setExactLimit(first.exact_limit);
          await executeScan({
            a: first.a,
            b: first.b,
            uZ: first.u_z,
            vZ: first.v_z,
            ratioBOverA: first.ratio_b_over_a,
            cOverA: first.c_over_a,
            bSign: first.b_sign,
            maxHorizon: first.max_horizon,
            exactLimit: first.exact_limit,
          });
        }
      } catch (e: any) {
        if (!cancelled) setErrorMsg(e?.toString?.() ?? String(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const applyPreset = (p: Order6Preset) => {
    setActivePresetId(p.id);
    setA(p.a);
    setB(p.b);
    setUZ(p.u_z);
    setVZ(p.v_z);
    setRatioBOverA(p.ratio_b_over_a);
    setCOverA(p.c_over_a);
    setBSign(p.b_sign);
    setMaxHorizon(p.max_horizon);
    setExactLimit(p.exact_limit);
    void executeScan({
      a: p.a,
      b: p.b,
      uZ: p.u_z,
      vZ: p.v_z,
      ratioBOverA: p.ratio_b_over_a,
      cOverA: p.c_over_a,
      bSign: p.b_sign,
      maxHorizon: p.max_horizon,
      exactLimit: p.exact_limit,
    });
  };

  const { negPoints, posPoints, unresPoints } = useMemo(() => {
    if (!payload) return { negPoints: [], posPoints: [], unresPoints: [] };
    const neg: PlotPoint[] = [];
    const pos: PlotPoint[] = [];
    const unres: PlotPoint[] = [];
    for (const j of payload.jumps) {
      const pt = toPlotPoint(j);
      if (!pt) continue;
      if (j.tier === 'certified_negative') neg.push(pt);
      else if (j.tier === 'certified_positive') pos.push(pt);
      else unres.push(pt);
    }
    return { negPoints: neg, posPoints: pos, unresPoints: unres };
  }, [payload]);

  const activePreset = presets.find((p) => p.id === activePresetId);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Conceptual banner */}
      <div
        style={{
          padding: '1rem 1.25rem',
          background: '#1e1e24',
          borderLeft: '4px solid #f59e0b',
          borderRadius: '0 8px 8px 0',
          color: '#d4d4d8',
          fontSize: '13px',
          lineHeight: '1.6',
        }}
      >
        <div
          style={{
            fontSize: '11px',
            fontWeight: 700,
            textTransform: 'uppercase',
            color: '#fbbf24',
            letterSpacing: '0.05em',
            marginBottom: '0.35rem',
          }}
        >
          Order-6 Critical Wall · Half-Angle Diophantine Explorer (SkolemPositivity)
        </div>
        <p style={{ margin: '0 0 0.5rem 0' }}>
          Probes the exact zero-tail monic integer order-6 recurrence family{' '}
          <InlineMath math="P_{a,b}(X) = (X - \rho)^2(X^2 - 2(a^2 - b^2)X + \rho^2)^2" /> with{' '}
          <InlineMath math="\lambda_{a,b} = (a + bi)^2" />, <InlineMath math="\rho = a^2 + b^2" />,
          and unit ratio <InlineMath math="l = \lambda/\rho" />. By the half-angle identity verified
          in <code style={{ color: '#93c5fd' }}>SkolemPositivityToy/HalfAngle.lean</code>:
        </p>
        <BlockMath math="(Am + C)(1 - \cos\theta_m) + B\sin\theta_m = 2\cos^2(\pi\delta_m)\Big[(Am + C)\tan^2(\pi\delta_m) + B\tan(\pi\delta_m)\Big]" />
        <p style={{ margin: 0 }}>
          Angles <InlineMath math="\alpha = \arg(\lambda)/(2\pi)" /> and{' '}
          <InlineMath math="\delta_m = (m\alpha - \phi) \bmod 1" /> are reduced in{' '}
          <strong>256-bit fixed-point BigInt arithmetic</strong> before projecting into portable{' '}
          <code style={{ color: '#93c5fd' }}>wasm32 IntervalF64</code>, eliminating catastrophic
          cancellation up to <InlineMath math="m = 10^{15}" />.
        </p>
      </div>

      {/* Curated Presets */}
      <section
        style={{
          background: '#2a2b36',
          border: '1px solid #3f3f46',
          borderRadius: '8px',
          padding: '1rem 1.25rem',
        }}
      >
        <div
          style={{
            fontSize: '11px',
            fontWeight: 700,
            textTransform: 'uppercase',
            color: '#9ca3af',
            letterSpacing: '0.05em',
            marginBottom: '0.65rem',
          }}
        >
          Gaussian-Prime Pythagorean Presets
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {presets.map((p) => {
            const selected = p.id === activePresetId;
            return (
              <button
                key={p.id}
                onClick={() => applyPreset(p)}
                style={{
                  padding: '0.45rem 0.85rem',
                  borderRadius: '6px',
                  border: `1px solid ${selected ? '#38bdf8' : '#4b5563'}`,
                  background: selected ? '#0c4a6e' : '#1e1e24',
                  color: selected ? '#e0f2fe' : '#d4d4d8',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: 600,
                }}
              >
                {p.label}
              </button>
            );
          })}
        </div>
        {activePreset && (
          <p style={{ margin: '0.6rem 0 0 0', fontSize: '12px', color: '#9ca3af' }}>
            {activePreset.description}
          </p>
        )}
      </section>

      {/* Interactive Controls */}
      <section
        style={{
          background: '#2a2b36',
          border: '1px solid #3f3f46',
          borderRadius: '8px',
          padding: '1.25rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            <label htmlFor="o6-a" style={{ fontSize: '11px', color: '#9ca3af', fontWeight: 600 }}>
              Gaussian a
            </label>
            <input
              id="o6-a"
              type="number"
              min={1}
              max={1000}
              value={a}
              onChange={(e) => {
                setActivePresetId('');
                setA(Number(e.target.value));
              }}
              style={{
                width: '72px',
                padding: '0.45rem',
                background: '#1e1e24',
                border: '1px solid #4b5563',
                color: '#f3f4f6',
                borderRadius: '4px',
                fontFamily: 'monospace',
              }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            <label htmlFor="o6-b" style={{ fontSize: '11px', color: '#9ca3af', fontWeight: 600 }}>
              Gaussian b
            </label>
            <input
              id="o6-b"
              type="number"
              min={1}
              max={1000}
              value={b}
              onChange={(e) => {
                setActivePresetId('');
                setB(Number(e.target.value));
              }}
              style={{
                width: '72px',
                padding: '0.45rem',
                background: '#1e1e24',
                border: '1px solid #4b5563',
                color: '#f3f4f6',
                borderRadius: '4px',
                fontFamily: 'monospace',
              }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            <label htmlFor="o6-uz" style={{ fontSize: '11px', color: '#9ca3af', fontWeight: 600 }}>
              Phase u_z
            </label>
            <input
              id="o6-uz"
              type="number"
              min={1}
              max={1000}
              value={uZ}
              onChange={(e) => {
                setActivePresetId('');
                setUZ(Number(e.target.value));
              }}
              style={{
                width: '72px',
                padding: '0.45rem',
                background: '#1e1e24',
                border: '1px solid #4b5563',
                color: '#f3f4f6',
                borderRadius: '4px',
                fontFamily: 'monospace',
              }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            <label htmlFor="o6-vz" style={{ fontSize: '11px', color: '#9ca3af', fontWeight: 600 }}>
              Phase v_z (0 = homog.)
            </label>
            <input
              id="o6-vz"
              type="number"
              min={0}
              max={1000}
              value={vZ}
              onChange={(e) => {
                setActivePresetId('');
                setVZ(Number(e.target.value));
              }}
              style={{
                width: '84px',
                padding: '0.45rem',
                background: '#1e1e24',
                border: '1px solid #4b5563',
                color: '#f3f4f6',
                borderRadius: '4px',
                fontFamily: 'monospace',
              }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', minWidth: '220px' }}>
            <label
              htmlFor="o6-ratio"
              style={{ fontSize: '11px', color: '#9ca3af', fontWeight: 600 }}
            >
              |B|/A = {ratioBOverA.toFixed(2)} (2π ≈ 6.28, c = 7)
            </label>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <input
                id="o6-ratio"
                type="range"
                min={0}
                max={8}
                step={0.05}
                value={ratioBOverA}
                onChange={(e) => {
                  setActivePresetId('');
                  setRatioBOverA(Number(e.target.value));
                }}
                style={{ flex: 1 }}
              />
              <input
                aria-label="|B|/A exact value"
                type="number"
                min={0}
                max={8}
                step={0.01}
                value={ratioBOverA}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val)) {
                    setActivePresetId('');
                    setRatioBOverA(Math.max(0, Math.min(8, val)));
                  }
                }}
                style={{
                  width: '72px',
                  padding: '0.35rem 0.45rem',
                  background: '#1e1e24',
                  border: '1px solid #4b5563',
                  color: '#f3f4f6',
                  borderRadius: '4px',
                  fontFamily: 'monospace',
                }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            <label htmlFor="o6-ca" style={{ fontSize: '11px', color: '#9ca3af', fontWeight: 600 }}>
              C/A Shift
            </label>
            <input
              id="o6-ca"
              type="number"
              step={0.5}
              value={cOverA}
              onChange={(e) => {
                setActivePresetId('');
                setCOverA(Number(e.target.value));
              }}
              style={{
                width: '78px',
                padding: '0.45rem',
                background: '#1e1e24',
                border: '1px solid #4b5563',
                color: '#f3f4f6',
                borderRadius: '4px',
                fontFamily: 'monospace',
              }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            <label htmlFor="o6-bsign" style={{ fontSize: '11px', color: '#9ca3af', fontWeight: 600 }}>
              Sign(B)
            </label>
            <select
              id="o6-bsign"
              value={bSign}
              onChange={(e) => {
                setActivePresetId('');
                setBSign(Number(e.target.value));
              }}
              style={{
                padding: '0.45rem',
                background: '#1e1e24',
                border: '1px solid #4b5563',
                color: '#f3f4f6',
                borderRadius: '4px',
              }}
            >
              <option value={-1}>B &lt; 0</option>
              <option value={1}>B &gt; 0</option>
            </select>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            <label
              htmlFor="o6-horizon"
              style={{ fontSize: '11px', color: '#9ca3af', fontWeight: 600 }}
            >
              Jump Horizon
            </label>
            <select
              id="o6-horizon"
              value={maxHorizon}
              onChange={(e) => setMaxHorizon(Number(e.target.value))}
              style={{
                padding: '0.45rem',
                background: '#1e1e24',
                border: '1px solid #4b5563',
                color: '#f3f4f6',
                borderRadius: '4px',
              }}
            >
              <option value={1e6}>10⁶</option>
              <option value={1e9}>10⁹</option>
              <option value={1e12}>10¹²</option>
              <option value={1e15}>10¹⁵</option>
            </select>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            <label
              htmlFor="o6-exact"
              style={{ fontSize: '11px', color: '#9ca3af', fontWeight: 600 }}
            >
              Exact BigInt Limit
            </label>
            <input
              id="o6-exact"
              type="number"
              min={12}
              max={2000}
              value={exactLimit}
              onChange={(e) => setExactLimit(Number(e.target.value))}
              style={{
                width: '84px',
                padding: '0.45rem',
                background: '#1e1e24',
                border: '1px solid #4b5563',
                color: '#f3f4f6',
                borderRadius: '4px',
                fontFamily: 'monospace',
              }}
            />
          </div>

          <button
            onClick={() =>
              void executeScan({
                a,
                b,
                uZ,
                vZ,
                ratioBOverA,
                cOverA,
                bSign,
                maxHorizon,
                exactLimit,
              })
            }
            disabled={loading}
            style={{
              padding: '0.5rem 1.25rem',
              background: '#38bdf8',
              color: '#0f172a',
              border: 'none',
              borderRadius: '4px',
              fontWeight: 700,
              cursor: loading ? 'not-allowed' : 'pointer',
              fontSize: '13px',
            }}
          >
            {loading ? 'Scanning...' : 'Run Critical Wall Scan'}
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
            {errorMsg}
          </div>
        )}
      </section>

      {payload && (
        <>
          {/* KPI Summary Strip */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: '0.85rem',
            }}
          >
            <div
              style={{
                background: '#2a2b36',
                border: '1px solid #7f1d1d',
                borderRadius: '8px',
                padding: '0.9rem 1rem',
              }}
            >
              <div style={{ fontSize: '11px', color: '#fca5a5', textTransform: 'uppercase' }}>
                Certified Negative Jumps
              </div>
              <div style={{ fontSize: '22px', fontWeight: 700, color: '#ef4444', marginTop: '0.25rem' }}>
                {payload.certified_negative_count}
              </div>
              <div style={{ fontSize: '11px', color: '#9ca3af', marginTop: '0.2rem' }}>
                First m:{' '}
                {payload.first_certified_negative_m !== null
                  ? payload.first_certified_negative_m.toLocaleString()
                  : 'None found ≤ horizon'}
              </div>
            </div>

            <div
              style={{
                background: '#2a2b36',
                border: '1px solid #065f46',
                borderRadius: '8px',
                padding: '0.9rem 1rem',
              }}
            >
              <div style={{ fontSize: '11px', color: '#6ee7b7', textTransform: 'uppercase' }}>
                Certified Positive Jumps
              </div>
              <div style={{ fontSize: '22px', fontWeight: 700, color: '#10b981', marginTop: '0.25rem' }}>
                {payload.certified_positive_count}
              </div>
              <div style={{ fontSize: '11px', color: '#9ca3af', marginTop: '0.2rem' }}>
                Convergents certified: {payload.convergents.length}
              </div>
            </div>

            <div
              style={{
                background: '#2a2b36',
                border: '1px solid #854d0e',
                borderRadius: '8px',
                padding: '0.9rem 1rem',
              }}
            >
              <div style={{ fontSize: '11px', color: '#fde047', textTransform: 'uppercase' }}>
                Unresolved Bracket Windows
              </div>
              <div style={{ fontSize: '22px', fontWeight: 700, color: '#f59e0b', marginTop: '0.25rem' }}>
                {payload.unresolved_bracket_count}
              </div>
              <div style={{ fontSize: '11px', color: '#9ca3af', marginTop: '0.2rem' }}>
                Interval straddles 0 (lo ≤ 0 ≤ hi)
              </div>
            </div>

            <div
              style={{
                background: '#2a2b36',
                border: '1px solid #3f3f46',
                borderRadius: '8px',
                padding: '0.9rem 1rem',
              }}
            >
              <div style={{ fontSize: '11px', color: '#93c5fd', textTransform: 'uppercase' }}>
                Exact BigInt Sweep (n ≤ {payload.exact_sweep.limit})
              </div>
              <div style={{ fontSize: '18px', fontWeight: 700, color: '#e2e8f0', marginTop: '0.25rem' }}>
                {payload.exact_sweep.negative_count} neg / {payload.exact_sweep.positive_count} pos
              </div>
              <div style={{ fontSize: '11px', color: '#34d399', marginTop: '0.2rem' }}>
                {payload.exact_sweep.companion_matches_exact
                  ? `✓ Companion Mat6^${payload.exact_sweep.companion_verified_n} == exact`
                  : '⚠ Companion mismatch'}
              </div>
            </div>
          </div>

          {/* 256-bit Angle Readout */}
          <div
            style={{
              background: '#1e1e24',
              border: '1px solid #3f3f46',
              borderRadius: '6px',
              padding: '0.75rem 1rem',
              fontFamily: 'monospace',
              fontSize: '12px',
              color: '#cbd5e1',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '1.25rem',
            }}
          >
            <span>
              <strong style={{ color: '#38bdf8' }}>ρ =</strong> {payload.rho} (λ ={' '}
              {payload.a * payload.a - payload.b * payload.b} + {2 * payload.a * payload.b}i)
            </span>
            <span>
              <strong style={{ color: '#38bdf8' }}>α (256-bit) =</strong> {payload.alpha_decimal}
            </span>
            <span>
              <strong style={{ color: '#fbbf24' }}>φ =</strong> {payload.phi_decimal}{' '}
              ({payload.is_inhomogeneous ? 'Ostrowski inhomogeneous' : 'homogeneous CF'})
            </span>
          </div>

          {/* Three-Tier Log-Scale Scatter Plot */}
          <section
            style={{
              background: '#2a2b36',
              border: '1px solid #3f3f46',
              borderRadius: '8px',
              padding: '1.25rem',
            }}
          >
            <h3
              style={{
                margin: '0 0 0.75rem 0',
                fontSize: '14px',
                textTransform: 'uppercase',
                color: '#e2e8f0',
                letterSpacing: '0.05em',
              }}
            >
              Three-Tier Critical Wall Map: |(m + C/A) · tan(π δₘ)| vs. log₁₀(m)
            </h3>
            <div style={{ height: '330px' }}>
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 16, right: 28, bottom: 16, left: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#3f3f46" />
                  <XAxis
                    type="number"
                    dataKey="log10_m"
                    name="log10(m)"
                    domain={[0, 15]}
                    tick={{ fontSize: 11, fill: '#9ca3af' }}
                    label={{
                      value: 'log₁₀(m) — Convergent / Ostrowski Jump Scale',
                      position: 'insideBottom',
                      offset: -8,
                      fill: '#9ca3af',
                      fontSize: 11,
                    }}
                  />
                  <YAxis
                    type="number"
                    dataKey="abs_scaled_tan"
                    name="|(m+C/A) tan(πδ)|"
                    domain={[0, 12]}
                    tick={{ fontSize: 11, fill: '#9ca3af' }}
                  />
                  <Tooltip
                    cursor={{ strokeDasharray: '3 3' }}
                    contentStyle={{
                      backgroundColor: '#1e1e24',
                      borderColor: '#3f3f46',
                      color: '#f3f4f6',
                      fontSize: '12px',
                    }}
                    formatter={(val: any, name: any) => [
                      typeof val === 'number' ? val.toFixed(4) : val,
                      name,
                    ]}
                    labelFormatter={(_, items) => {
                      const row = items?.[0]?.payload as PlotPoint | undefined;
                      if (!row) return '';
                      return `m = ${row.m.toLocaleString()} (${row.source}) · crit ∈ [${formatSci(row.crit_lo)}, ${formatSci(row.crit_hi)}]`;
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <ReferenceLine
                    y={payload.ratio_b_over_a}
                    stroke="#38bdf8"
                    strokeDasharray="5 5"
                    label={{
                      value: `|B|/A = ${payload.ratio_b_over_a.toFixed(2)}`,
                      fill: '#38bdf8',
                      fontSize: 11,
                      position: 'insideTopRight',
                    }}
                  />
                  <ReferenceLine
                    y={payload.two_pi_threshold}
                    stroke="#f59e0b"
                    strokeDasharray="3 3"
                    label={{
                      value: '2π ≈ 6.283',
                      fill: '#f59e0b',
                      fontSize: 11,
                      position: 'insideBottomRight',
                    }}
                  />
                  <ReferenceLine
                    y={payload.tame_c7_threshold}
                    stroke="#a855f7"
                    strokeDasharray="4 4"
                    label={{
                      value: 'c = 7 (IsTameClass)',
                      fill: '#c084fc',
                      fontSize: 11,
                      position: 'insideTopLeft',
                    }}
                  />
                  <Scatter name="Certified Negative" data={negPoints} fill="#ef4444" />
                  <Scatter name="Certified Positive" data={posPoints} fill="#10b981" />
                  <Scatter name="Unresolved Bracket" data={unresPoints} fill="#f59e0b" />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Lean 4 Exportable Certificate */}
          {payload.lean_certificate && (
            <section
              style={{
                background: '#1e1e24',
                border: '1px solid #059669',
                borderRadius: '8px',
                padding: '1rem 1.25rem',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '0.5rem',
                }}
              >
                <strong style={{ color: '#34d399', fontSize: '13px' }}>
                  Certified Lean 4 Witness (m = {payload.lean_certificate.m.toLocaleString()})
                </strong>
                <button
                  onClick={() => {
                    void navigator.clipboard?.writeText(payload.lean_certificate!.lean_snippet);
                    setCopiedCert(true);
                  }}
                  style={{
                    padding: '0.3rem 0.7rem',
                    background: '#065f46',
                    color: '#d1fae5',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '11px',
                    fontWeight: 600,
                  }}
                >
                  {copiedCert ? 'Copied' : 'Copy Lean Snippet'}
                </button>
              </div>
              <pre
                style={{
                  margin: 0,
                  padding: '0.75rem',
                  background: '#111827',
                  borderRadius: '6px',
                  color: '#a7f3d0',
                  fontSize: '12px',
                  overflowX: 'auto',
                }}
              >
                {payload.lean_certificate.lean_snippet}
              </pre>
            </section>
          )}

          {/* Convergents & Jump Table Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
              gap: '1.25rem',
            }}
          >
            <div
              style={{
                background: '#2a2b36',
                border: '1px solid #3f3f46',
                borderRadius: '8px',
                padding: '1rem',
                overflowX: 'auto',
              }}
            >
              <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '13px', color: '#e2e8f0' }}>
                Certified CF Convergents of α (256-bit)
              </h4>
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
                    <th style={{ padding: '0.4rem' }}>k</th>
                    <th style={{ padding: '0.4rem' }}>aₖ</th>
                    <th style={{ padding: '0.4rem' }}>qₖ</th>
                    <th style={{ padding: '0.4rem' }}>|qₖα − pₖ|</th>
                    <th style={{ padding: '0.4rem' }}>qₖ|δ|</th>
                  </tr>
                </thead>
                <tbody>
                  {payload.convergents.slice(0, 18).map((c) => (
                    <tr key={c.k} style={{ borderBottom: '1px solid #3f3f46' }}>
                      <td style={{ padding: '0.35rem 0.4rem' }}>{c.k}</td>
                      <td style={{ padding: '0.35rem 0.4rem', color: '#fbbf24' }}>
                        {c.partial_quotient}
                      </td>
                      <td style={{ padding: '0.35rem 0.4rem', color: '#38bdf8' }}>
                        {c.q.toLocaleString()}
                      </td>
                      <td style={{ padding: '0.35rem 0.4rem' }}>{formatSci(c.approx_error)}</td>
                      <td style={{ padding: '0.35rem 0.4rem' }}>{c.lagrange_product.toFixed(4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div
              style={{
                background: '#2a2b36',
                border: '1px solid #3f3f46',
                borderRadius: '8px',
                padding: '1rem',
                overflowX: 'auto',
              }}
            >
              <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '13px', color: '#e2e8f0' }}>
                Certified Jump Evaluations (Negatives &amp; Deep Scales)
              </h4>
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
                    <th style={{ padding: '0.4rem' }}>m</th>
                    <th style={{ padding: '0.4rem' }}>Source</th>
                    <th style={{ padding: '0.4rem' }}>Crit [lo, hi]</th>
                    <th style={{ padding: '0.4rem' }}>Tier</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ...payload.jumps.filter((j) => j.tier !== 'certified_positive').slice(0, 12),
                    ...payload.jumps.filter((j) => j.tier === 'certified_positive').slice(-8),
                  ].map((j) => (
                    <tr key={`${j.m}-${j.source}`} style={{ borderBottom: '1px solid #3f3f46' }}>
                      <td style={{ padding: '0.35rem 0.4rem', color: '#38bdf8' }}>
                        {j.m.toLocaleString()}
                      </td>
                      <td style={{ padding: '0.35rem 0.4rem', color: '#9ca3af' }}>{j.source}</td>
                      <td style={{ padding: '0.35rem 0.4rem' }}>
                        [{formatSci(j.crit_lo)}, {formatSci(j.crit_hi)}]
                      </td>
                      <td
                        style={{
                          padding: '0.35rem 0.4rem',
                          fontWeight: 700,
                          color:
                            j.tier === 'certified_negative'
                              ? '#ef4444'
                              : j.tier === 'certified_positive'
                              ? '#10b981'
                              : '#f59e0b',
                        }}
                      >
                        {j.tier === 'certified_negative'
                          ? 'NEG'
                          : j.tier === 'certified_positive'
                          ? 'POS'
                          : 'BRACKET'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Exact BigInt Recurrence Panel */}
          <section
            style={{
              background: '#2a2b36',
              border: '1px solid #3f3f46',
              borderRadius: '8px',
              padding: '1rem 1.25rem',
              overflowX: 'auto',
            }}
          >
            <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '13px', color: '#e2e8f0' }}>
              Exact Order-6 Monic Integer Recurrence (coeffs [c₀…c₅] = [{payload.exact_sweep.coeffs.join(', ')}])
            </h4>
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
                  <th style={{ padding: '0.35rem 0.5rem' }}>n</th>
                  <th style={{ padding: '0.35rem 0.5rem' }}>Sign</th>
                  <th style={{ padding: '0.35rem 0.5rem' }}>log₁₀ |uₙ|</th>
                  <th style={{ padding: '0.35rem 0.5rem' }}>Exact BigInt Value</th>
                </tr>
              </thead>
              <tbody>
                {payload.exact_sweep.sample_rows.slice(0, 24).map((row) => (
                  <tr key={row.n} style={{ borderBottom: '1px solid #3f3f46' }}>
                    <td style={{ padding: '0.3rem 0.5rem', color: '#38bdf8' }}>{row.n}</td>
                    <td
                      style={{
                        padding: '0.3rem 0.5rem',
                        fontWeight: 700,
                        color: row.sign < 0 ? '#ef4444' : row.sign > 0 ? '#10b981' : '#9ca3af',
                      }}
                    >
                      {row.sign < 0 ? '−' : row.sign > 0 ? '+' : '0'}
                    </td>
                    <td style={{ padding: '0.3rem 0.5rem' }}>{row.log10_abs.toFixed(2)}</td>
                    <td style={{ padding: '0.3rem 0.5rem', color: '#d4d4d8' }}>
                      {row.exact_preview}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  );
}
