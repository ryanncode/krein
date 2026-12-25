# krein

`krein` is an interactive browser workbench for exploring number-theoretic operators, Riemann zeta zeros, finite-field curve bounds, and delayed sign flips in integer recurrences. It is written in Rust, compiled to WebAssembly so every computation runs locally in your browser, and backed by machine-checked Lean 4 proofs in our companion repository, [`tensor-sieve`](https://github.com/ryanncode/tensor-sieve).

## Try It Live

Launch the app with no local setup at **[ryanncode.github.io/krein](https://ryanncode.github.io/krein/)**, or jump directly into any tab:

- **[Slice Operator & Spacing](https://ryanncode.github.io/krein/?tab=traversal)** — build matrices from the divisors of a composite integer and compare their eigenvalue spacing against random-matrix benchmarks.
- **[Weil Explicit Formula](https://ryanncode.github.io/krein/?tab=resonance)** — watch prime powers constructively interfere to locate the first 10 zeros of the Riemann zeta function.
- **[GRH Prototype](https://ryanncode.github.io/krein/?tab=alpoge_toy)** — experiment with finite-field curve bounds, characteristic-$p$ Stepanov vanishing ([try the $m \ge p$ crossing](https://ryanncode.github.io/krein/?tab=alpoge_toy&preset=preset_f25_crossing)), and finite Weil dual pairs.
- **[Order-6 Positivity](https://ryanncode.github.io/krein/?tab=order6_positivity)** — hunt for delayed sign flips up to step $m = 10^{15}$ using 256-bit arithmetic and export ready-to-compile Lean 4 proof certificates.
- **[Mathematical Guide](https://ryanncode.github.io/krein/?tab=theory)** — read plain-language explanations and formulas for every concept used across the app.

## A Guided Tour of the Workbench

### 1. Slice Operator & Spacing
Pick a starting composite integer (such as `510,510`, the primorial $17\#$, or `27,720,000`) and walk down its divisor lattice one prime factor at a time. At each horizontal layer, the engine builds a complex Hermitian coherence matrix $H$ from prime-factor overlaps, pairs it with a parity involution $J$, diagonalizes $C = JH$, and computes the mean adjacent spacing ratio $\langle r \rangle$.

You can compare the live spectrum directly against three standard baselines: **Poisson** (`0.3863`, uncorrelated levels), **GOE** (`0.5307`, real symmetric), and **GUE** (`0.5996`, complex Hermitian with broken time-reversal symmetry, matching high zeta zeros). On any single horizontal layer, every divisor has the same factor count $\Omega(x)$, so $J = \pm I$ and all eigenvalues stay strictly real.

### 2. Weil Explicit Formula
This tab evaluates a smoothed cosine sum over prime powers up to a chosen cutoff. As you increase the number of primes, sharp resonance peaks emerge right at the imaginary heights of the first 10 Riemann zeta zeros ($\gamma_1 \approx 14.13$ through $\gamma_{10} \approx 49.77$), plotted alongside certified LMFDB reference values.

### 3. GRH Prototype (`AlpogeToy`)
An interactive finite-field laboratory modeled on Levent Alpöge's `remark.pdf`, organized into four sub-views:

- **Weil Bounds:** Sweeps path-quadric double sums ($qN_k = M^k + R_k$) and Frobenius extension towers across canonical elliptic and Artin–Schreier curves.
- **Stepanov & Siegel:** Runs auxiliary-polynomial solvers over finite fields, showing where classical $1/k!$ derivatives break down at characteristic $p$ while division-free Hasse hyperderivatives keep working.
- **Dual Pairs & Integer Gaps:** Checks finite Weil–Fourier unitarity, orthogonal dual pairs, and CM / Siegel-zero Frobenius congruences.
- **Lean 4 Proofs:** Lists the kernel-verified curve witnesses and theorems proved in `tensor-sieve`.

### 4. Order-6 Positivity (`SkolemPositivityToy`)
Linear recurrences of order 6 can stay strictly positive for millions of steps before turning negative, a notorious critical regime of the Skolem Positivity Problem when $|B|/A < 2\pi$. This tab explores an exact Gaussian-prime family in two complementary ways:

- An **exact `BigInt` sweep** (verified against $6 \times 6$ companion-matrix exponentiation) over early terms.
- A **256-bit fixed-point angle & `IntervalF64` continued-fraction jumper** (with Ostrowski numeration for inhomogeneous phase shifts) that scans up to $m = 10^{15}$ without floating-point cancellation.

Try the two delayed-flip presets (`m = 2,690` and `m = 7,815,091`) to see cases where brute-force exact evaluation finds zero negative terms while continued-fraction jumping locates a sign flip and exports a self-contained Lean 4 theorem (`SkolemPositivityToy.verifyConvergentSignWitness`) that compiles directly in `tensor-sieve`.

### 5. Mathematical Guide
An in-app reference explaining Krein spaces, PT-symmetry, spacing ratios, the Weil explicit formula, finite-field bounds, and the Order-6 critical wall without leaving the browser.

## How It Stays in Sync With Lean 4

`krein` handles fast numerical and WebAssembly computation, while [`tensor-sieve`](https://github.com/ryanncode/tensor-sieve) proves the underlying mathematical identities in Lean 4. Automated CI in [`.github/workflows/parity.yml`](.github/workflows/parity.yml) checks both repositories together on every push:

- **16-operation differential audit:** Compares Lean and Rust outputs across canonical fixtures, boundary regressions, 16,000 randomized inputs, and 6 planted mutations.
- **90-digit Order-6 oracle & Lean certificate check:** Independently verifies all 7 Order-6 presets up to $10^{15}$ and compiles every Rust-exported Lean certificate with `lake env lean`.
- **Node WebAssembly & TypeScript parity:** Runs the compiled `wasm32` bundle directly in Node against shared fixtures and strict TypeScript types (`web/scripts/wasm_parity_check.mjs`).

## Running Locally

Start the development server (requires Node.js 20+):

```bash
cd web
npm install
npm run dev
```

Vite serves the app at `http://localhost:5173/krein/`.

Rebuild the WebAssembly bundle from Rust (requires `wasm-pack` and the `wasm32-unknown-unknown` target):

```bash
wasm-pack build --target web --out-dir web/src/wasm
```

Run the Rust unit tests:

```bash
cargo test --all-targets
```

Run the Node WebAssembly and TypeScript parity suite (requires `tensor-sieve` checked out beside `krein`, or pass `--fixtures /path/to/fixtures.json`):

```bash
wasm-pack build --target nodejs --out-dir target/wasm-nodejs
node web/scripts/wasm_parity_check.mjs
```

## Mathematical Reference

Core divisor-slice and explicit-formula routines live in [`src/lib.rs`](src/lib.rs), the finite-field engines live in [`src/alpoge_toy/`](src/alpoge_toy/), and the Order-6 critical-wall engine lives in [`src/skolem_positivity/`](src/skolem_positivity/).

**Divisor-slice operator:** For positive integers $a$ and $b$ with prime-power valuations $v_p$, let $\Omega(a) = \sum_p v_p(a)$, $w = \Omega(\gcd(a, b))$, and $d(a, b) = \sum_p |v_p(a) - v_p(b)|$. The Hermitian coherence matrix $H$ has diagonal entries $H_{aa} = (-1)^{\Omega(a)}\Omega(a)$, vanishes when $d(a, b) > w$, and otherwise takes values

$$
H_{ab} = (-1)^w (w - d(a, b)) + i \cdot \mathrm{sgn}(a - b)\, d(a, b).
$$

With $J = \mathrm{diag}((-1)^{\Omega(x)})$, the operator $C = JH$ satisfies $JC = C^*J$. From sorted eigenvalues $E_1 \le \dots \le E_n$ and gaps $s_k = E_{k+1} - E_k$, the mean adjacent spacing ratio is

$$
\langle r \rangle = \left\langle \frac{\min(s_k, s_{k+1})}{\max(s_k, s_{k+1})} \right\rangle.
$$

**Smoothed Weil explicit formula:** With Gaussian width $\sigma$ and prime-power cutoff $B$,

$$
R(t) = \frac{1}{2\pi}\ln\left(\frac{t}{2\pi}\right) - \frac{1}{\pi}\sum_{p^k \le B} \frac{\ln p}{p^{k/2}} e^{-\frac{1}{2}(\sigma \ln p^k)^2} \cos(t \ln p^k).
$$

**Order-6 critical wall:** For Gaussian-prime triple $(a, b)$ with $\rho = a^2 + b^2$ and $\lambda = (a + bi)^2$, the dominant critical term factors by the half-angle identity as

$$
(Am + C)(1 - \cos\theta_m) + B\sin\theta_m
= 2\cos^2(\theta_m/2)\Big[(Am + C)\tan^2(\theta_m/2) + B\tan(\theta_m/2)\Big].
$$
