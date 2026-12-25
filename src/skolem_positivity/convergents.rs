use num_bigint::BigInt;
use num_integer::Integer;
use num_traits::{One, Signed, ToPrimitive, Zero};
use serde::{Deserialize, Serialize};

use super::bigint_angle::{signed_frac_256, BigInterval, FRAC_BITS};
use super::interval::{IntervalF64, SignTier};

/// One certified continued-fraction convergent `(p_k, q_k)` of `α = arg(λ) / (2π)`.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct ConvergentRow {
    pub k: usize,
    pub partial_quotient: u64,
    pub p: u64,
    pub q: u64,
    pub approx_error: f64,
    pub lagrange_product: f64,
}

/// One evaluated jump candidate (`q_k`, semi-convergent, or Ostrowski inhomogeneous index `m`)
/// across scales up to `10^15`.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct JumpEvaluation {
    pub m: u64,
    pub log10_m: f64,
    pub source: String,
    pub delta_lo: f64,
    pub delta_hi: f64,
    pub tan_lo: f64,
    pub tan_hi: f64,
    pub scaled_tan_lo: f64,
    pub scaled_tan_hi: f64,
    pub crit_lo: f64,
    pub crit_hi: f64,
    pub cos2_lo: f64,
    pub tier: SignTier,
}

/// Ready-to-check Lean 4 `verifyConvergentSignWitness` rational certificate extracted from
/// a certified negative jump.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct LeanConvergentCertificate {
    pub m: u64,
    pub a_rat: String,
    pub b_rat: String,
    pub c_rat: String,
    pub u_lo_rat: String,
    pub u_hi_rat: String,
    pub cos2_lo_rat: String,
    pub lean_snippet: String,
}

/// Extract exact certified continued-fraction convergents `(p_k, q_k)` of `alpha` up to
/// denominator `max_q` directly from its 256-bit `BigInterval` enclosure.
/// Halts immediately if lower and upper interval endpoints ever disagree on a partial quotient.
pub fn certified_convergents(alpha: &BigInterval, max_q: u64) -> Vec<ConvergentRow> {
    let scale = BigInt::one() << FRAC_BITS;
    let mut lo_num = alpha.lo.clone();
    let mut lo_den = scale.clone();
    let mut hi_num = alpha.hi.clone();
    let mut hi_den = scale;

    let mut p_prev2: u128 = 0;
    let mut p_prev1: u128 = 1;
    let mut q_prev2: u128 = 1;
    let mut q_prev1: u128 = 0;

    let mut rows = Vec::new();

    for k in 0usize..80 {
        if lo_den.is_zero() || hi_den.is_zero() {
            break;
        }
        let q_lo = lo_num.div_floor(&lo_den);
        let q_hi = hi_num.div_floor(&hi_den);
        if q_lo != q_hi {
            // Interval endpoints straddle an integer; stop before any uncertified quotient.
            break;
        }
        let Some(ak_u64) = q_lo.to_u64() else {
            break;
        };
        let ak = ak_u64 as u128;
        let Some(p_cur) = ak.checked_mul(p_prev1).and_then(|v| v.checked_add(p_prev2)) else {
            break;
        };
        let Some(q_cur) = ak.checked_mul(q_prev1).and_then(|v| v.checked_add(q_prev2)) else {
            break;
        };
        if q_cur > max_q as u128 {
            break;
        }

        if k >= 1 && q_cur > 0 {
            let (_nearest, delta) = signed_frac_256(q_cur as u64, alpha, &BigInterval::zero());
            let delta_iv = delta.to_interval_f64();
            let err = delta_iv.abs().midpoint();
            let lagrange = (q_cur as f64) * err;
            rows.push(ConvergentRow {
                k,
                partial_quotient: ak_u64,
                p: p_cur as u64,
                q: q_cur as u64,
                approx_error: err,
                lagrange_product: lagrange,
            });
        }

        p_prev2 = p_prev1;
        p_prev1 = p_cur;
        q_prev2 = q_prev1;
        q_prev1 = q_cur;

        let r_lo = &lo_num - &q_lo * &lo_den;
        let r_hi = &hi_num - &q_hi * &hi_den;
        if r_lo.is_zero() || r_hi.is_zero() {
            break;
        }
        // Reciprocal flips interval bounds: [1/hi, 1/lo]
        let next_lo_num = hi_den;
        let next_lo_den = r_hi;
        let next_hi_num = lo_den;
        let next_hi_den = r_lo;
        lo_num = next_lo_num;
        lo_den = next_lo_den;
        hi_num = next_hi_num;
        hi_den = next_hi_den;
    }

    rows
}

