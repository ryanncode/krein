use num_complex::Complex;
use serde::{Deserialize, Serialize};

use super::curves::EnumeratedCurve;
use super::{CharacteristicTag, FiniteFieldElement, MultiplicityEngineKind, SpectralCoupler, ZeroMultiplicityEngine};

/// One row of the `q^n * N_{k,n} = M_n^k + R_{k,n}` path-quadric diagnostic
/// corresponding to the finite-field seed in Alpoge (`remark.pdf`, p. 3, fn. 3).
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct PathQuadricPoint {
    pub fixture_id: String,
    pub prime: u64,
    pub extension_degree: u32,
    pub q: u64,
    pub k: usize,
    pub m_pow_k: i128,
    pub n_quadric_direct: i128,
    pub q_times_n: i128,
    pub r_remainder: f64,
    pub r_imag_residual: f64,
    pub identity_residual: f64,
    pub parseval_bound: f64,
    pub parseval_ratio: f64,
    pub r_kth_root: f64,
    pub parseval_kth_root: f64,
    pub target_sqrt_q: f64,
    pub asymptotic_exponent: f64,
    pub numerical_signs_opposite: bool,
}

/// Finite-field path-quadric engine computing `q^n * N_{k,n} = M_n^k + R_{k,n}` via both
/// algebraic hypersurface DP and `k`-iterated Parseval Fourier transforms.
pub struct PathQuadricEngine;

impl ZeroMultiplicityEngine for PathQuadricEngine {
    fn kind(&self) -> MultiplicityEngineKind {
        MultiplicityEngineKind::PathQuadricParseval
    }

    fn required_tags(&self) -> &'static [CharacteristicTag] {
        const TAGS: [CharacteristicTag; 3] = [
            CharacteristicTag::FiniteAdditiveCharacter,
            CharacteristicTag::UniversalFourierParseval,
            CharacteristicTag::UniversalLinearAlgebra,
        ];
        &TAGS
    }
}

impl SpectralCoupler for PathQuadricEngine {}

/// Purely algebraic dynamic program computing the exact trace-weighted hypersurface count
/// `N_{k,n} = sum_{Q_k(x) = 0} t(x_1)...t(x_k)` in `O(k * q^2)` without any complex Fourier transform.
pub fn compute_n_quadric_direct(curve: &EnumeratedCurve, k: usize) -> i128 {
    assert!(k >= 2, "path quadric Q_k requires k >= 2 variables");
    let ctx = &curve.field;
    let q = ctx.q() as usize;
    let elems = ctx.all_elements();
    let t = &curve.trace_values;

    // Precompute multiplication index table `mul_idx[a * q + b] = to_index(a * b)`.
    let mut mul_idx = vec![0usize; q * q];
    for (ia, &ea) in elems.iter().enumerate() {
        for (ib, &eb) in elems.iter().enumerate() {
            mul_idx[ia * q + ib] = ctx.to_index(ea.mul_mod(eb));
        }
    }
    let mut add_idx = vec![0usize; q * q];
    for (ia, &ea) in elems.iter().enumerate() {
        for (ib, &eb) in elems.iter().enumerate() {
            add_idx[ia * q + ib] = ctx.to_index(ea.add_mod(eb));
        }
    }

    // dp[last_x * q + partial_sum] = accumulated product t(x_1)...t(x_step).
    let mut dp = vec![0i128; q * q];
    for x1 in 0..q {
        dp[x1 * q] = t[x1] as i128;
    }

    for _step in 1..k {
        let mut next = vec![0i128; q * q];
        for prev_x in 0..q {
            for s in 0..q {
                let w = dp[prev_x * q + s];
                if w == 0 {
                    continue;
                }
                for cur_x in 0..q {
                    let tx = t[cur_x] as i128;
                    if tx == 0 {
                        continue;
                    }
                    let term = mul_idx[prev_x * q + cur_x];
                    let new_s = add_idx[s * q + term];
                    next[cur_x * q + new_s] += w * tx;
                }
            }
        }
        dp = next;
    }

    let zero_idx = ctx.to_index(ctx.from_scalar(0));
    (0..q).map(|last_x| dp[last_x * q + zero_idx]).sum()
}

