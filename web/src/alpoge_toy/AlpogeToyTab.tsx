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

export function AlpogeToyTab() {
  const [subTab, setSubTab] = useState<ToySubTab>('path_quadric');
  const [activePresetId, setActivePresetId] = useState<string>(TOY_PRESETS[0].id);
  const [fixtures, setFixtures] = useState<CurveFixture[]>([]);
  const [initError, setInitError] = useState<string | null>(null);

  const [fixtureId, setFixtureId] = useState<string>('ec_p13');
  const [extensionDegree, setExtensionDegree] = useState<number>(1);
  const [kMax, setKMax] = useState<number>(8);

  const [degreeA, setDegreeA] = useState<number>(25);
  const [blocksB, setBlocksB] = useState<number>(4);
  const [multiplicityM, setMultiplicityM] = useState<number>(6);

  const [thetaConfig, setThetaConfig] = useState<NonNullable<ToyPreset['thetaConfig']>>(
    DEFAULT_THETA_CONFIG
  );

  useEffect(() => {
    fetchToyFixtures()
      .then((list) => setFixtures(list))
      .catch((err) => setInitError(err?.toString() ?? 'Failed to load finite-field fixtures'));
  }, []);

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
  };

  const activePreset = TOY_PRESETS.find((p) => p.id === activePresetId);

  const subTabs: { id: ToySubTab; label: string }[] = [
    { id: 'path_quadric', label: '1. Path Quadric (qN = M^k + R)' },
    { id: 'stepanov', label: '2. Stepanov (m ≥ p) & Siegel Contrast' },
    { id: 'finite_theta', label: '3. Finite Weil Seesaw & Z-Breaks' },
    { id: 'lean_manifest', label: '4. Lean 4 Verification Manifest' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <section style={toyStyles.card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.6rem' }}>
          <h2 style={{ ...toyStyles.sectionTitle, margin: 0 }}>Companion Curve &amp; Theorem Presets</h2>
          <span style={{ fontSize: '12px', color: '#9ca3af' }}>Click any benchmark to populate live Rust/WASM solvers</span>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {TOY_PRESETS.map((preset) => {
            const active = preset.id === activePresetId;
            return (
              <button
                key={preset.id}
                onClick={() => applyPreset(preset)}
                style={{
                  padding: '0.45rem 0.75rem',
                  borderRadius: '6px',
                  border: active ? '1px solid #38bdf8' : '1px solid #3f3f46',
                  background: active ? 'rgba(56, 189, 248, 0.14)' : '#1e1e24',
                  color: active ? '#e0f2fe' : '#d4d4d8',
                  cursor: 'pointer',
                  fontSize: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                }}
              >
                <span style={{ fontWeight: 600 }}>{preset.label}</span>
                <span style={{ fontSize: '11px', fontFamily: 'monospace', color: active ? '#38bdf8' : '#9ca3af' }}>
                  [{preset.shortTag}]
                </span>
              </button>
            );
          })}
        </div>
        {activePreset && (
          <div style={{ marginTop: '0.65rem', fontSize: '12px', color: '#9ca3af' }}>
            <strong style={{ color: '#e2e8f0' }}>Active Preset:</strong> {activePreset.description}
          </div>
        )}
      </section>

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        {subTabs.map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setSubTab(tab.id)}
              style={{
                padding: '0.5rem 0.95rem',
                borderRadius: '6px',
                border: active ? '1px solid #38bdf8' : '1px solid #3f3f46',
                background: active ? '#38bdf8' : '#27272a',
                color: active ? '#0f172a' : '#d4d4d8',
                fontWeight: 600,
                cursor: 'pointer',
                fontSize: '12px',
              }}
            >
              {tab.label}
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