/// Generate Ostrowski inhomogeneous best-approximation jump indices for `m * α ≈ φ (mod 1)`
/// using the convergent denominator basis `(q_k)` and signed remainders `θ_k = q_k α - p_k`.
pub fn generate_jump_candidates(
    alpha: &BigInterval,
    phi: &BigInterval,
    convergents: &[ConvergentRow],
    max_n: u64,
) -> Vec<(u64, String)> {
    let mut candidates: Vec<(u64, String)> = Vec::new();
    let is_inhomog = !phi.lo.is_zero() || !phi.hi.is_zero();

    // Small direct seed indices
    for m in 1..=12u64.min(max_n) {
        candidates.push((m, "direct".to_string()));
    }

    // Convergents q_k and selected semi-convergents / low multiples
    for (idx, row) in convergents.iter().enumerate() {
        if row.q >= 1 && row.q <= max_n {
            candidates.push((row.q, format!("cf_q{}", row.k)));
        }
        if let Some(q2) = row.q.checked_mul(2) {
            if q2 <= max_n {
                candidates.push((q2, format!("cf_2q{}", row.k)));
            }
        }
        if idx > 0 {
            let prev_q = convergents[idx - 1].q;
            if let Some(semi) = prev_q.checked_add(row.q) {
                if semi <= max_n {
                    candidates.push((semi, format!("semi_q{}+q{}", row.k - 1, row.k)));
                }
            }
        }
    }

    // Inhomogeneous Ostrowski expansion of φ in basis θ_k = q_k α - p_k
    if is_inhomog && !convergents.is_empty() {
        let one = BigInt::one() << FRAC_BITS;
        let mut rem: BigInt = (&phi.lo + &phi.hi) >> 1u32;
        // Reduce rem into [0, 1)
        let floor_r = rem.div_floor(&one);
        rem -= &floor_r * &one;

        let mut partial_sum: u128 = 0;
        let mut alt_sum_neg: i128 = 0;

        for row in convergents {
            let (_k, theta_iv) = signed_frac_256(row.q, alpha, &BigInterval::zero());
            let theta: BigInt = (&theta_iv.lo + &theta_iv.hi) >> 1u32;
            if theta.is_zero() {
                break;
            }
            let abs_theta = theta.abs();
            // Greedy Ostrowski digit bounded by partial quotient + 1
            let half_abs: BigInt = &abs_theta >> 1u32;
            let digit_big = (&rem + &half_abs).div_floor(&abs_theta);
            let max_d = (row.partial_quotient as i64) + 1;
            let digit_signed = digit_big.to_i64().unwrap_or(0).clamp(-max_d, max_d);
            let digit_pos = if theta.is_positive() {
                digit_signed.max(0) as u64
            } else {
                (-digit_signed).max(0) as u64
            };

            if digit_pos > 0 {
                if let Some(next_m) = partial_sum.checked_add((digit_pos as u128) * (row.q as u128))
                {
                    if next_m <= max_n as u128 {
                        partial_sum = next_m;
                        rem -= BigInt::from(digit_pos) * &theta;
                        candidates.push((partial_sum as u64, format!("ostrowski_k{}", row.k)));
                    }
                }
            }

            // Also track signed greedy remainder step for both sides of φ
            let signed_step = (&rem).div_floor(&abs_theta).to_i64().unwrap_or(0).clamp(-max_d, max_d);
            let signed_dir = if theta.is_positive() {
                signed_step
            } else {
                -signed_step
            };
            alt_sum_neg = alt_sum_neg.saturating_add((signed_dir as i128) * (row.q as i128));
            if alt_sum_neg > 0 && (alt_sum_neg as u128) <= max_n as u128 {
                candidates.push((alt_sum_neg as u64, format!("ostrowski_signed_k{}", row.k)));
            }
            // Nearby Ostrowski offsets m ± q_k catch opposite-side approaches to 0
            if partial_sum > 0 {
                if let Some(plus_q) = partial_sum.checked_add(row.q as u128) {
                    if plus_q <= max_n as u128 {
                        candidates.push((plus_q as u64, format!("ostrowski+q{}", row.k)));
                    }
                }
                if partial_sum > row.q as u128 {
                    let minus_q = partial_sum - (row.q as u128);
                    candidates.push((minus_q as u64, format!("ostrowski-q{}", row.k)));
                }
            }
        }
    }

    // Sort by index m and deduplicate preserving first source label
    candidates.sort_by_key(|(m, _)| *m);
    let mut deduped: Vec<(u64, String)> = Vec::with_capacity(candidates.len());
    for (m, src) in candidates {
        if m == 0 || m > max_n {
            continue;
        }
        if deduped.last().map(|(pm, _)| *pm) == Some(m) {
            continue;
        }
        deduped.push((m, src));
    }
    deduped
}

