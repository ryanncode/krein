use num_bigint::BigInt;
use num_traits::{One, Signed, ToPrimitive, Zero};
use serde::{Deserialize, Serialize};

/// One exact integer term summary from the `n <= exact_limit` `BigInt` sweep.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct ExactTermRow {
    pub n: usize,
    pub sign: i8,
    pub log10_abs: f64,
    pub exact_preview: String,
}

/// Summary of the exact `BigInt` order-6 scan up to `exact_limit`.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct ExactSweepSummary {
    pub limit: usize,
    pub rho: i64,
    pub coeffs: [String; 6],
    pub first_negative_n: Option<usize>,
    pub negative_count: usize,
    pub zero_count: usize,
    pub positive_count: usize,
    pub companion_verified_n: usize,
    pub companion_matches_exact: bool,
    pub sample_rows: Vec<ExactTermRow>,
}

/// Exact monic order-6 integer recurrence coefficients `[c0, c1, c2, c3, c4, c5]` for
/// `P_{a,b}(X) = (X - ρ)^2 * (X^2 - 2(a^2 - b^2)X + ρ^2)^2` matching
/// `SkolemPositivityToy/GaussianFamily.lean`'s `order6Coeffs` verbatim.
pub fn order6_coeffs_bigint(a: i64, b: i64) -> [BigInt; 6] {
    let ba = BigInt::from(a);
    let bb = BigInt::from(b);
    let rho = &ba * &ba + &bb * &bb;
    let tau = BigInt::from(2i64) * (&ba * &ba - &bb * &bb);
    let rho2 = &rho * &rho;
    let rho3 = &rho2 * &rho;
    let rho4 = &rho2 * &rho2;
    let rho6 = &rho4 * &rho2;
    let tau2 = &tau * &tau;

    let c5 = BigInt::from(2i64) * &rho + BigInt::from(2i64) * &tau;
    let c4 = -(&tau2 + BigInt::from(4i64) * &rho * &tau + BigInt::from(3i64) * &rho2);
    let c3 = BigInt::from(2i64) * &rho * (&tau2 + BigInt::from(2i64) * &rho2)
        + BigInt::from(4i64) * &tau * &rho2;
    let c2 = -(&rho2 * (&tau2 + BigInt::from(3i64) * &rho2) + BigInt::from(4i64) * &rho3 * &tau);
    let c1 = BigInt::from(2i64) * &rho4 * (&rho + &tau);
    let c0 = -&rho6;

    [c0, c1, c2, c3, c4, c5]
}

/// Compute exact integer critical sequence terms `0..=limit` for Gaussian-prime triple `(a, b)`,
/// optional phase triple `(u_z, v_z)` (`z = (u_z + v_z i)^2 / (u_z^2 + v_z^2)`), and integer
/// scaled weights `(a_int, b_int, c_int)`:
/// `u_m = (a_int * m + c_int) * (ρ_z * ρ^m - Re(λ^m * z̄_int)) + b_int * Im(λ^m * z̄_int)`.
pub fn exact_gaussian_critical_terms(
    a: i64,
    b: i64,
    u_z: i64,
    v_z: i64,
    a_int: i64,
    b_int: i64,
    c_int: i64,
    limit: usize,
) -> Vec<BigInt> {
    let ba = BigInt::from(a);
    let bb = BigInt::from(b);
    let rho = &ba * &ba + &bb * &bb;
    let lam_re = &ba * &ba - &bb * &bb;
    let lam_im = BigInt::from(2i64) * &ba * &bb;

    let bu = BigInt::from(u_z);
    let bv = BigInt::from(v_z);
    let rho_z = &bu * &bu + &bv * &bv;
    // z_int = (u_z + v_z i)^2 = (u^2 - v^2) + i*(2uv); conjugate z̄_int = (u^2 - v^2, -2uv)
    let zbar_re = &bu * &bu - &bv * &bv;
    let zbar_im = -(BigInt::from(2i64) * &bu * &bv);

    let mut out = Vec::with_capacity(limit + 1);
    let mut rho_pow = BigInt::one();
    let mut cur_re = BigInt::one();
    let mut cur_im = BigInt::zero();

    for m in 0..=limit {
        // λ^m * z̄_int
        let rot_re = &cur_re * &zbar_re - &cur_im * &zbar_im;
        let rot_im = &cur_re * &zbar_im + &cur_im * &zbar_re;
        let lin = BigInt::from(a_int) * BigInt::from(m as i64) + BigInt::from(c_int);
        let term = lin * (&rho_z * &rho_pow - &rot_re) + BigInt::from(b_int) * &rot_im;
        out.push(term);

        if m < limit {
            rho_pow *= &rho;
            let next_re = &cur_re * &lam_re - &cur_im * &lam_im;
            let next_im = &cur_re * &lam_im + &cur_im * &lam_re;
            cur_re = next_re;
            cur_im = next_im;
        }
    }
    out
}

type Mat6 = [[BigInt; 6]; 6];

fn mat6_id() -> Mat6 {
    std::array::from_fn(|i| {
        std::array::from_fn(|j| if i == j { BigInt::one() } else { BigInt::zero() })
    })
}

fn mat6_mul(a: &Mat6, b: &Mat6) -> Mat6 {
    std::array::from_fn(|i| {
        std::array::from_fn(|j| {
            let mut acc = BigInt::zero();
            for k in 0..6 {
                acc += &a[i][k] * &b[k][j];
            }
            acc
        })
    })
}

