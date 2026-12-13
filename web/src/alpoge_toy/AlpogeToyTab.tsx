import { useEffect, useState } from 'react';
import { FeasibilityWedgePlot } from './FeasibilityWedgePlot';
import { FiniteThetaPanel } from './FiniteThetaPanel';
import { LeanCertificateViewer } from './LeanCertificateViewer';
import { PathQuadricPanel } from './PathQuadricPanel';
import { TOY_PRESETS } from './presets';
import { toyStyles } from './styles';
import type { CurveFixture, ToyPreset, ToySubTab } from './types';
import { fetchToyFixtures } from './wasmClient';

const DEFAULT_THETA_CONFIG: NonNullable<ToyPreset['thetaConfig']> = TOY_PRESETS.find(
  (p) => p.thetaConfig
)!.thetaConfig!;

const DEFAULT_STEPANOV_PARAMS = {
  degreeA: 10,
  blocksB: 2,
  multiplicityM: 3,
} as const;

function sanitizeStepanovParams(
  fx: CurveFixture | undefined,
  desiredExt: number,
  a: number,
  b: number,
  m: number
): { extensionDegree: number; degreeA: number; blocksB: number; multiplicityM: number } {
  const maxExt = fx && Math.pow(fx.prime, 2) <= 49 ? 2 : 1;
  const nextExt = Math.max(1, Math.min(maxExt, desiredExt));
  if (!fx) {
    return {
      extensionDegree: nextExt,
      degreeA: Math.max(1, Math.min(40, a)),
      blocksB: Math.max(1, Math.min(12, b)),
      multiplicityM: Math.max(1, m),
    };
  }
  const nextQ = Math.pow(fx.prime, nextExt);
  const maxA = Math.min(40, Math.max(1, nextQ - 1));
  const maxM =
    fx.curve.kind === 'elliptic_weierstrass'
      ? Math.min(Math.floor((nextQ - 1) / 2) + 1, nextQ - 1)
      : Math.min(nextQ - 1, 16);
  return {
    extensionDegree: nextExt,
    degreeA: Math.max(1, Math.min(maxA, a)),
    blocksB: Math.max(1, Math.min(12, b)),
    multiplicityM: Math.max(1, Math.min(maxM, m)),
  };
}

function readInitialPreset(): ToyPreset {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const pid = params.get('preset');
    const found = TOY_PRESETS.find((p) => p.id === pid);
    if (found) return found;
  }
  return TOY_PRESETS.find((p) => p.id === 'preset_ec_p19') ?? TOY_PRESETS[0];
}

function readInitialSubTab(fallback: ToySubTab): ToySubTab {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const st = params.get('subtab');
    if (st === 'path_quadric' || st === 'stepanov' || st === 'finite_theta' || st === 'lean_manifest') {
      return st;
    }
  }
  return fallback;
}

