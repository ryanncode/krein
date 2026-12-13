# krein

`krein` is an interactive Rust/WebAssembly web app for experimenting with discrete arithmetic operators, the Weil explicit formula for Riemann zeta zeros, and the finite-field toy setting (`AlpogeToy`) from Levent Alpöge's `remark.pdf`.

The algebraic symmetries, Krein eigenvalue reality theorems, and finite-field Weil/Stepanov/Parseval bounds are formally proved in Lean 4 in [tensor-sieve](https://github.com/ryanncode/tensor-sieve).

## Try It Live

Launch the browser workbench with zero local setup: **[ryanncode.github.io/krein](https://ryanncode.github.io/krein/)**

- [Slice Operator & Spacing](https://ryanncode.github.io/krein/?tab=traversal) — inspect divisor-slice Krein matrices $C = JH$ and spacing ratios $\langle r \rangle$
- [Weil Explicit Formula](https://ryanncode.github.io/krein/?tab=resonance) — locate $\gamma_1 \dots \gamma_{10}$ from smoothed prime-power cosine sums
- [GRH Prototype (`AlpogeToy`)](https://ryanncode.github.io/krein/?tab=alpoge_toy) — run `qN = M^k + R` path-quadric sweeps and [`m ≥ p` Stepanov vanishing](https://ryanncode.github.io/krein/?tab=alpoge_toy&preset=preset_f25_crossing) in WebAssembly

## What the App Does

1. **Tab 1 — Slice Operator & Spacing (`src/lib.rs`):** Takes a starting composite integer (such as `27,720,000` or one of the primorial presets) and a traversal depth, builds the Hermitian coherence matrix $H$ and $J$-self-adjoint operator $C = JH$ on each horizontal divisor slice, diagonalizes $C$, and computes the adjacent eigenvalue spacing ratio $\langle r \rangle$ against Poisson (`0.3863`), GOE (`0.5307`), and GUE (`0.5996`) benchmarks. On any single horizontal slice, $\Omega(x)$ is constant so $J = \pm I$ and eigenvalues are purely real; indefinite mixed-parity slices are probed in `tensor-sieve/scripts/adelic_operator_probe.py`.
2. **Tab 2 — Weil Explicit Formula (`src/lib.rs`):** Evaluates a Gaussian-damped cosine sum over prime powers up to a chosen prime cutoff (with prime powers capped at $100{,}000$) to locate the first 10 Riemann zeta zero heights $\gamma_1 \dots \gamma_{10}$ against certified LMFDB reference values.
3. **Tab 3 — GRH Prototype / `AlpogeToy` (`src/alpoge_toy/`):** Interactive finite-field lab with URL deep-linking (`?tab=alpoge_toy&preset=...`) covering:
   - **Weil Bounds ($qN_k = M^k + R_k$):** Path-quadric double sums, generalized Parseval convergence envelopes, and multi-$n$ Frobenius extension towers across canonical elliptic and Artin–Schreier curves.
   - **Stepanov ($m \ge p$) & Siegel:** Dual Hasse hyperderivative and Frobenius–Wronskian auxiliary-polynomial solvers, 2D $(A, m)$ feasibility wedge sweeps, and classical $1/k!$ vs. Lucas hyperderivative breakdowns at $k \ge p$.
   - **Dual Pairs & Integer Gaps:** Finite Weil Fourier/chirp unitarity and seesaw chains, $O(2, \mathbb{F}_p)$ dual pairs, Katz $p$-nilpotent CM derivations, and biquadratic Siegel-zero Frobenius congruence checks.
   - **Lean 4 Proofs:** Manifest of the kernel-verified `AlpogeToy` theorems and checked curve witnesses (`ec_p29`, `ec_p5_ext2`) linking directly to `tensor-sieve`.
4. **Tab 4 — Mathematical Guide:** In-app reference covering the matrix construction, Krein spaces, spacing statistics, and finite-field engines.

## Develop

Start the local web app (requires Node.js v20+):

```bash
cd web
npm install
npm run dev
```

Vite serves the interface at `http://localhost:5173/krein/`.

Rebuild the WebAssembly bindings from Rust (requires `wasm-pack` and the `wasm32-unknown-unknown` target):

```bash
wasm-pack build --target web --out-dir web/src/wasm
```

Run the Rust unit tests covering `src/lib.rs` and `src/alpoge_toy/`:

```bash
cargo test
```

The test suite verifies $J^2 = I$, $H^* = H$, and $JC = C^*J$ across divisor slices, large-$N$ serialization and factorization, the spacing-ratio classifier, the Weil explicit-formula peaks against $\gamma_1 \dots \gamma_5$, and the full `alpoge_toy` suite (finite-field arithmetic over $\mathbb{F}_{p^n}$, curve point counts, path-quadric Parseval sweeps, dual Hasse/Frobenius–Wronskian Stepanov solvers, JSON witness round-trips, finite Weil seesaw unitarity, and Katz CM / Siegel-zero diagnostics).

## Mathematical Definitions

Core slice-operator and explicit-formula routines live in [src/lib.rs](src/lib.rs); finite-field curves, path-quadric Parseval sweeps, Stepanov solvers, certificates, and finite Weil theta routines live in [src/alpoge_toy/](src/alpoge_toy/). For positive integers $a$ and $b$ with prime-power exponents $v_p(a)$ and $v_p(b)$, the factor count and $p$-adic L1 distance are

$$\Omega(a) = \sum_p v_p(a), \qquad d(a, b) = \sum_p |v_p(a) - v_p(b)|.$$

Let $g = \gcd(a, b)$ and $w = \Omega(g)$. The Hermitian coherence matrix $H$ has diagonal entries $H_{aa} = (-1)^{\Omega(a)} \Omega(a)$. For $a \neq b$, $H_{ab} = 0$ when $d(a, b) > w$, and otherwise

$$H_{ab} = (-1)^w (w - d(a, b)) + i \cdot \mathrm{sgn}(a - b) d(a, b).$$

The parity matrix $J = \mathrm{diag}((-1)^{\Omega(x)})$ satisfies $J^2 = I$, and the slice operator $C = JH$ satisfies $JC = C^*J$. From the sorted eigenvalues $E_1 \le \dots \le E_n$ with adjacent gaps $s_k = E_{k+1} - E_k$, the spacing ratio is

$$\langle r \rangle = \left\langle \frac{\min(s_k, s_{k+1})}{\max(s_k, s_{k+1})} \right\rangle.$$

The second tab evaluates the smoothed Weil explicit-formula sum with Gaussian width $\sigma$ and prime-power cutoff $B$,

$$R(t) = \frac{1}{2\pi}\ln\left(\frac{t}{2\pi}\right) - \frac{1}{\pi}\sum_{p^k \le B} \frac{\ln p}{p^{k/2}} e^{-\frac{1}{2}(\sigma \ln p^k)^2} \cos(t \ln p^k).$$

## Built-in Presets

Highly composite numbers and primorials generate wide intermediate divisor slices with dense prime overlaps. The interface includes presets for `27,720,000` ($2^6 \cdot 3^2 \cdot 5^4 \cdot 7 \cdot 11$), `510,510` (primorial `17#`), `720,720`, `3,628,800` (`10!`), `6,469,693,230` (primorial `29#`), and `200,560,490,130` (primorial `31#`).