fn mat6_pow(mut base: Mat6, mut exp: u64) -> Mat6 {
    let mut acc = mat6_id();
    while exp > 0 {
        if exp & 1 == 1 {
            acc = mat6_mul(&acc, &base);
        }
        exp >>= 1;
        if exp > 0 {
            base = mat6_mul(&base, &base);
        }
    }
    acc
}

/// Evaluate the `m`-th term of an order-6 linear recurrence in `O(log m)` `BigInt` matrix
/// multiplications via the companion matrix.
pub fn eval_order6_companion_bigint(coeffs: &[BigInt; 6], init: &[BigInt; 6], m: u64) -> BigInt {
    if (m as usize) < 6 {
        return init[m as usize].clone();
    }
    let comp: Mat6 = std::array::from_fn(|i| {
        std::array::from_fn(|j| {
            if i < 5 {
                if j == i + 1 {
                    BigInt::one()
                } else {
                    BigInt::zero()
                }
            } else {
                coeffs[j].clone()
            }
        })
    });
    let mp = mat6_pow(comp, m);
    let mut acc = BigInt::zero();
    for k in 0..6 {
        acc += &mp[0][k] * &init[k];
    }
    acc
}

fn bigint_log10_abs(v: &BigInt) -> f64 {
    if v.is_zero() {
        return 0.0;
    }
    let bits = v.bits();
    if bits <= 1000 {
        v.abs().to_f64().unwrap_or(1.0).log10()
    } else {
        let shift = bits - 53;
        let top = (v.abs() >> shift).to_f64().unwrap_or(1.0);
        top.log10() + (shift as f64) * std::f64::consts::LOG10_2
    }
}

fn preview_bigint(v: &BigInt) -> String {
    let s = v.to_string();
    if s.len() <= 24 {
        s
    } else {
        format!("{}…{} ({}d)", &s[..10], &s[s.len() - 6..], s.trim_start_matches('-').len())
    }
}

/// Run the exact `BigInt` sweep up to `limit` (clamped to `2,000`) and spot-verify companion-matrix
/// agreement against the closed-form Gaussian sequence.
pub fn run_exact_sweep(
    a: i64,
    b: i64,
    u_z: i64,
    v_z: i64,
    a_int: i64,
    b_int: i64,
    c_int: i64,
    limit: usize,
) -> ExactSweepSummary {
    let limit = limit.clamp(12, 2000);
    let coeffs = order6_coeffs_bigint(a, b);
    let terms = exact_gaussian_critical_terms(a, b, u_z, v_z, a_int, b_int, c_int, limit);

    let mut first_negative_n = None;
    let mut negative_count = 0usize;
    let mut zero_count = 0usize;
    let mut positive_count = 0usize;

    for (n, t) in terms.iter().enumerate() {
        if t.is_negative() {
            negative_count += 1;
            if first_negative_n.is_none() {
                first_negative_n = Some(n);
            }
        } else if t.is_zero() {
            zero_count += 1;
        } else {
            positive_count += 1;
        }
    }

    let init: [BigInt; 6] = std::array::from_fn(|i| terms[i].clone());
    let check_n = limit.min(80);
    let comp_val = eval_order6_companion_bigint(&coeffs, &init, check_n as u64);
    let companion_matches_exact = comp_val == terms[check_n];

    // Keep compact sample rows (all negatives up to 40 + evenly spaced context rows up to 80 total)
    let mut keep_indices: Vec<usize> = (0..=limit.min(30)).collect();
    for (n, t) in terms.iter().enumerate() {
        if t.is_negative() && keep_indices.len() < 90 {
            keep_indices.push(n);
        }
    }
    let step = (limit / 40).max(1);
    let mut idx = 0;
    while idx <= limit {
        keep_indices.push(idx);
        idx += step;
    }
    keep_indices.push(limit);
    keep_indices.sort_unstable();
    keep_indices.dedup();

    let sample_rows = keep_indices
        .into_iter()
        .map(|n| {
            let t = &terms[n];
            let sign = if t.is_negative() {
                -1
            } else if t.is_zero() {
                0
            } else {
                1
            };
            ExactTermRow {
                n,
                sign,
                log10_abs: bigint_log10_abs(t),
                exact_preview: preview_bigint(t),
            }
        })
        .collect();

    ExactSweepSummary {
        limit,
        rho: a * a + b * b,
        coeffs: std::array::from_fn(|i| coeffs[i].to_string()),
        first_negative_n,
        negative_count,
        zero_count,
        positive_count,
        companion_verified_n: check_n,
        companion_matches_exact,
        sample_rows,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn companion_matrix_matches_exact_gaussian_sequence() {
        let coeffs = order6_coeffs_bigint(2, 1);
        let terms = exact_gaussian_critical_terms(2, 1, 1, 0, 1, -6, 0, 60);
        let init: [BigInt; 6] = std::array::from_fn(|i| terms[i].clone());
        assert_eq!(terms[1], BigInt::from(-22));
        for &m in &[0usize, 5, 6, 12, 25, 60] {
            assert_eq!(
                eval_order6_companion_bigint(&coeffs, &init, m as u64),
                terms[m],
                "companion mismatch at m={m}"
            );
        }
    }

    #[test]
    fn inhomogeneous_phase_satisfies_same_order6_recurrence() {
        let coeffs = order6_coeffs_bigint(5, 2);
        let terms = exact_gaussian_critical_terms(5, 2, 3, 2, 10, -45, 20, 40);
        let init: [BigInt; 6] = std::array::from_fn(|i| terms[i].clone());
        assert_eq!(
            eval_order6_companion_bigint(&coeffs, &init, 40),
            terms[40],
            "inhomogeneous phase must satisfy P_{{5,2}}"
        );
    }
}
