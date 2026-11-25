import { BlockMath, InlineMath } from 'react-katex';
import { LEAN_THEOREM_MANIFEST, LEAN_WITNESS_MANIFEST } from './presets';
import { toyStyles } from './styles';

export function LeanCertificateViewer() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <section style={{ ...toyStyles.card, borderColor: '#38bdf8' }}>
        <h2 style={{ ...toyStyles.sectionTitle, color: '#38bdf8' }}>
          What Is Machine-Proved vs. Assumed From the Literature
        </h2>
        <p style={{ margin: '0 0 0.85rem 0', fontSize: '13px', color: '#cbd5e1', lineHeight: 1.55 }}>
          Lean 4 checks every algebraic and finite-sum identity below under its three standard axioms (<code style={toyStyles.codeChip}>propext, Classical.choice, Quot.sound</code>) with zero unproved gaps (<code style={toyStyles.codeChip}>sorry</code>). For clarity, the global algebraic-geometry black box from Deligne (1974) stays on the right so you can see exactly where elementary proof checking hands off to external cohomology.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '0.9rem', fontSize: '13px', color: '#d4d4d8', lineHeight: 1.6 }}>
          <div style={{ ...toyStyles.panel, borderColor: '#10b981' }}>
            <div style={{ color: '#34d399', fontWeight: 700, marginBottom: '0.35rem' }}>Proved Inside Lean 4 (AlpogeToy)</div>
            <ul style={{ margin: 0, paddingLeft: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              <li>Finite-field additive character orthogonality and <InlineMath math="\ell^2" /> Parseval scaling (<InlineMath math="h \neq 0" />).</li>
              <li>Unconditional finite identity <InlineMath math="N \cdot N_{k+1} = M^{k+1} + R_{k+1}" /> and transfer-operator bound <InlineMath math="\|T_{k+1}(h)\|^2 \le p^{k+2}" />.</li>
              <li>Division-free Hasse hyperderivative Leibniz rule, factorial collapse mod <InlineMath math="p" /> for <InlineMath math="k \ge p" />, and Stepanov counting inequality <InlineMath math="m \cdot |S| \le \deg \Phi" />.</li>
              <li>Finite seesaw adjointness and concrete witness verification via <code style={toyStyles.codeChip}>decide</code> under strictly standard axioms.</li>
            </ul>
          </div>
          <div style={{ ...toyStyles.panel, borderColor: '#f59e0b' }}>
            <div style={{ color: '#fbbf24', fontWeight: 700, marginBottom: '0.35rem' }}>External Literature Input (Not Formalized Here)</div>
            <ul style={{ margin: 0, paddingLeft: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              <li>Deligne&apos;s 1974 global Lefschetz-pencil and Bertini theory (<em>Weil I</em>, <InlineMath math="\S\S 5.6\text{–}5.8" />) together with Katz–Gabber trace-weighted cohomology showing why fluctuating hypersurface eigenvalues concentrate in middle degree <InlineMath math="r = k - 1" /> with sign <InlineMath math="(-1)^{k-1}" />.</li>
              <li>Full number-field adeles, cyclotomic <InlineMath math="\mathbb{Z}_2" />-towers, Arakelov Bost slopes, and windowed Landau nonnegativity (verified separately inside the main number-field archive).</li>
            </ul>
          </div>
        </div>
      </section>

      <section style={{ ...toyStyles.card, overflowX: 'auto' }}>
        <h3 style={toyStyles.sectionTitle}>Verified Lean 4 Theorem Manifest (Strictly Standard Axioms)</h3>
        <table style={toyStyles.table}>
          <thead>
            <tr>
              <th style={toyStyles.th}>Module</th>
              <th style={toyStyles.th}>Theorem</th>
              <th style={toyStyles.th}>Category</th>
              <th style={toyStyles.th}>Axioms</th>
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
                  <div style={{ fontSize: '11px', color: '#9ca3af', fontWeight: 400 }}>{th.signature}</div>
                </td>
                <td style={toyStyles.td}>{th.tag}</td>
                <td style={{ ...toyStyles.td, color: '#9ca3af' }}>{th.axioms.join(', ')}</td>
                <td style={{ ...toyStyles.td, fontFamily: 'system-ui, sans-serif' }}>{th.summary}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section style={{ ...toyStyles.card, overflowX: 'auto' }}>
        <h3 style={toyStyles.sectionTitle}>Checked Concrete Curve Witnesses (`by decide`)</h3>
        <div style={{ marginBottom: '0.5rem', fontSize: '12px', color: '#cbd5e1' }}>
          <BlockMath math="\text{isValid}(w) \implies m \cdot |S_+| \le \deg\Phi \;\land\; N_q \le B(A, m) \;\land\; |N_q - (q + 1)| \le 2g\sqrt{q}" />
        </div>
        <table style={toyStyles.table}>
          <thead>
            <tr>
              <th style={toyStyles.th}>Lean Witness Theorem</th>
              <th style={toyStyles.th}>Curve</th>
              <th style={toyStyles.th}>Order m</th>
              <th style={toyStyles.th}>deg(Φ)</th>
              <th style={toyStyles.th}>Deduced Bound</th>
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
