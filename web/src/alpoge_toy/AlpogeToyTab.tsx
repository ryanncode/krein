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

const SPOTLIGHT_IDS = new Set([
  'preset_ec_p19',
  'preset_ec_p29_quadric',
  'preset_f25_crossing',
  'preset_theta_cm_siegel',
]);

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
  const [showAllPresets, setShowAllPresets] = useState<boolean>(false);

  const [fixtureId, setFixtureId] = useState<string>(initialPreset.fixtureId);
  const [extensionDegree, setExtensionDegree] = useState<number>(initialPreset.extensionDegree);
  const [kMax, setKMax] = useState<number>(initialPreset.kMax ?? 8);

  const [degreeA, setDegreeA] = useState<number>(initialPreset.degreeA ?? 25);
  const [blocksB, setBlocksB] = useState<number>(initialPreset.blocksB ?? 4);
  const [multiplicityM, setMultiplicityM] = useState<number>(initialPreset.multiplicityM ?? 6);

  const [thetaConfig, setThetaConfig] = useState<NonNullable<ToyPreset['thetaConfig']>>(
    initialPreset.thetaConfig ?? DEFAULT_THETA_CONFIG
  );

  useEffect(() => {
    fetchToyFixtures()
      .then((list) => setFixtures(list))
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
    setExtensionDegree(preset.extensionDegree);
    if (preset.kMax !== undefined) setKMax(preset.kMax);
    if (preset.degreeA !== undefined) setDegreeA(preset.degreeA);
    if (preset.blocksB !== undefined) setBlocksB(preset.blocksB);
    if (preset.multiplicityM !== undefined) setMultiplicityM(preset.multiplicityM);
    if (preset.thetaConfig) setThetaConfig(preset.thetaConfig);
    syncUrl(preset.subTab, preset.id);
  };

  const activePreset = TOY_PRESETS.find((p) => p.id === activePresetId);

  const subTabs: { id: ToySubTab; label: string; subtitle: string }[] = [
    {
      id: 'path_quadric',
      label: '1. Path Quadric (qN = M^k + R)',
      subtitle: 'See why one prime fools you & pruning cross-edges speeds up Fourier bounds',
    },
    {
      id: 'stepanov',
      label: '2. Stepanov (m ≥ p) & Siegel Contrast',
      subtitle: 'Break classical 1/k! calculus at m = p and compare OpenAI m = 1',
    },
    {
      id: 'finite_theta',
      label: '3. Finite Weil Seesaw & Z-Breaks',
      subtitle: 'Test O(2, F_p) dual pairs vs. why integers need CM derivations & windows',
    },
    {
      id: 'lean_manifest',
      label: '4. Lean 4 Verification Manifest',
      subtitle: 'Inspect kernel-checked theorems vs. external algebraic geometry',
    },
  ];

  const displayedPresets = showAllPresets
    ? TOY_PRESETS
    : TOY_PRESETS.filter((p) => SPOTLIGHT_IDS.has(p.id) || p.subTab === subTab);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      <section style={{ ...toyStyles.card, borderColor: '#38bdf8' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.45rem' }}>
          <h2 style={{ ...toyStyles.sectionTitle, margin: 0, color: '#e0f2fe' }}>
            Opening the Black Box: Interactive Prototype Behind Alpöge &amp; Claude&apos;s GRH Proof
          </h2>
          <span style={{ fontSize: '11px', fontFamily: 'monospace', color: '#38bdf8', background: 'rgba(56,189,248,0.12)', padding: '0.2rem 0.5rem', borderRadius: '4px' }}>
            Rust → WASM + Lean 4
          </span>
        </div>
        <p style={{ margin: '0 0 0.85rem 0', fontSize: '13px', color: '#cbd5e1', lineHeight: 1.55 }}>
          The full Lean formalization of GRH spans 76,000+ to 17,000,000 lines that no mathematician has read end-to-end. This playground runs the concrete finite-field seed from footnote 3 alongside Stepanov hyperderivative and finite Weil checks—follow tabs <strong>1 → 4</strong> below or launch a highlighted experiment directly.
        </p>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.5rem' }}>
          <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#9ca3af' }}>
            Start Here — Highlighted Experiments (Click to Jump &amp; Run)
          </span>
          <button
            onClick={() => setShowAllPresets((prev) => !prev)}
            style={{ background: 'none', border: 'none', color: '#38bdf8', cursor: 'pointer', fontSize: '12px', padding: 0 }}
          >
            {showAllPresets ? 'Show Fewer Presets' : `Show All ${TOY_PRESETS.length} Benchmarks`}
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.6rem' }}>
          {displayedPresets.map((preset) => {
            const active = preset.id === activePresetId;
            return (
              <button
                key={preset.id}
                onClick={() => applyPreset(preset)}
                style={{
                  textAlign: 'left',
                  padding: '0.6rem 0.75rem',
                  borderRadius: '6px',
                  border: active ? '1px solid #38bdf8' : '1px solid #3f3f46',
                  background: active ? 'rgba(56, 189, 248, 0.14)' : '#1e1e24',
                  color: active ? '#e0f2fe' : '#d4d4d8',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.25rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem' }}>
                  <span style={{ fontWeight: 700, fontSize: '12px', color: active ? '#7dd3fc' : '#f3f4f6' }}>
                    {preset.hookTitle}
                  </span>
                  <span style={{ fontSize: '10px', fontFamily: 'monospace', color: active ? '#38bdf8' : '#9ca3af', whiteSpace: 'nowrap' }}>
                    [{preset.shortTag}]
                  </span>
                </div>
                <span style={{ fontSize: '11px', color: '#9ca3af', lineHeight: 1.4 }}>
                  {preset.label}
                </span>
              </button>
            );
          })}
        </div>

        {activePreset && (
          <div style={{ marginTop: '0.75rem', padding: '0.6rem 0.8rem', background: '#1e1e24', borderLeft: '3px solid #38bdf8', borderRadius: '4px', fontSize: '12px', color: '#d4d4d8', lineHeight: 1.5 }}>
            <div><strong style={{ color: '#e2e8f0' }}>Experiment:</strong> {activePreset.description}</div>
            <div style={{ marginTop: '0.2rem', color: '#7dd3fc' }}><strong>What to watch for:</strong> {activePreset.whatToWatch}</div>
          </div>
        )}
      </section>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.55rem' }}>
        {subTabs.map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => {
                setSubTab(tab.id);
                syncUrl(tab.id, activePresetId);
              }}
              style={{
                textAlign: 'left',
                padding: '0.6rem 0.85rem',
                borderRadius: '6px',
                border: active ? '1px solid #38bdf8' : '1px solid #3f3f46',
                background: active ? 'rgba(56, 189, 248, 0.18)' : '#27272a',
                color: active ? '#f8fafc' : '#d4d4d8',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.2rem',
              }}
            >
              <span style={{ fontWeight: 700, fontSize: '12px', color: active ? '#38bdf8' : '#f3f4f6' }}>{tab.label}</span>
              <span style={{ fontSize: '11px', color: active ? '#cbd5e1' : '#9ca3af', lineHeight: 1.35 }}>{tab.subtitle}</span>
            </button>
          );
        })}
      </div>

      {initError && (
        <div style={{ padding: '0.9rem 1rem', background: '#450a0a', color: '#fca5a5', border: '1px solid #7f1d1d', borderRadius: '6px', fontSize: '13px' }}>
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
            if (id === 'ec_p5_ext2') setExtensionDegree(2);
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
            if (id === 'ec_p5_ext2') setExtensionDegree(2);
          }}
          onChangeExtensionDegree={setExtensionDegree}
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