/// Evaluate a candidate jump index `m` using 256-bit `BigInt` range reduction followed by
/// certified `IntervalF64` half-angle evaluation.
pub fn evaluate_jump_certified(
    m: u64,
    source: String,
    alpha: &BigInterval,
    phi: &BigInterval,
    a_coeff: f64,
    b_coeff: f64,
    c_coeff: f64,
) -> JumpEvaluation {
    let (_k, delta_big) = signed_frac_256(m, alpha, phi);
    let delta_iv = delta_big.to_interval_f64();
    let pi_iv = IntervalF64::pi();
    let half_angle = pi_iv.mul(delta_iv); // θ_m / 2 = π * δ_m ∈ (-π/2, π/2]

    let lin_iv = IntervalF64::point(a_coeff)
        .mul(IntervalF64::point(m as f64))
        .add(IntervalF64::point(c_coeff));
    let b_iv = IntervalF64::point(b_coeff);

    let cos_iv = half_angle.cos_half_pi();
    let cos2_iv = cos_iv.sq();

    if let Some(tan_iv) = half_angle.tan_half_pi() {
        let q_iv = lin_iv.mul(tan_iv.sq()).add(b_iv.mul(tan_iv));
        let crit_iv = IntervalF64::point(2.0).mul(cos2_iv).mul(q_iv);
        let scaled_tan = lin_iv
            .div(IntervalF64::point(a_coeff))
            .unwrap_or(IntervalF64::point(m as f64))
            .mul(tan_iv);
        let tier = crit_iv.classify_sign();
        JumpEvaluation {
            m,
            log10_m: (m as f64).log10(),
            source,
            delta_lo: delta_iv.lo,
            delta_hi: delta_iv.hi,
            tan_lo: tan_iv.lo,
            tan_hi: tan_iv.hi,
            scaled_tan_lo: scaled_tan.lo,
            scaled_tan_hi: scaled_tan.hi,
            crit_lo: crit_iv.lo,
            crit_hi: crit_iv.hi,
            cos2_lo: cos2_iv.lo,
            tier,
        }
    } else {
        // Near θ_m/2 = ±π/2, 1 - cos θ_m ≈ 2 so (A m + C)(1 - cos θ) + B sin θ ≈ 2(A m + C) > 0
        let sin_half = half_angle.sin_half_pi();
        let one_minus_cos = IntervalF64::point(2.0).mul(sin_half.sq());
        let sin_theta = IntervalF64::point(2.0).mul(sin_half).mul(cos_iv);
        let crit_iv = lin_iv.mul(one_minus_cos).add(b_iv.mul(sin_theta));
        let tier = crit_iv.classify_sign();
        JumpEvaluation {
            m,
            log10_m: (m as f64).log10(),
            source,
            delta_lo: delta_iv.lo,
            delta_hi: delta_iv.hi,
            tan_lo: f64::NAN,
            tan_hi: f64::NAN,
            scaled_tan_lo: f64::NAN,
            scaled_tan_hi: f64::NAN,
            crit_lo: crit_iv.lo,
            crit_hi: crit_iv.hi,
            cos2_lo: cos2_iv.lo,
            tier,
        }
    }
}

