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

/// Comparison between the all-to-all complete-graph quadric `K_k(x) = sum_{i<j} x_i x_j`
/// (from `remark.pdf` fn. 3's Gauss-sum reciprocity graph) and the sparse path quadric `Q_k(x)`.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct CompleteGraphComparison {
    pub k: usize,
    pub q: u64,
    pub n_path: i128,
    pub n_complete: i128,
    pub q_times_n_path: i128,
    pub q_times_n_complete: i128,
    pub r_path: i128,
    pub r_complete: i128,
    pub parseval_ratio_path: f64,
    pub parseval_ratio_complete: f64,
    pub eval_ops_path: u64,
    pub eval_ops_complete: u64,
    pub gauss_order: u64,
    pub normalized_gauss_abs: f64,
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
/// `N_{k_vars} = sum_{Q_{k_vars}(x) = 0} t(x_1)...t(x_{k_vars})` over `ZMod n_mod` in `O(k * n^2)`.
/// Matches Lean's `quadricCountDP n_mod traces (k_vars - 1)` when `k_vars >= 1`.
pub fn compute_n_quadric_from_traces(n_mod: u64, traces: &[i64], k_vars: usize) -> i128 {
    if n_mod == 0 || k_vars == 0 {
        return 0;
    }
    let q = n_mod as usize;
    let t: Vec<i128> = (0..q)
        .map(|i| traces.get(i).copied().unwrap_or(0) as i128)
        .collect();

    let mut dp = vec![0i128; q * q];
    for x1 in 0..q {
        dp[x1 * q] = t[x1];
    }

    for _step in 1..k_vars {
        let mut next = vec![0i128; q * q];
        for prev_x in 0..q {
            for s in 0..q {
                let w = dp[prev_x * q + s];
                if w == 0 {
                    continue;
                }
                for cur_x in 0..q {
                    let tx = t[cur_x];
                    if tx == 0 {
                        continue;
                    }
                    let new_s = (s + (prev_x * cur_x) % q) % q;
                    next[cur_x * q + new_s] += w * tx;
                }
            }
        }
        dp = next;
    }

    (0..q).map(|last_x| dp[last_x * q]).sum()
}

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
    let t_inf = t.iter().map(|&v| v.unsigned_abs() as f64).fold(0.0f64, f64::max);
    let t_l2 = t.iter().map(|&v| (v as f64) * (v as f64)).sum::<f64>().sqrt();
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

        // Generalized Parseval envelope: (q - 1) * q^(k/2) * ||t||_inf^(k-1) * ||t||_2.
        // Reduces to <= (q - 1) * q^((k+1)/2) when ||t||_inf <= 1 (Weierstrass curves).
        let parseval_bound = (qf - 1.0)
            * qf.powf((k as f64) / 2.0)
            * t_inf.powi((k - 1) as i32)
            * t_l2;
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

