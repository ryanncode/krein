import { useState } from 'react';
import { BlockMath, InlineMath } from 'react-katex';
import { LEAN_THEOREM_MANIFEST, LEAN_WITNESS_MANIFEST } from './presets';
import { toyStyles } from './styles';

export function LeanCertificateViewer() {
  const [showSignatures, setShowSignatures] = useState(false);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <section style={toyStyles.card}>
        <h3 style={toyStyles.sectionTitle}>Machine-Proved Core vs. External Geometry</h3>
        <p style={{ margin: '0 0 0.75rem 0', fontSize: '12.5px', color: '#cbd5e1', lineHeight: 1.55 }}>
          Lean 4 checks every finite-sum and hyperderivative theorem below under its standard axioms (<code style={toyStyles.codeChip}>propext, Classical.choice, Quot.sound</code>) with zero unproved gaps (<code style={toyStyles.codeChip}>sorry</code>). Cohomological results from Deligne (1974) and the number-field machinery sit on the right.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '0.75rem', fontSize: '12.5px', color: '#d4d4d8', lineHeight: 1.55 }}>
          <div style={{ ...toyStyles.panel, borderLeft: '2px solid #10b981' }}>
            <div style={{ color: '#34d399', fontWeight: 600, marginBottom: '0.35rem' }}>Proved Inside Lean 4 (AlpogeToy)</div>
            <ul style={{ margin: 0, paddingLeft: '1.1rem', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
              <li>Finite-field additive character filter and <InlineMath math="\ell^2" /> Parseval scaling (<InlineMath math="h \neq 0" />).</li>
              <li>Unconditional identity <InlineMath math="N \cdot N_{k+1} = M^{k+1} + R_{k+1}" /> and transfer bound <InlineMath math="\|T_{k+1}(h)\|^2 \le p^{k+2}" />.</li>
              <li>Division-free Hasse Leibniz rule, <InlineMath math="1/k!" /> failure for <InlineMath math="k \ge p" />, and Stepanov count <InlineMath math="m \cdot |S| \le \deg \Phi" />.</li>
              <li>Finite seesaw adjointness and concrete curve witnesses verified by <code style={toyStyles.codeChip}>decide</code>.</li>
            </ul>
          </div>
          <div style={{ ...toyStyles.panel, borderLeft: '2px solid #f59e0b' }}>
            <div style={{ color: '#fbbf24', fontWeight: 600, marginBottom: '0.35rem' }}>External Literature Input (Not Formalized Here)</div>
            <ul style={{ margin: 0, paddingLeft: '1.1rem', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
              <li>Deligne&apos;s Lefschetz-pencil and Bertini theory (<em>Weil I</em>, <InlineMath math="\S\S 5.6\text{–}5.8" />) plus Katz–Gabber trace sheaves explaining why eigenvalues concentrate in middle degree <InlineMath math="r = k - 1" /> with sign <InlineMath math="(-1)^{k-1}" />.</li>
              <li>Global adeles, cyclotomic <InlineMath math="\mathbb{Z}_2" />-towers, Arakelov Bost slopes, and windowed Landau positivity (in the full GRH archives).</li>
            </ul>
          </div>
        </div>
      </section>

      <section style={{ ...toyStyles.card, overflowX: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.65rem' }}>
          <h4 style={{ ...toyStyles.sectionTitle, margin: 0 }}>Verified Lean 4 Theorems ({LEAN_THEOREM_MANIFEST.length})</h4>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '12px', color: '#9ca3af', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={showSignatures}
              onChange={(e) => setShowSignatures(e.target.checked)}
            />
            Show Lean type signatures &amp; axioms
          </label>
        </div>
        <table style={toyStyles.table}>
          <thead>
            <tr>
              <th style={toyStyles.th}>Module</th>
              <th style={toyStyles.th}>Theorem</th>
              <th style={toyStyles.th}>Category</th>
              {showSignatures && <th style={toyStyles.th}>Axioms</th>}
              <th style={toyStyles.th}>Role</th>
            </tr>
          </thead>
          <tbody>
            {LEAN_THEOREM_MANIFEST.map((th) => (
              <tr key={`${th.modulePath}:${th.theoremName}`}>
                <td style={toyStyles.td}>
                  <a
                    href={`https://github.com/ryanncode/tensor-sieve/blob/main/${th.modulePath}`}
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: '#38bdf8', textDecoration: 'none' }}
                  >
                    {th.modulePath.split('/').pop()}
                  </a>
                </td>
                <td style={{ ...toyStyles.td, color: '#a7f3d0', fontWeight: 600 }}>
                  <div>{th.theoremName}</div>
                  {showSignatures && (
                    <div style={{ fontSize: '11px', color: '#9ca3af', fontWeight: 400 }}>{th.signature}</div>
                  )}
                </td>
                <td style={toyStyles.td}>{th.tag}</td>
                {showSignatures && <td style={{ ...toyStyles.td, color: '#9ca3af' }}>{th.axioms.join(', ')}</td>}
                <td style={{ ...toyStyles.td, fontFamily: 'system-ui, sans-serif' }}>{th.summary}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section style={{ ...toyStyles.card, overflowX: 'auto' }}>
        <h4 style={toyStyles.sectionTitle}>Checked Curve Witnesses (<code style={toyStyles.codeChip}>by decide</code>)</h4>
        <div style={{ marginBottom: '0.5rem', fontSize: '12px', color: '#cbd5e1' }}>
          <BlockMath math="\text{isValid}(w) \implies m \cdot |S_+| \le \deg\Phi \;\land\; N_q \le B(A, m) \;\land\; |N_q - (q + 1)| \le 2g\sqrt{q}" />
        </div>
        <table style={toyStyles.table}>
          <thead>
            <tr>
              <th style={toyStyles.th}>Lean Witness</th>
              <th style={toyStyles.th}>Curve</th>
              <th style={toyStyles.th}>Order m</th>
              <th style={toyStyles.th}>deg(Φ)</th>
              <th style={toyStyles.th}>Bound</th>
              <th style={toyStyles.th}>True N_q</th>
              <th style={toyStyles.th}>Crosses m ≥ p</th>
            </tr>
          </thead>
          <tbody>
            {LEAN_WITNESS_MANIFEST.map((w) => (
              <tr key={w.theoremName}>
                <td style={{ ...toyStyles.td, color: '#34d399', fontWeight: 700 }}>{w.theoremName}</td>
                <td style={toyStyles.td}>{w.equationLabel}</td>
                <td style={toyStyles.td}>m = {w.multiplicityM} (p = {w.prime})</td>
                <td style={toyStyles.td}>{w.polyDegree}</td>
                <td style={toyStyles.td}>≤ {w.deducedUpperBound}</td>
                <td style={toyStyles.td}>{w.trueProjectivePoints}</td>
                <td style={{ ...toyStyles.td, color: w.crossedCharacteristicP ? '#38bdf8' : '#9ca3af' }}>
                  {w.crossedCharacteristicP ? `Yes (${w.multiplicityM} ≥ ${w.prime})` : 'No'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