fn format_dyadic_rat(num: i128, scale_pow10: u128) -> String {
    format!("({num} / {scale_pow10})")
}

fn format_param_rat(x: f64) -> String {
    let scaled = (x * 1000.0).round() as i64;
    if scaled % 1000 == 0 {
        let val = scaled / 1000;
        if val < 0 {
            format!("({val})")
        } else {
            format!("{val}")
        }
    } else {
        format!("({scaled} / 1000)")
    }
}

/// Exact integer verification that the quantized rational certificate parameters strictly satisfy
/// `SkolemPositivityToy.verifyConvergentSignWitness` (with `tail_bound = 0`):
/// `A > 0`, `A*m + C > 0`, `cos2_lo > 0`, `u_lo <= u_hi`, and `(A*m + C)*u^2 + B*u < 0`
/// at both `u = u_lo` and `u = u_hi`.
fn exact_rat_cert_holds(
    a_num: i64,
    b_num: i64,
    c_num: i64,
    m: u64,
    u_lo_num: i128,
    u_hi_num: i128,
    u_scale: u128,
    cos2_num: i128,
) -> bool {
    if a_num <= 0 || cos2_num <= 0 || u_lo_num > u_hi_num {
        return false;
    }
    let lin = BigInt::from(a_num) * BigInt::from(m) + BigInt::from(c_num);
    if !lin.is_positive() {
        return false;
    }
    let b_big = BigInt::from(b_num);
    let scale_big = BigInt::from(u_scale);
    let eval_num = |u_num: i128| -> BigInt {
        let u_big = BigInt::from(u_num);
        &lin * &u_big * &u_big + &b_big * &u_big * &scale_big
    };
    eval_num(u_lo_num).is_negative() && eval_num(u_hi_num).is_negative()
}

