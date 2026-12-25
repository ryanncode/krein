import { useState } from 'react';
import { BlockMath, InlineMath } from 'react-katex';

const codeStyle = {
  color: '#f3f4f6',
  background: '#374151',
  padding: '0.15rem 0.3rem',
  borderRadius: '4px',
  fontSize: '12px',
};

const EXPLAINERS: Record<string, { title: string; content: JSX.Element }> = {
  order6: {
    title: 'Order-6 Positivity Critical Wall (Tab 4)',
    content: (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div>
          <strong style={{ color: '#38bdf8' }}>Idea:</strong> For order-6 linear recurrences whose
          dominant characteristic roots are a real double root <InlineMath math="\rho" /> and a
          conjugate pair of double roots <InlineMath math="\lambda, \bar{\lambda}" /> with{' '}
          <InlineMath math="|\lambda| = \rho" />, positivity reduces to the half-angle inequality
          <BlockMath math="(Am + C)(1 - \cos\theta_m) + B\sin\theta_m = 2\cos^2(\theta_m/2)\big[(Am + C)\tan^2(\theta_m/2) + B\tan(\theta_m/2)\big]" />
          Inside the critical wall <InlineMath math="|B|/A < 2\pi" />, sign flips can be delayed
          millions of steps past any direct integer sweep until a continued-fraction convergent or
          Ostrowski inhomogeneous sum aligns <InlineMath math="\theta_m" /> near{' '}
          <InlineMath math="0 \pmod{2\pi}" />.
        </div>
        <div>
          <strong style={{ color: '#10b981' }}>In Code:</strong> Tab 4 reduces{' '}
          <InlineMath math="(m\alpha - \phi) \bmod 1" /> in 256-bit fixed-point{' '}
          <code style={codeStyle}>BigInt</code> arithmetic, certifies sign brackets via portable{' '}
          <code style={codeStyle}>wasm32 IntervalF64</code> up to{' '}
          <InlineMath math="m = 10^{15}" />, and exports kernel-checkable{' '}
          <code style={codeStyle}>SkolemPositivityToy.verifyConvergentSignWitness</code> Lean 4
          proof snippets.
        </div>
      </div>
    ),
  },
  divisibility: {
    title: 'Divisibility Slices & Valuation Distance',
    content: (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div>
          <strong style={{ color: '#38bdf8' }}>Idea:</strong> Every positive integer is determined
          by the exponents of its prime factors, written <InlineMath math="v_p(n)" />. Starting from
          a composite integer <InlineMath math="N" />, dividing by one prime factor at a time
          produces horizontal levels (&quot;slices&quot;) where every integer has the same total
          factor count <InlineMath math="\Omega(x) = \sum_p v_p(x)" />. Between any two integers{' '}
          <InlineMath math="a, b" /> in a slice, the <InlineMath math="L^1" /> valuation distance
          counts how many single-prime steps separate them:
          <BlockMath math="d(a, b) = \sum_p |v_p(a) - v_p(b)|" />
        </div>
        <div>
          <strong style={{ color: '#10b981' }}>In Code:</strong>{' '}
          <code style={codeStyle}>next_slice</code> generates each level from{' '}
          <InlineMath math="N" />, and <code style={codeStyle}>valuation_divergence</code> computes{' '}
          <InlineMath math="d(a, b)" /> in Rust (mirroring{' '}
          <code style={codeStyle}>TensorSieve/Operator.lean</code>).
        </div>
      </div>
    ),
  },
  krein: {
    title: 'Krein Spaces and J-Self-Adjoint Operators',
    content: (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div>
          <strong style={{ color: '#38bdf8' }}>Idea:</strong> A Krein space equips a Hilbert space
          with an indefinite inner product defined through a self-adjoint involution{' '}
          <InlineMath math="J" /> (<InlineMath math="J^2 = I" />, <InlineMath math="J^* = J" />):
          <BlockMath math="[x, y]_J = \langle Jx, y \rangle, \qquad \mathcal{K} = \mathcal{K}^+ \oplus \mathcal{K}^-" />
          Vectors in <InlineMath math="\mathcal{K}^+" /> have positive squared norm, vectors in{' '}
          <InlineMath math="\mathcal{K}^-" /> have negative squared norm, and nonzero vectors with{' '}
          <InlineMath math="[v, v]_J = 0" /> are called isotropic (neutral). An operator{' '}
          <InlineMath math="C" /> is <InlineMath math="J" />-self-adjoint when{' '}
          <InlineMath math="JC = C^*J" />. Every eigenvector with{' '}
          <InlineMath math="[v, v]_J \neq 0" /> must have a real eigenvalue; complex conjugate pairs
          can occur only on isotropic eigenvectors.
        </div>
        <div>
          <strong style={{ color: '#10b981' }}>In Code:</strong> Each node receives parity sign{' '}
          <InlineMath math="s(x) = (-1)^{\Omega(x)}" /> via{' '}
          <code style={codeStyle}>address_to_krein_unit</code>. The engine forms{' '}
          <InlineMath math="C = J H" /> from the Hermitian coherence matrix <InlineMath math="H" />.
          Both <InlineMath math="JC = C^*J" /> and the real-eigenvalue theorem for non-isotropic
          vectors are proved in Lean 4 (<code style={codeStyle}>TensorSieve/Operator.lean</code>{' '}
          and <code style={codeStyle}>KreinBridge.lean</code>).
        </div>
      </div>
    ),
  },
  pt: {
    title: 'Parity-Time (PT) Symmetry and Complex Pairs',
    content: (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div>
          <strong style={{ color: '#38bdf8' }}>Idea:</strong> In physics,{' '}
          <InlineMath math="J" />-self-adjoint operators appear as PT-symmetric Hamiltonians. As
          long as all eigenvectors remain non-isotropic, the spectrum stays strictly real. When two
          real eigenvalues collide as a parameter varies, their eigenvectors become isotropic (
          <InlineMath math="[v, v]_J = 0" />) and split into a complex conjugate pair, marking
          PT-symmetry breaking.
        </div>
        <div>
          <strong style={{ color: '#10b981' }}>What Happens on Slices:</strong> On a single
          horizontal slice where every node shares the same <InlineMath math="\Omega(x)" />, the
          parity matrix is a scalar multiple of the identity (<InlineMath math="J = \pm I" />), so{' '}
          <InlineMath math="C = \pm H" /> is Hermitian and its eigenvalues are always real. Genuine
          indefinite signatures and broken-PT complex pairs appear when combining adjacent levels
          with mixed parities.
        </div>
      </div>
    ),
  },
  spacing: {
    title: 'Eigenvalue Spacing Ratio ⟨r⟩ and Random-Matrix Benchmarks',
    content: (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div>
          <strong style={{ color: '#38bdf8' }}>Idea:</strong> To compare spectral fluctuations
          across systems without fitting a smooth density curve, one computes the ratio of
          consecutive eigenvalue gaps <InlineMath math="s_n = E_{n+1} - E_n" />:
          <BlockMath math="r_n = \frac{\min(s_n, s_{n+1})}{\max(s_n, s_{n+1})}, \qquad \langle r \rangle = \text{mean}(r_n)" />
          Uncorrelated (integrable) spectra follow Poisson statistics (
          <InlineMath math="\langle r \rangle \approx 0.386" />). Chaotic systems with time-reversal
          symmetry follow the Gaussian Orthogonal Ensemble (
          <InlineMath math="\langle r \rangle \approx 0.531" />). Systems with broken time-reversal
          symmetry—and high zeros of the Riemann zeta function—follow the Gaussian Unitary Ensemble
          (<InlineMath math="\langle r \rangle \approx 0.600" />).
        </div>
        <div>
          <strong style={{ color: '#10b981' }}>In Code:</strong> Tab 1 computes{' '}
          <InlineMath math="\langle r \rangle" /> directly from the distinct real eigenvalues in
          each slice and displays the nearest benchmark class above the histogram.
        </div>
      </div>
    ),
  },
  trace: {
    title: 'Trace Formulas and Cohomological Signs',
    content: (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div>
          <strong style={{ color: '#38bdf8' }}>Idea:</strong> In algebraic geometry over finite
          fields, the Lefschetz trace formula counts fixed points of Frobenius as an alternating sum
          over cohomology groups:
          <BlockMath math="\sum_{n} (-1)^n \operatorname{Tr}\!\left(F \mid H^n(X, \mathbb{Q}_\ell)\right)" />
          The middle group <InlineMath math="H^1" /> enters with a minus sign, matching the negative
          sign in front of the prime-power sum in the Weil explicit formula for{' '}
          <InlineMath math="\zeta(s)" />. Krein spaces provide a natural setting where positive and
          negative trace sectors coexist inside a single linear operator.
        </div>
        <div>
          <strong style={{ color: '#10b981' }}>In Code:</strong>{' '}
          <code style={codeStyle}>TensorSieve/DiscreteTrace.lean</code> proves an exact finite-graph
          trace identity connecting squared prime-step Laplacians{' '}
          <InlineMath math="\operatorname{Tr}(L_c^2)" /> to diagonal degrees and per-prime edge
          counts.
        </div>
      </div>
    ),
  },
  weil: {
    title: 'The Weil Explicit Formula (Tab 2)',
    content: (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div>
          <strong style={{ color: '#38bdf8' }}>Idea:</strong> Riemann and Weil proved a Fourier
          duality linking the primes to the non-trivial zeros{' '}
          <InlineMath math="\rho = \tfrac{1}{2} + i\gamma" /> of <InlineMath math="\zeta(s)" />.
          Weighting each prime power <InlineMath math="p^k" /> at frequency{' '}
          <InlineMath math="u = \ln(p^k)" /> by{' '}
          <InlineMath math="(\ln p / p^{k/2}) e^{-\sigma^2 u^2 / 2}" /> produces constructive
          interference at every zero height <InlineMath math="t = \gamma_n" />:
          <BlockMath math="R(t) = \frac{1}{2\pi}\ln\!\left(\frac{t}{2\pi}\right) - \frac{1}{\pi}\sum_{p^k \le B} \frac{\ln p}{p^{k/2}} e^{-\frac{1}{2}(\sigma \ln p^k)^2} \cos(t \ln p^k)" />
        </div>
        <div>
          <strong style={{ color: '#10b981' }}>In Code:</strong> Tab 2 evaluates{' '}
          <InlineMath math="R(t)" /> directly in Rust/WASM (
          <code style={codeStyle}>compute_weil_zero_resonance</code>) and compares its peaks against
          LMFDB values for <InlineMath math="\gamma_1 \dots \gamma_{10}" />. This calculation is
          independent of the slice matrices in Tab 1.
        </div>
      </div>
    ),
  },
  bruhat: {
    title: 'Bruhat-Schwartz Functions',
    content: (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div>
          <strong style={{ color: '#38bdf8' }}>Idea:</strong> On a non-Archimedean field like{' '}
          <InlineMath math="\mathbb{Q}_p" />, smooth derivatives are replaced by locally constant
          functions with compact support—finite linear combinations of indicator functions on{' '}
          <InlineMath math="p" />-adic balls:
          <BlockMath math="\mathcal{S}(\mathbb{Q}_p) = \operatorname{span}\{ \mathbf{1}_{a + p^k \mathbb{Z}_p} \}" />
        </div>
        <div>
          <strong style={{ color: '#10b981' }}>In Code:</strong>{' '}
          <code style={codeStyle}>TensorSieve/Distribution.lean</code> formalizes locally constant
          compactly supported functions on totally disconnected spaces and lifts finite integer
          slices into <code style={codeStyle}>BruhatSchwartzFunction ℤ ℂ</code>.
        </div>
      </div>
    ),
  },
  hilbert_polya: {
    title: 'Zero-Free Proofs vs. the Hilbert–Pólya Question',
    content: (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div>
          <strong style={{ color: '#38bdf8' }}>Idea:</strong> Analytic and automorphic approaches to
          the Riemann Hypothesis prove zero-free regions—from cubic-theta bounds (
          <InlineMath math="\operatorname{Re}(s) > 7/8" />) to windowed Landau and theta-lift
          arguments—using inequalities on <InlineMath math="L" />-functions. Even a complete proof
          of zero-freeness leaves open the Hilbert–Pólya question: whether a natural operator exists
          whose eigenvalues are the ordinates <InlineMath math="\gamma_n" />, and why those
          ordinates follow GUE statistics.
        </div>
        <div>
          <strong style={{ color: '#10b981' }}>In Code:</strong> Setting{' '}
          <InlineMath math="\beta = 0.5" /> evaluates the finite slice operator at the critical
          symmetry weight; adjusting <InlineMath math="\beta" /> applies the thermal rescaling{' '}
          <InlineMath math="(ab)^{-(\beta - 1/2)/2}" /> to observe how the spectrum deforms away
          from <InlineMath math="\tfrac{1}{2}" />.
        </div>
      </div>
    ),
  },
  observable: {
    title: 'Observable Filter and Ghost Modes',
    content: (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div>
          <strong style={{ color: '#38bdf8' }}>Idea:</strong> Because a Krein operator acts on a
          space containing both positive-norm and negative-norm sectors, its spectrum can contain
          positive real eigenvalues, negative real eigenvalues, and complex conjugate pairs.
          Toggling <strong>Show Unobservable States</strong> exposes the negative real and complex
          modes alongside the positive real sector.
        </div>
        <div>
          <strong style={{ color: '#10b981' }}>In Code:</strong>{' '}
          <code style={codeStyle}>is_observable</code> selects eigenvalues with{' '}
          <InlineMath math="\operatorname{Re}(\lambda) > 0" /> and{' '}
          <InlineMath math="|\operatorname{Im}(\lambda)| < 10^{-10}" />.
        </div>
      </div>
    ),
  },
  speculative: {
    title: 'Exploratory Modules (TP & Adelic Sketches)',
    content: (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div>
          <strong style={{ color: '#38bdf8' }}>Idea:</strong> Longer-term links to topological
          periodic cyclic homology (<InlineMath math="K(X) \to TP(X)" />), condensed abelian groups,
          and Tate&apos;s adelic period rings remain conjectural research directions.
        </div>
        <div>
          <strong style={{ color: '#f59e0b' }}>Verification Status:</strong> These files are kept in{' '}
          <code style={codeStyle}>TensorSieve/Speculative/</code> and excluded from the verified
          Lean 4 core build (<code style={codeStyle}>TensorSieve.lean</code> and{' '}
          <code style={codeStyle}>PTSymmetry.lean</code>), which compile with zero custom axioms and
          zero <code style={codeStyle}>sorry</code> placeholders.
        </div>
      </div>
    ),
  },
};