/// Compare the sparse path quadric `Q_k(x)` against the all-to-all complete-graph quadric
/// `K_k(x) = sum_{i < j} x_i x_j` together with normalized base-field Gauss-sum reciprocity.
pub fn compare_complete_vs_path_quadric(
    curve: &EnumeratedCurve,
    k: usize,
) -> Option<CompleteGraphComparison> {
    if !(2..=4).contains(&k) {
        return None;
    }
    let ctx = &curve.field;
    let q = ctx.q() as usize;
    let total_tuples = (q as u128).pow(k as u32);
    if total_tuples > 60_000 {
        return None;
    }

    let elems = ctx.all_elements();
    let mut mul_idx = vec![0usize; q * q];
    let mut add_idx = vec![0usize; q * q];
    for (ia, &ea) in elems.iter().enumerate() {
        for (ib, &eb) in elems.iter().enumerate() {
            mul_idx[ia * q + ib] = ctx.to_index(ea.mul_mod(eb));
            add_idx[ia * q + ib] = ctx.to_index(ea.add_mod(eb));
        }
    }
    let zero_idx = ctx.to_index(ctx.from_scalar(0));
    let t = &curve.trace_values;

    #[allow(clippy::too_many_arguments)]
    fn dfs_complete(
        depth: usize,
        k: usize,
        q: usize,
        zero_idx: usize,
        t: &[i64],
        mul_idx: &[usize],
        add_idx: &[usize],
        prefix_sum_idx: usize,
        partial_quad_idx: usize,
        prod_t: i128,
        acc: &mut i128,
    ) {
        if depth == k {
            if partial_quad_idx == zero_idx {
                *acc += prod_t;
            }
            return;
        }
        for cur in 0..q {
            let tc = t[cur] as i128;
            if tc == 0 {
                continue;
            }
            let cross = mul_idx[prefix_sum_idx * q + cur];
            let next_quad = add_idx[partial_quad_idx * q + cross];
            let next_prefix = add_idx[prefix_sum_idx * q + cur];
            dfs_complete(
                depth + 1,
                k,
                q,
                zero_idx,
                t,
                mul_idx,
                add_idx,
                next_prefix,
                next_quad,
                prod_t * tc,
                acc,
            );
        }
    }

    let mut n_complete = 0i128;
    dfs_complete(
        0,
        k,
        q,
        zero_idx,
        t,
        &mul_idx,
        &add_idx,
        zero_idx,
        zero_idx,
        1,
        &mut n_complete,
    );
    let n_path = compute_n_quadric_direct(curve, k);

    // Normalized Gauss-sum reciprocity on F_p^x using order gcd(3, p-1) or 2.
    let p = curve.fixture.prime;
    let gauss_order = if (p - 1).is_multiple_of(3) { 3 } else { 2 };
    let mut g = 2u64;
    'find_gen: while g < p {
        let mut cur = 1u64;
        for step in 1..(p - 1) {
            cur = (cur * g) % p;
            if cur == 1 && step < p - 1 {
                g += 1;
                continue 'find_gen;
            }
        }
        break;
    }
    let mut dlog = vec![0usize; p as usize];
    let mut cur = 1u64;
    for exp in 0..(p - 1) as usize {
        dlog[cur as usize] = exp;
        cur = (cur * g) % p;
    }
    let omega_angle = 2.0 * std::f64::consts::PI / (gauss_order as f64);
    let inv_sqrt_p = 1.0 / (p as f64).sqrt();
    let mut y_vals = vec![Complex::new(0.0, 0.0); p as usize];
    for a in 1..p as usize {
        let mut s = Complex::new(0.0, 0.0);
        for x in 1..p as usize {
            let chi_ang = omega_angle * ((dlog[x] % gauss_order as usize) as f64);
            let add_ang = 2.0 * std::f64::consts::PI * (((a * x) % p as usize) as f64) / (p as f64);
            s += Complex::from_polar(1.0, chi_ang + add_ang);
        }
        y_vals[a] = s * inv_sqrt_p;
    }
    let normalized_gauss_abs = y_vals[1].norm();
    let m_pow_k = (curve.trace_m as i128).pow(k as u32);
    let q_times_n_path = (q as i128) * n_path;
    let q_times_n_complete = (q as i128) * n_complete;
    let r_path = q_times_n_path - m_pow_k;
    let r_complete = q_times_n_complete - m_pow_k;
    let qf = q as f64;
    let t_inf = curve
        .trace_values
        .iter()
        .map(|&v| v.unsigned_abs() as f64)
        .fold(0.0f64, f64::max);
    let t_l2 = curve
        .trace_values
        .iter()
        .map(|&v| (v as f64) * (v as f64))
        .sum::<f64>()
        .sqrt();
    let env = (qf - 1.0)
        * qf.powf((k as f64) / 2.0)
        * t_inf.powi((k - 1) as i32)
        * t_l2;

    Some(CompleteGraphComparison {
        k,
        q: q as u64,
        n_path,
        n_complete,
        q_times_n_path,
        q_times_n_complete,
        r_path,
        r_complete,
        parseval_ratio_path: if env > 0.0 { (r_path as f64).abs() / env } else { 0.0 },
        parseval_ratio_complete: if env > 0.0 { (r_complete as f64).abs() / env } else { 0.0 },
        eval_ops_path: (k as u64) * (q as u64) * (q as u64),
        eval_ops_complete: total_tuples as u64,
        gauss_order,
        normalized_gauss_abs,
    })
}