/// Build an exportable Lean 4 `verifyConvergentSignWitness` theorem snippet for a certified
/// negative jump evaluation.
pub fn build_lean_certificate(
    jump: &JumpEvaluation,
    a_coeff: f64,
    b_coeff: f64,
    c_coeff: f64,
) -> Option<LeanConvergentCertificate> {
    if jump.tier != SignTier::CertifiedNegative
        || !jump.tan_lo.is_finite()
        || !jump.tan_hi.is_finite()
        || jump.cos2_lo <= 0.0
    {
        return None;
    }
    let a_num = (a_coeff * 1000.0).round() as i64;
    let b_num = (b_coeff * 1000.0).round() as i64;
    let c_num = (c_coeff * 1000.0).round() as i64;

    // Pick a cos2_lo rational floor strictly > 0
    let (cos2_num, cos2_scale) = {
        let n4 = (jump.cos2_lo * 10_000.0).floor() as i128;
        if n4 > 0 {
            (n4, 10_000u128)
        } else {
            let n6 = (jump.cos2_lo * 1_000_000.0).floor() as i128;
            if n6 > 0 {
                (n6, 1_000_000u128)
            } else {
                return None;
            }
        }
    };

    // Choose a decimal denominator large enough to resolve [tan_lo, tan_hi] without collapsing,
    // refining by 10^3 up to twice if rounding blurs a tight boundary.
    let base_scale: u128 = if jump.m <= 1_000 {
        1_000_000
    } else if jump.m <= 1_000_000_000 {
        1_000_000_000_000
    } else {
        1_000_000_000_000_000_000
    };
    let candidate_scales = [
        base_scale,
        base_scale.saturating_mul(1_000),
        base_scale.saturating_mul(1_000_000),
    ];

    let mut chosen: Option<(i128, i128, u128)> = None;
    for scale in candidate_scales {
        let s = scale as f64;
        if !s.is_finite()
            || jump.tan_lo.abs() * s > 1e15
            || jump.tan_hi.abs() * s > 1e15
        {
            continue;
        }
        let u_lo_num = (jump.tan_lo * s).floor() as i128;
        let u_hi_num = (jump.tan_hi * s).ceil() as i128;
        if exact_rat_cert_holds(
            a_num, b_num, c_num, jump.m, u_lo_num, u_hi_num, scale, cos2_num,
        ) {
            chosen = Some((u_lo_num, u_hi_num, scale));
            break;
        }
    }
    let (u_lo_num, u_hi_num, scale) = chosen?;

    let a_rat = format_param_rat(a_coeff);
    let b_rat = format_param_rat(b_coeff);
    let c_rat = format_param_rat(c_coeff);
    let u_lo_rat = format_dyadic_rat(u_lo_num, scale);
    let u_hi_rat = format_dyadic_rat(u_hi_num, scale);
    let cos2_lo_rat = format_dyadic_rat(cos2_num, cos2_scale);

    let lean_snippet = format!(
        "theorem order6_sign_flip_m_{m} :\n    SkolemPositivityToy.verifyConvergentSignWitness\n      {a_rat} {b_rat} {c_rat} {u_lo_rat} {u_hi_rat} {cos2_lo_rat} 0 {m} = true := by\n  unfold SkolemPositivityToy.verifyConvergentSignWitness\n  norm_num",
        m = jump.m
    );

    Some(LeanConvergentCertificate {
        m: jump.m,
        a_rat,
        b_rat,
        c_rat,
        u_lo_rat,
        u_hi_rat,
        cos2_lo_rat,
        lean_snippet,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::skolem_positivity::bigint_angle::{alpha_gaussian_256, phi_gaussian_256};

    #[test]
    fn format_param_rat_parenthesizes_negatives() {
        assert_eq!(format_param_rat(1.0), "1");
        assert_eq!(format_param_rat(0.0), "0");
        assert_eq!(format_param_rat(-6.0), "(-6)");
        assert_eq!(format_param_rat(-7.0), "(-7)");
        assert_eq!(format_param_rat(-2.0), "(-2)");
        assert_eq!(format_param_rat(-4.5), "(-4500 / 1000)");
        assert_eq!(format_param_rat(1.2), "(1200 / 1000)");
    }

    #[test]
    fn convergents_and_certified_negative_jumps_up_to_1e15() {
        let alpha = alpha_gaussian_256(2, 1);
        let phi = BigInterval::zero();
        let convs = certified_convergents(&alpha, 1_000_000_000_000_000);
        assert!(convs.len() >= 15, "expected deep CF convergents up to 1e15");
        assert!(convs.last().unwrap().q > 1_000_000_000);

        let cands = generate_jump_candidates(&alpha, &phi, &convs, 1_000_000_000_000_000);
        let evals: Vec<JumpEvaluation> = cands
            .into_iter()
            .map(|(m, src)| evaluate_jump_certified(m, src, &alpha, &phi, 1.0, -6.0, 0.0))
            .collect();
        let negs: Vec<&JumpEvaluation> = evals
            .iter()
            .filter(|e| e.tier == SignTier::CertifiedNegative)
            .collect();
        assert!(!negs.is_empty(), "expected certified negative jumps at |B|/A = 6");
        let cert = build_lean_certificate(negs[0], 1.0, -6.0, 0.0).expect("valid lean cert");
        assert_eq!(cert.b_rat, "(-6)");
        assert!(cert.lean_snippet.contains("1 (-6) 0"));
    }

    #[test]
    fn ostrowski_inhomogeneous_finds_deep_hits() {
        let alpha = alpha_gaussian_256(5, 2);
        let phi = phi_gaussian_256(3, 2);
        let convs = certified_convergents(&alpha, 1_000_000_000_000_000);
        let cands = generate_jump_candidates(&alpha, &phi, &convs, 1_000_000_000_000_000);
        assert!(
            cands.iter().any(|(_, s)| s.starts_with("ostrowski")),
            "expected Ostrowski inhomogeneous candidates"
        );
    }
}