export function TheoryTab() {
  const [activeTerm, setActiveTerm] = useState<string | null>(null);

  const handleTermClick = (term: string) => {
    setActiveTerm(term);
    setTimeout(() => {
      document.getElementById('explainer-box')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 50);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div
        style={{
          background: '#27272a',
          padding: '1.5rem',
          borderRadius: '8px',
          border: '1px solid #3f3f46',
          color: '#d4d4d8',
          fontSize: '14px',
          lineHeight: '1.65',
        }}
      >
        <h2
          style={{
            fontSize: '15px',
            margin: '0 0 1rem 0',
            textTransform: 'uppercase',
            color: '#e2e8f0',
            letterSpacing: '0.05em',
          }}
        >
          Background and Purpose
        </h2>
        <p style={{ marginTop: 0 }}>
          Analytic and automorphic proofs of zero-free regions for the Riemann zeta function
          establish where zeros cannot lie by using positivity inequalities on{' '}
          <InlineMath math="L" />-functions. Those arguments leave a separate question open: the{' '}
          <strong>Hilbert–Pólya conjecture</strong> asks for a linear operator whose eigenvalues are
          the imaginary ordinates <InlineMath math="\gamma_n" /> of the non-trivial zeros,
          explaining why their spacing follows the Gaussian Unitary Ensemble (GUE) of quantum chaos.
        </p>
        <p style={{ marginBottom: 0 }}>
          This application pairs four computational tools with a companion Lean 4 library (
          <code style={codeStyle}>tensor-sieve</code>). Tab 1 constructs finite-dimensional{' '}
          <InlineMath math="J" />-self-adjoint operators (<InlineMath math="JC = C^*J" />) on
          divisibility slices of composite integers and measures their eigenvalue spacing ratio{' '}
          <InlineMath math="\langle r \rangle" />. Tab 2 evaluates the classical Weil explicit
          formula over prime powers so you can inspect the zero locations{' '}
          <InlineMath math="\gamma_1 \dots \gamma_{10}" /> directly alongside the operator
          experiments. Tab 3 (<strong>GRH Prototype</strong>) reconstructs the finite-field testbed
          from Alpöge&apos;s <code style={codeStyle}>remark.pdf</code> (path-quadric Parseval
          sweeps, high-multiplicity Stepanov/Hasse solvers across <InlineMath math="m \ge p" />,
          finite Weil dual pairs, and checked Lean 4 witnesses). Tab 4 (
          <strong>Order-6 Positivity</strong>) probes the characteristic-free Gaussian-prime order-6
          critical wall up to <InlineMath math="m = 10^{15}" /> using 256-bit{' '}
          <code style={codeStyle}>BigInt</code> angle reduction, certified{' '}
          <code style={codeStyle}>IntervalF64</code> continued-fraction / Ostrowski jumping, and
          exportable <code style={codeStyle}>SkolemPositivityToy</code> Lean 4 witnesses.
        </p>
      </div>

      <div
        style={{
          padding: '1.5rem',
          background: '#27272a',
          borderRadius: '8px',
          border: '1px solid #3f3f46',
        }}
      >
        <h3
          style={{
            margin: '0 0 1rem 0',
            fontSize: '13px',
            textTransform: 'uppercase',
            color: '#a1a1aa',
            letterSpacing: '0.05em',
          }}
        >
          Concept Reference (Click any topic for details)
        </h3>
        <ul
          style={{
            margin: 0,
            paddingLeft: '1.5rem',
            fontSize: '13px',
            color: '#d4d4d8',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
          }}
        >
          <li>
            <strong style={{ color: '#f3f4f6' }}>Discrete Operators &amp; Geometry</strong>
            <ul
              style={{
                margin: '0.5rem 0 0 0',
                paddingLeft: '1.5rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.3rem',
              }}
            >
              <li>
                <span
                  onClick={() => handleTermClick('divisibility')}
                  style={{
                    color: '#38bdf8',
                    cursor: 'pointer',
                    textDecoration: 'underline',
                    textDecorationStyle: 'dotted',
                  }}
                >
                  Divisibility Slices &amp; Valuation Distance
                </span>
              </li>
              <li>
                <span
                  onClick={() => handleTermClick('krein')}
                  style={{
                    color: '#38bdf8',
                    cursor: 'pointer',
                    textDecoration: 'underline',
                    textDecorationStyle: 'dotted',
                  }}
                >
                  Krein Spaces and J-Self-Adjoint Operators
                </span>
              </li>
              <li>
                <span
                  onClick={() => handleTermClick('pt')}
                  style={{
                    color: '#38bdf8',
                    cursor: 'pointer',
                    textDecoration: 'underline',
                    textDecorationStyle: 'dotted',
                  }}
                >
                  Parity-Time (PT) Symmetry and Complex Pairs
                </span>
              </li>
              <li>
                <span
                  onClick={() => handleTermClick('bruhat')}
                  style={{
                    color: '#38bdf8',
                    cursor: 'pointer',
                    textDecoration: 'underline',
                    textDecorationStyle: 'dotted',
                  }}
                >
                  Bruhat-Schwartz Functions
                </span>
              </li>
            </ul>
          </li>
          <li>
            <strong style={{ color: '#f3f4f6' }}>Spectra, Traces &amp; Zeta Zeros</strong>
            <ul
              style={{
                margin: '0.5rem 0 0 0',
                paddingLeft: '1.5rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.3rem',
              }}
            >
              <li>
                <span
                  onClick={() => handleTermClick('spacing')}
                  style={{
                    color: '#38bdf8',
                    cursor: 'pointer',
                    textDecoration: 'underline',
                    textDecorationStyle: 'dotted',
                  }}
                >
                  Eigenvalue Spacing Ratio ⟨r⟩ and Random-Matrix Benchmarks
                </span>
              </li>
              <li>
                <span
                  onClick={() => handleTermClick('trace')}
                  style={{
                    color: '#38bdf8',
                    cursor: 'pointer',
                    textDecoration: 'underline',
                    textDecorationStyle: 'dotted',
                  }}
                >
                  Trace Formulas and Cohomological Signs
                </span>
              </li>
              <li>
                <span
                  onClick={() => handleTermClick('weil')}
                  style={{
                    color: '#38bdf8',
                    cursor: 'pointer',
                    textDecoration: 'underline',
                    textDecorationStyle: 'dotted',
                  }}
                >
                  The Weil Explicit Formula (Tab 2)
                </span>
              </li>
              <li>
                <span
                  onClick={() => handleTermClick('hilbert_polya')}
                  style={{
                    color: '#38bdf8',
                    cursor: 'pointer',
                    textDecoration: 'underline',
                    textDecorationStyle: 'dotted',
                  }}
                >
                  Zero-Free Proofs vs. the Hilbert–Pólya Question
                </span>
              </li>
            </ul>
          </li>
          <li>
            <strong style={{ color: '#f3f4f6' }}>Filtering &amp; Verification Scope</strong>
            <ul
              style={{
                margin: '0.5rem 0 0 0',
                paddingLeft: '1.5rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.3rem',
              }}
            >
              <li>
                <span
                  onClick={() => handleTermClick('order6')}
                  style={{
                    color: '#38bdf8',
                    cursor: 'pointer',
                    textDecoration: 'underline',
                    textDecorationStyle: 'dotted',
                  }}
                >
                  Order-6 Positivity Critical Wall (Tab 4)
                </span>
              </li>
              <li>
                <span
                  onClick={() => handleTermClick('observable')}
                  style={{
                    color: '#38bdf8',
                    cursor: 'pointer',
                    textDecoration: 'underline',
                    textDecorationStyle: 'dotted',
                  }}
                >
                  Observable Filter and Ghost Modes
                </span>
              </li>
              <li>
                <span
                  onClick={() => handleTermClick('speculative')}
                  style={{
                    color: '#38bdf8',
                    cursor: 'pointer',
                    textDecoration: 'underline',
                    textDecorationStyle: 'dotted',
                  }}
                >
                  Exploratory Modules (TP &amp; Adelic Sketches)
                </span>
              </li>
            </ul>
          </li>
        </ul>
      </div>

      {activeTerm && EXPLAINERS[activeTerm] && (
        <div
          id="explainer-box"
          style={{
            padding: '1rem 1.5rem',
            background: '#1e1e24',
            border: '1px solid #38bdf8',
            borderRadius: '6px',
            position: 'relative',
            boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.5)',
          }}
        >
          <button
            onClick={() => setActiveTerm(null)}
            style={{
              position: 'absolute',
              top: '0.75rem',
              right: '1rem',
              background: 'none',
              border: 'none',
              color: '#9ca3af',
              cursor: 'pointer',
              fontSize: '16px',
            }}
            title="Close Explainer"
          >
            ✕
          </button>
          <h4
            style={{
              margin: '0 0 0.5rem 0',
              color: '#38bdf8',
              fontSize: '15px',
              fontWeight: 700,
              letterSpacing: '0.01em',
            }}
          >
            {EXPLAINERS[activeTerm].title}
          </h4>
          <div style={{ margin: 0, fontSize: '13px', color: '#e2e8f0', lineHeight: '1.65' }}>
            {EXPLAINERS[activeTerm].content}
          </div>
        </div>
      )}
    </div>
  );
}