/// Check that the Section-1 scaled Fourier step at `h = 1` matches the 1D finite Weil Fourier
/// operator `sqrt(p) * W_J` to machine precision.
pub fn fourier_step_matches_1d_weil_operator(prime: u64) -> f64 {
    let ctx = crate::alpoge_toy::field::FqContext::new(prime, 1);
    let q = ctx.q() as usize;
    let elems = ctx.all_elements();
    let chars: Vec<Complex<f64>> = elems.iter().map(|&e| ctx.additive_char(e)).collect();
    let mut mul_idx = vec![0usize; q * q];
    for (ia, &ea) in elems.iter().enumerate() {
        for (ib, &eb) in elems.iter().enumerate() {
            mul_idx[ia * q + ib] = ctx.to_index(ea.mul_mod(eb));
        }
    }
    let space = super::finite_theta::QuadraticSpaceFq::new(ctx.clone(), &[1]);
    let weil = super::finite_theta::build_weil_operators(&space, 1);
    let v: Vec<Complex<f64>> = (0..q)
        .map(|i| Complex::new(((i % 5) as f64) - 1.5, ((i % 3) as f64) * 0.5))
        .collect();
    let one = ctx.from_scalar(1);
    let fv = apply_scaled_fourier_step(&ctx, one, &v, &chars, &mul_idx);
    let scale = (q as f64).sqrt();
    let mut max_diff = 0.0f64;
    for y in 0..q {
        let mut weil_y = Complex::new(0.0, 0.0);
        for x in 0..q {
            // 1D bilinear on diag=[1] is x*y, matching apply_scaled_fourier_step at h=1
            weil_y += weil.fourier_operator[(y, x)] * v[x] * scale;
        }
        max_diff = max_diff.max((fv[y] - weil_y).norm());
    }
    max_diff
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
        for fx in CANONICAL_FIXTURES.iter() {
            let c1 = EnumeratedCurve::from_fixture(fx, fx.extension_degree);
            let k_max = if c1.field.q() <= 19 { 8 } else { 6 };
            let sweep = evaluate_path_quadric_sweep(&c1, k_max);
            for pt in &sweep {
                let tol = 1e-6_f64.max(1e-11 * (pt.q_times_n.unsigned_abs() as f64));
                assert!(
                    pt.identity_residual < tol,
                    "qN = M^k + R residual {} too large (tol {}) on {} k={}",
                    pt.identity_residual,
                    tol,
                    pt.fixture_id,
                    pt.k
                );
                assert!(pt.r_imag_residual < tol);
                assert!(
                    pt.parseval_ratio <= 1.0 + 1e-9,
                    "parseval_ratio {} > 1 on {} k={}",
                    pt.parseval_ratio,
                    pt.fixture_id,
                    pt.k
                );
                assert!((pt.q_times_n as f64 - (pt.m_pow_k as f64 + pt.r_remainder)).abs() < tol);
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

    #[test]
    fn test_complete_vs_path_and_1d_weil_fourier_bridge() {
        let fx13 = CANONICAL_FIXTURES
            .iter()
            .find(|f| f.id == "ec_p13")
            .expect("ec_p13");
        let c13 = EnumeratedCurve::from_fixture(fx13, 1);
        let cmp = compare_complete_vs_path_quadric(&c13, 3).expect("k=3 comparison");
        assert_eq!(cmp.q, 13);
        assert_eq!(cmp.gauss_order, 3);
        assert!((cmp.normalized_gauss_abs - 1.0).abs() < 1e-10);
        assert!(cmp.parseval_ratio_path <= 1.0 + 1e-9);
        assert!(cmp.eval_ops_path < cmp.eval_ops_complete);

        let weil_residual = fourier_step_matches_1d_weil_operator(13);
        assert!(weil_residual < 1e-11, "1D Weil match residual {}", weil_residual);
    }
}
