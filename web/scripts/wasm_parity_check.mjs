#!/usr/bin/env node
/**
 * Compiled wasm32 + TypeScript parity runner (Phase 13.2).
 *
 * Exercises the actual `wasm-pack build --target nodejs` bundle alongside the
 * TypeScript-compiled `presets.ts` / `types.ts` and `tensor-sieve/data/fixtures.json`
 * with zero extra npm test dependencies.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const webDir = path.resolve(__dirname, '..');
const kreinDir = path.resolve(webDir, '..');

function parseArgs(argv) {
  let fixturesPath = path.resolve(kreinDir, '..', 'tensor-sieve', 'data', 'fixtures.json');
  let wasmDir = path.resolve(kreinDir, 'target', 'wasm-nodejs');
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--fixtures' && i + 1 < argv.length) {
      fixturesPath = path.resolve(argv[i + 1]);
      i += 1;
    } else if (argv[i] === '--wasm-dir' && i + 1 < argv.length) {
      wasmDir = path.resolve(argv[i + 1]);
      i += 1;
    }
  }
  return { fixturesPath, wasmDir };
}

async function loadCompiledPresets(wasmDir) {
  const tsOutDir = path.join(wasmDir, 'ts-check');
  fs.mkdirSync(tsOutDir, { recursive: true });
  const tscBin = path.join(webDir, 'node_modules', '.bin', 'tsc');
  assert.ok(fs.existsSync(tscBin), `TypeScript compiler not found at ${tscBin}; run npm install in web/`);
  execFileSync(
    tscBin,
    [
      '--strict',
      '--module',
      'ESNext',
      '--target',
      'ES2022',
      '--moduleResolution',
      'Bundler',
      '--outDir',
      tsOutDir,
      path.join(webDir, 'src', 'alpoge_toy', 'presets.ts'),
    ],
    { cwd: webDir, stdio: 'inherit' }
  );
  // Ensure Node treats emitted files as ESM regardless of outer package.json
  fs.writeFileSync(path.join(tsOutDir, 'package.json'), '{"type":"module"}\n', 'utf8');
  const presetsJs = path.join(tsOutDir, 'presets.js');
  return import(pathToFileURL(presetsJs).href);
}

async function main() {
  const { fixturesPath, wasmDir } = parseArgs(process.argv.slice(2));
  const wasmJs = path.join(wasmDir, 'krein.js');
  assert.ok(
    fs.existsSync(wasmJs),
    `Node WASM build not found at ${wasmJs}. Run: wasm-pack build --target nodejs --out-dir target/wasm-nodejs`
  );
  assert.ok(fs.existsSync(fixturesPath), `Canonical fixtures not found at ${fixturesPath}`);

  const require = createRequire(import.meta.url);
  const wasm = require(wasmJs);
  const fixturesJson = JSON.parse(fs.readFileSync(fixturesPath, 'utf8'));
  const expectedFixtures = fixturesJson.canonical_fixtures;
  const referenceWitnesses = fixturesJson.reference_witnesses;
  const { TOY_PRESETS, LEAN_WITNESS_MANIFEST } = await loadCompiledPresets(wasmDir);

  // Gate W1: Canonical fixture parity between data/fixtures.json, wasm32, and TS presets
  const wasmFixtures = JSON.parse(wasm.list_alpoge_toy_fixtures_wasm());
  const normalizedWasmFixtures = wasmFixtures.map((fx) => ({
    id: fx.id,
    prime: fx.prime,
    extension_degree: fx.extension_degree,
    genus: fx.genus,
    curve: fx.curve,
  }));
  assert.deepStrictEqual(
    normalizedWasmFixtures,
    expectedFixtures,
    'wasm32 canonical fixtures diverged from data/fixtures.json'
  );
  const fixtureIdSet = new Set(expectedFixtures.map((fx) => fx.id));
  for (const preset of TOY_PRESETS) {
    assert.ok(
      fixtureIdSet.has(preset.fixtureId),
      `TS preset '${preset.id}' references unknown fixtureId '${preset.fixtureId}'`
    );
  }
  console.log(
    `[PASS] Gate W1: wasm32 + TS presets canonical fixture parity (${expectedFixtures.length} fixtures, ${TOY_PRESETS.length} presets)`
  );

  // Gate W2: ZeroMultiplicityCertificate parity across data/fixtures.json, wasm32, and LEAN_WITNESS_MANIFEST
  for (const refW of referenceWitnesses) {
    const raw = wasm.run_stepanov_sweep_wasm(
      refW.fixture_id,
      refW.extension_degree,
      refW.degree_a,
      refW.blocks_b,
      refW.multiplicity_m
    );
    const payload = JSON.parse(raw);
    assert.ok(payload.certificate, `Expected certificate for ${refW.fixture_id}`);
    const cert = payload.certificate;
    for (const field of [
      'fixture_id',
      'prime',
      'extension_degree',
      'field_size',
      'genus',
      'engine',
      'subset_size',
      'projective_points',
      'multiplicity_m',
      'degree_a',
      'blocks_b',
      'poly_degree',
      'branch_degree',
      'deduced_upper_bound',
      'crossed_characteristic_p',
      'phi_nonzero_verified',
      'vanishing_verified',
    ]) {
      assert.strictEqual(
        cert[field],
        refW[field],
        `Certificate field '${field}' mismatch on ${refW.fixture_id}`
      );
    }
    const manifestEntry = LEAN_WITNESS_MANIFEST.find((w) => w.fixtureId === refW.fixture_id);
    assert.ok(manifestEntry, `Missing LEAN_WITNESS_MANIFEST entry for ${refW.fixture_id}`);
    assert.strictEqual(manifestEntry.prime, refW.prime);
    assert.strictEqual(manifestEntry.extensionDegree, refW.extension_degree);
    assert.strictEqual(manifestEntry.multiplicityM, refW.multiplicity_m);
    assert.strictEqual(manifestEntry.polyDegree, refW.poly_degree);
    assert.strictEqual(manifestEntry.deducedUpperBound, refW.deduced_upper_bound);
    assert.strictEqual(manifestEntry.trueProjectivePoints, refW.projective_points);
    assert.strictEqual(manifestEntry.crossedCharacteristicP, refW.crossed_characteristic_p);
  }
  console.log(
    `[PASS] Gate W2: wasm32 ZeroMultiplicityCertificate + LEAN_WITNESS_MANIFEST parity (${referenceWitnesses.length} witnesses)`
  );

  // Gate W3: PathQuadric i128 string exactness & ec_p29 k=8 sign-flip parity on wasm32
  for (const fxId of ['ec_p13', 'ec_p17_cm', 'ec_p19_large_m', 'ec_p29']) {
    const pq = JSON.parse(wasm.run_path_quadric_wasm(fxId, 1, 8));
    assert.ok(pq.points.length >= 7, `Expected k=2..8 rows for ${fxId}`);
    for (const pt of pq.points) {
      assert.strictEqual(
        BigInt(pq.q) * BigInt(pt.n_quadric_direct),
        BigInt(pt.q_times_n),
        `BigInt exactness failed for ${fxId} k=${pt.k}`
      );
      assert.ok(
        Number.isFinite(pt.identity_residual) && pt.identity_residual < 1e-6,
        `Identity residual too large for ${fxId} k=${pt.k}: ${pt.identity_residual}`
      );
    }
    if (fxId === 'ec_p29') {
      const k8 = pq.points.find((pt) => pt.k === 8);
      assert.ok(k8, 'Missing k=8 row on ec_p29');
      assert.strictEqual(k8.q_times_n, '-4595427');
      assert.strictEqual(k8.numerical_signs_opposite, true);
    }
  }
  console.log('[PASS] Gate W3: wasm32 PathQuadric BigInt exactness & ec_p29 k=8 sign flip');

  // Gate W4: FiniteTheta + core slice traversal + Weil resonance wasm32 smoke checks
  const thetaPreset = TOY_PRESETS.find((p) => p.thetaConfig);
  assert.ok(thetaPreset && thetaPreset.thetaConfig, 'Missing thetaConfig preset in presets.ts');
  const tc = thetaPreset.thetaConfig;
  const thetaPayload = JSON.parse(
    wasm.run_finite_theta_wasm(
      tc.prime,
      tc.extensionDegree,
      JSON.stringify(tc.dimensions),
      tc.coupling,
      tc.cmPrime,
      tc.cmOrderA,
      tc.paramsK,
      tc.paramsM,
      tc.paramsT,
      tc.siegelD,
      tc.siegelBoxN,
      tc.siegelH,
      tc.siegelMaxP
    )
  );
  assert.strictEqual(thetaPayload.ranks_params.invariants_hold, true);
  assert.ok(thetaPayload.theta_chain.weil_unitarity_residual < 1e-10);
  assert.ok(thetaPayload.orthogonal_dual_pair.o_v_equivariance_residual < 1e-10);

  const resonance = wasm.run_zero_resonance_wasm(500, 12.0, 52.0, 400, 0.15);
  assert.ok(Array.isArray(resonance) && resonance.length === 400);
  assert.ok(resonance.some((pt) => pt.is_peak));

  const logs = [];
  const traversal = await wasm.run_compute_wasm('252', 4, 0.5, 14.134, (msg) => logs.push(msg));
  assert.ok(Array.isArray(traversal) && traversal.length > 0);
  assert.ok(logs.length > 0);
  for (const row of traversal) {
    assert.strictEqual(typeof row.x, 'string');
    assert.ok(Number.isFinite(row.real_re) && Number.isFinite(row.complex_im));
  }
  console.log(
    `[PASS] Gate W4: wasm32 FiniteTheta, Weil resonance (400 pts), and slice traversal (${traversal.length} rows)`
  );

  console.log('\nALL WASM32 + TYPESCRIPT PARITY GATES PASSED.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