/// Apply the finite Fourier kernel `(F_h v)(y) = sum_x v(x) e_q(h * x * y)` for fixed nonzero `h`.
pub fn apply_scaled_fourier_step(
    ctx: &crate::alpoge_toy::field::FqContext,
    h: crate::alpoge_toy::field::FqElem,
    v: &[Complex<f64>],
    char_table: &[Complex<f64>],
    mul_idx: &[usize],
) -> Vec<Complex<f64>> {
    let q = ctx.q() as usize;
    let h_idx = ctx.to_index(h);
    let mut out = vec![Complex::new(0.0, 0.0); q];
    for (y, slot) in out.iter_mut().enumerate() {
        let hy = mul_idx[h_idx * q + y];
        let mut acc = Complex::new(0.0, 0.0);
        for (x, &vx) in v.iter().enumerate() {
            let hxy = mul_idx[hy * q + x];
            acc += vx * char_table[hxy];
        }
        *slot = acc;
    }
    out
}

/// Evaluate `q^n * N_{k,n} = M_n^k + R_{k,n}` across `k in 2..=k_max`, returning both
/// direct algebraic counts and iterated-Parseval remainder metrics.
pub fn evaluate_path_quadric_sweep(curve: &EnumeratedCurve, k_max: usize) -> Vec<PathQuadricPoint> {
    assert!(k_max >= 2);
    let ctx = &curve.field;
    let q = ctx.q() as usize;
    let elems = ctx.all_elements();
    let t = &curve.trace_values;

    let char_table: Vec<Complex<f64>> = elems.iter().map(|&e| ctx.additive_char(e)).collect();
    let mut mul_idx = vec![0usize; q * q];
    for (ia, &ea) in elems.iter().enumerate() {
        for (ib, &eb) in elems.iter().enumerate() {
            mul_idx[ia * q + ib] = ctx.to_index(ea.mul_mod(eb));
        }
    }

    let zero_idx = ctx.to_index(ctx.from_scalar(0));
    let mut active_h: Vec<(usize, Vec<Complex<f64>>)> = (0..q)
        .filter(|&hi| hi != zero_idx)
        .map(|hi| {
            let init: Vec<Complex<f64>> = t.iter().map(|&ti| Complex::new(ti as f64, 0.0)).collect();
            (hi, init)
        })
        .collect();

    let m = curve.trace_m as i128;
    let qf = q as f64;
    let sqrt_q = qf.sqrt();
    let mut results = Vec::with_capacity(k_max - 1);

    for k in 2..=k_max {
        let mut r_sum = Complex::new(0.0, 0.0);
        for (hi, state) in &mut active_h {
            let h_elem = elems[*hi];
            let next_fft = apply_scaled_fourier_step(ctx, h_elem, state, &char_table, &mul_idx);
            for (y, val) in state.iter_mut().enumerate() {
                *val = next_fft[y] * (t[y] as f64);
            }
            let th: Complex<f64> = state.iter().copied().sum();
            r_sum += th;
        }

        let n_direct = compute_n_quadric_direct(curve, k);
        let q_times_n = (q as i128) * n_direct;
        let m_pow_k = m.pow(k as u32);
        let qn_from_fourier = (m_pow_k as f64) + r_sum.re;
        let residual = (q_times_n as f64 - qn_from_fourier).abs();

        let parseval_bound = (qf - 1.0) * qf.powf((k as f64 + 1.0) / 2.0);
        let abs_r = r_sum.re.abs();
        let parseval_ratio = if parseval_bound > 0.0 {
            abs_r / parseval_bound
        } else {
            0.0
        };
        let r_kth_root = if abs_r > 0.0 {
            abs_r.powf(1.0 / (k as f64))
        } else {
            0.0
        };
        let parseval_kth_root = parseval_bound.powf(1.0 / (k as f64));
        let asymptotic_exponent = 0.5 + 1.5 / (k as f64);
        let opp = (m_pow_k > 0 && q_times_n < 0) || (m_pow_k < 0 && q_times_n > 0);

        results.push(PathQuadricPoint {
            fixture_id: curve.fixture.id.to_string(),
            prime: curve.fixture.prime,
            extension_degree: curve.fixture.extension_degree,
            q: q as u64,
            k,
            m_pow_k,
            n_quadric_direct: n_direct,
            q_times_n,
            r_remainder: r_sum.re,
            r_imag_residual: r_sum.im.abs(),
            identity_residual: residual,
            parseval_bound,
            parseval_ratio,
            r_kth_root,
            parseval_kth_root,
            target_sqrt_q: sqrt_q,
            asymptotic_exponent,
            numerical_signs_opposite: opp,
        });
    }

    results
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::alpoge_toy::CANONICAL_FIXTURES;

    #[test]
    fn test_parseval_exact_norm_scaling() {
        let ctx = crate::alpoge_toy::field::FqContext::new(5, 2);
        let q = ctx.q() as usize;
        let elems = ctx.all_elements();
        let chars: Vec<Complex<f64>> = elems.iter().map(|&e| ctx.additive_char(e)).collect();
        let mut mul_idx = vec![0usize; q * q];
        for (ia, &ea) in elems.iter().enumerate() {
            for (ib, &eb) in elems.iter().enumerate() {
                mul_idx[ia * q + ib] = ctx.to_index(ea.mul_mod(eb));
            }
        }
        let v: Vec<Complex<f64>> = (0..q)
            .map(|i| Complex::new(((i % 5) as f64) - 2.0, (i % 3) as f64))
            .collect();
        let v_norm_sq: f64 = v.iter().map(|z| z.norm_sqr()).sum();
        let h = ctx.from_index(7); // nonzero in F_25
        let fv = apply_scaled_fourier_step(&ctx, h, &v, &chars, &mul_idx);
        let fv_norm_sq: f64 = fv.iter().map(|z| z.norm_sqr()).sum();
        assert!((fv_norm_sq - (q as f64) * v_norm_sq).abs() < 1e-7);
    }

    #[test]
    fn test_path_quadric_identity_and_parseval_across_canonical_fixtures() {
        for fx in CANONICAL_FIXTURES.iter().take(4) {
            let c1 = EnumeratedCurve::from_fixture(fx, 1);
            let sweep = evaluate_path_quadric_sweep(&c1, 8);
            for pt in &sweep {
                assert!(
                    pt.identity_residual < 1e-6,
                    "qN = M^k + R residual {} too large on {} k={}",
                    pt.identity_residual,
                    pt.fixture_id,
                    pt.k
                );
                assert!(pt.r_imag_residual < 1e-6);
                assert!(pt.parseval_ratio <= 1.0 + 1e-9);
                assert!((pt.q_times_n as f64 - (pt.m_pow_k as f64 + pt.r_remainder)).abs() < 1e-6);
            }
        }
    }

    #[test]
    fn test_path_quadric_identity_over_quadratic_extension() {
        // Test extension tower F_{5^2} = F_25 on ec_p13-style curve y^2 = x^3 + x + 1 over F_5
        let fx5 = crate::alpoge_toy::CurveFixture {
            id: "ec_p5_test",
            label: "y^2 = x^3 + x + 1",
            prime: 5,
            extension_degree: 2,
            genus: 1,
            curve: crate::alpoge_toy::CurveSpec::EllipticWeierstrass { a: 1, b: 1 },
            note: "Extension tower test",
        };
        let c2 = EnumeratedCurve::from_fixture(&fx5, 2);
        let sweep = evaluate_path_quadric_sweep(&c2, 4);
        assert_eq!(sweep.len(), 3);
        for pt in &sweep {
            assert_eq!(pt.q, 25);
            assert!(pt.identity_residual < 1e-5);
            assert!(pt.parseval_ratio <= 1.0 + 1e-9);
        }
    }
}