export function AlpogeToyTab() {
  const initialPreset = readInitialPreset();
  const [subTab, setSubTab] = useState<ToySubTab>(() => readInitialSubTab(initialPreset.subTab));
  const [activePresetId, setActivePresetId] = useState<string>(initialPreset.id);
  const [fixtures, setFixtures] = useState<CurveFixture[]>([]);
  const [initError, setInitError] = useState<string | null>(null);

  const [fixtureId, setFixtureId] = useState<string>(initialPreset.fixtureId);
  const [extensionDegree, setExtensionDegree] = useState<number>(initialPreset.extensionDegree);
  const [kMax, setKMax] = useState<number>(initialPreset.kMax ?? 8);

  const [degreeA, setDegreeA] = useState<number>(initialPreset.degreeA ?? DEFAULT_STEPANOV_PARAMS.degreeA);
  const [blocksB, setBlocksB] = useState<number>(initialPreset.blocksB ?? DEFAULT_STEPANOV_PARAMS.blocksB);
  const [multiplicityM, setMultiplicityM] = useState<number>(
    initialPreset.multiplicityM ?? DEFAULT_STEPANOV_PARAMS.multiplicityM
  );

  const [thetaConfig, setThetaConfig] = useState<NonNullable<ToyPreset['thetaConfig']>>(
    initialPreset.thetaConfig ?? DEFAULT_THETA_CONFIG
  );

  useEffect(() => {
    fetchToyFixtures()
      .then((list) => {
        if (subTab === 'stepanov') {
          const fx = list.find((f) => f.id === fixtureId);
          const next = sanitizeStepanovParams(fx, extensionDegree, degreeA, blocksB, multiplicityM);
          setExtensionDegree(next.extensionDegree);
          setDegreeA(next.degreeA);
          setBlocksB(next.blocksB);
          setMultiplicityM(next.multiplicityM);
        }
        setFixtures(list);
      })
      .catch((err) => setInitError(err?.toString() ?? 'Failed to load finite-field fixtures'));
  }, []);

  const syncUrl = (nextSub: ToySubTab, presetId?: string) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.set('tab', 'alpoge_toy');
    url.searchParams.set('subtab', nextSub);
    if (presetId) url.searchParams.set('preset', presetId);
    window.history.replaceState({}, '', url.toString());
  };

  const applyPreset = (preset: ToyPreset) => {
    setActivePresetId(preset.id);
    setSubTab(preset.subTab);
    setFixtureId(preset.fixtureId);
    if (preset.kMax !== undefined) setKMax(preset.kMax);
    const fx = fixtures.find((f) => f.id === preset.fixtureId);
    const desiredA = preset.degreeA ?? DEFAULT_STEPANOV_PARAMS.degreeA;
    const desiredB = preset.blocksB ?? DEFAULT_STEPANOV_PARAMS.blocksB;
    const desiredM = preset.multiplicityM ?? DEFAULT_STEPANOV_PARAMS.multiplicityM;
    if (preset.subTab === 'stepanov') {
      const next = sanitizeStepanovParams(fx, preset.extensionDegree, desiredA, desiredB, desiredM);
      setExtensionDegree(next.extensionDegree);
      setDegreeA(next.degreeA);
      setBlocksB(next.blocksB);
      setMultiplicityM(next.multiplicityM);
    } else {
      setExtensionDegree(preset.extensionDegree);
      setDegreeA(desiredA);
      setBlocksB(desiredB);
      setMultiplicityM(desiredM);
    }
    if (preset.thetaConfig) setThetaConfig(preset.thetaConfig);
    syncUrl(preset.subTab, preset.id);
  };

  const activePreset = TOY_PRESETS.find((p) => p.id === activePresetId);

  const subTabs: { id: ToySubTab; label: string }[] = [
    { id: 'path_quadric', label: '1. Weil Bounds (qN = M^k + R)' },
    { id: 'stepanov', label: '2. Stepanov (m ≥ p) & Siegel' },
    { id: 'finite_theta', label: '3. Dual Pairs & Integer Gaps' },
    { id: 'lean_manifest', label: '4. Lean 4 Proofs' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Stable single-bar header: never shifts or hides options when switching tabs */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', paddingBottom: '0.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#f8fafc', letterSpacing: '-0.01em' }}>
                Alpöge Finite-Field Prototype
              </h2>
              <span style={{ ...toyStyles.codeChip, color: '#38bdf8', background: 'rgba(56,189,248,0.12)' }}>
                Rust/WASM + Lean 4
              </span>
            </div>
            <p style={{ margin: '0.25rem 0 0 0', fontSize: '13px', color: '#9ca3af' }}>
              Interactive finite-field seed from <code style={toyStyles.codeChip}>remark.pdf</code> (fn. 3), comparing curve bounds and high-order vanishing against integer obstructions.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', maxWidth: '100%' }}>
            <label htmlFor="alpoge-preset-select" style={toyStyles.label}>Experiment:</label>
            <select
              id="alpoge-preset-select"
              value={activePresetId}
              onChange={(e) => {
                const chosen = TOY_PRESETS.find((p) => p.id === e.target.value);
                if (chosen) applyPreset(chosen);
              }}
              style={{ ...toyStyles.input, minWidth: 'min(250px, 100%)', maxWidth: '100%' }}
            >
              {TOY_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.hookTitle} [{p.shortTag}]
                </option>
              ))}
            </select>
          </div>
        </div>

        <details style={toyStyles.detailsBox}>
          <summary style={toyStyles.detailsSummary}>
            About this prototype — why simulate finite fields beside a 76,000-line Lean proof?
          </summary>
          <div style={{ marginTop: '0.6rem', fontSize: '12.5px', color: '#cbd5e1', lineHeight: 1.55 }}>
            <p style={{ margin: '0 0 0.5rem 0' }}>
              The full Lean formalization of GRH spans roughly 76,000 lines in its compressed edition (down from 17 million lines in the original archive) and carries no companion paper. This workspace isolates the finite-field seed described in footnote 3 of Alpöge&apos;s <code style={toyStyles.codeChip}>remark.pdf</code> so you can test the concrete algebra directly in the browser.
            </p>
            {activePreset && (
              <div style={{ padding: '0.5rem 0.75rem', borderRadius: '4px', background: '#16171d', borderLeft: '3px solid #38bdf8' }}>
                <strong style={{ color: '#e2e8f0' }}>Current experiment: </strong>
                {activePreset.description}{' '}
                <span style={{ color: '#7dd3fc' }}>({activePreset.whatToWatch})</span>
              </div>
            )}
          </div>
        </details>
      </div>

      {/* Fixed single-line horizontal view tabs */}
      <nav
        aria-label="Prototype sections"
        style={{
          display: 'flex',
          gap: '0.25rem',
          borderBottom: '1px solid #32333f',
          overflowX: 'auto',
          flexWrap: 'nowrap',
        }}
      >
        {subTabs.map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={active ? (el) => el?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) : undefined}
              onClick={() => {
                setSubTab(tab.id);
                if (tab.id === 'stepanov') {
                  const fx = fixtures.find((f) => f.id === fixtureId);
                  const next = sanitizeStepanovParams(fx, extensionDegree, degreeA, blocksB, multiplicityM);
                  setExtensionDegree(next.extensionDegree);
                  setDegreeA(next.degreeA);
                  setBlocksB(next.blocksB);
                  setMultiplicityM(next.multiplicityM);
                }
                syncUrl(tab.id, tab.id === 'lean_manifest' ? undefined : activePresetId);
              }}
              style={{
                padding: '0.55rem 0.9rem',
                background: active ? 'rgba(56, 189, 248, 0.08)' : 'transparent',
                color: active ? '#38bdf8' : '#9ca3af',
                border: 'none',
                borderBottom: active ? '2px solid #38bdf8' : '2px solid transparent',
                fontWeight: active ? 600 : 500,
                cursor: 'pointer',
                fontSize: '13px',
                whiteSpace: 'nowrap',
                borderRadius: '4px 4px 0 0',
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {initError && (
        <div style={{ padding: '0.85rem 1rem', background: '#450a0a', color: '#fca5a5', border: '1px solid #7f1d1d', borderRadius: '6px', fontSize: '13px' }}>
          {initError}
        </div>
      )}

      {subTab === 'path_quadric' && fixtures.length > 0 && (
        <PathQuadricPanel
          fixtures={fixtures}
          fixtureId={fixtureId}
          extensionDegree={extensionDegree}
          kMax={kMax}
          onChangeFixtureId={(id) => {
            setFixtureId(id);
            const fx = fixtures.find((f) => f.id === id);
            setExtensionDegree(fx ? fx.extension_degree : 1);
          }}
          onChangeExtensionDegree={setExtensionDegree}
          onChangeKMax={setKMax}
        />
      )}

      {subTab === 'stepanov' && fixtures.length > 0 && (
        <FeasibilityWedgePlot
          fixtures={fixtures}
          fixtureId={fixtureId}
          extensionDegree={extensionDegree}
          degreeA={degreeA}
          blocksB={blocksB}
          multiplicityM={multiplicityM}
          onChangeFixtureId={(id) => {
            setFixtureId(id);
            const fx = fixtures.find((f) => f.id === id);
            const desiredExt = fx && Math.pow(fx.prime, fx.extension_degree) <= 49 ? fx.extension_degree : 1;
            const next = sanitizeStepanovParams(fx, desiredExt, degreeA, blocksB, multiplicityM);
            setExtensionDegree(next.extensionDegree);
            setDegreeA(next.degreeA);
            setBlocksB(next.blocksB);
            setMultiplicityM(next.multiplicityM);
          }}
          onChangeExtensionDegree={(n) => {
            const fx = fixtures.find((f) => f.id === fixtureId);
            const next = sanitizeStepanovParams(fx, n, degreeA, blocksB, multiplicityM);
            setExtensionDegree(next.extensionDegree);
            setDegreeA(next.degreeA);
            setBlocksB(next.blocksB);
            setMultiplicityM(next.multiplicityM);
          }}
          onChangeDegreeA={setDegreeA}
          onChangeBlocksB={setBlocksB}
          onChangeMultiplicityM={setMultiplicityM}
        />
      )}

      {subTab === 'finite_theta' && (
        <FiniteThetaPanel config={thetaConfig} onChangeConfig={setThetaConfig} />
      )}

      {subTab === 'lean_manifest' && <LeanCertificateViewer />}
    </div>
  );
}
