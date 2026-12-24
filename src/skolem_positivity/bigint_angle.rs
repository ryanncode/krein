use num_bigint::BigInt;
use num_integer::Integer;
use num_traits::{One, Signed, ToPrimitive, Zero};

use super::interval::IntervalF64;

/// Binary fixed-point fractional precision (`2^256 ≈ 1.15 × 10^77`).
/// Guarantees > 190 bits of residual precision even after `m * α mod 1` at `m = 10^15`.
pub const FRAC_BITS: u32 = 256;

/// Closed fixed-point interval `[lo / 2^FRAC_BITS, hi / 2^FRAC_BITS]`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct BigInterval {
    pub lo: BigInt,
    pub hi: BigInt,
}

fn scale_one() -> BigInt {
    BigInt::one() << FRAC_BITS
}

fn floor_div(a: &BigInt, b: &BigInt) -> BigInt {
    assert!(b.is_positive());
    a.div_floor(b)
}

fn ceil_div(a: &BigInt, b: &BigInt) -> BigInt {
    assert!(b.is_positive());
    let (q, r) = a.div_rem(b);
    if r.is_zero() {
        q
    } else if a.is_positive() {
        q + BigInt::one()
    } else {
        q
    }
}

impl BigInterval {
    pub fn from_int(n: i64) -> Self {
        let v = BigInt::from(n) << FRAC_BITS;
        Self { lo: v.clone(), hi: v }
    }

    pub fn zero() -> Self {
        Self {
            lo: BigInt::zero(),
            hi: BigInt::zero(),
        }
    }

    pub fn add(&self, rhs: &Self) -> Self {
        Self {
            lo: &self.lo + &rhs.lo,
            hi: &self.hi + &rhs.hi,
        }
    }

    pub fn sub(&self, rhs: &Self) -> Self {
        Self {
            lo: &self.lo - &rhs.hi,
            hi: &self.hi - &rhs.lo,
        }
    }

    pub fn scale_u64(&self, k: u64) -> Self {
        let bk = BigInt::from(k);
        Self {
            lo: &self.lo * &bk,
            hi: &self.hi * &bk,
        }
    }

    pub fn scale_i64(&self, k: i64) -> Self {
        let bk = BigInt::from(k);
        if k >= 0 {
            Self {
                lo: &self.lo * &bk,
                hi: &self.hi * &bk,
            }
        } else {
            Self {
                lo: &self.hi * &bk,
                hi: &self.lo * &bk,
            }
        }
    }

    /// Certified fixed-point division `self / rhs` assuming `rhs.lo > 0`.
    pub fn div_pos(&self, rhs: &Self) -> Self {
        assert!(rhs.lo.is_positive(), "div_pos requires strictly positive divisor");
        let s_lo = &self.lo << FRAC_BITS;
        let s_hi = &self.hi << FRAC_BITS;
        let lo = if self.lo.is_negative() {
            floor_div(&s_lo, &rhs.lo)
        } else {
            floor_div(&s_lo, &rhs.hi)
        };
        let hi = if self.hi.is_negative() {
            ceil_div(&s_hi, &rhs.hi)
        } else {
            ceil_div(&s_hi, &rhs.lo)
        };
        Self { lo, hi }
    }

    /// Convert a small fixed-point `BigInterval` (with `|val| <= 2^20`) safely into `IntervalF64`.
    pub fn to_interval_f64(&self) -> IntervalF64 {
        // Shift down to 64 fractional bits (preserving ~64 bits > f64's 53 bits, with safe floor/ceil)
        let shift = FRAC_BITS - 64;
        let mask = (BigInt::one() << shift) - BigInt::one();
        let lo_q: BigInt = &self.lo >> shift;
        let hi_q: BigInt = if (&self.hi & &mask).is_zero() {
            &self.hi >> shift
        } else {
            (&self.hi >> shift) + BigInt::one()
        };
        let inv2_64 = (-64i32).exp2_f64();
        let lo_f = (lo_q.to_f64().unwrap_or(f64::NEG_INFINITY) * inv2_64).next_down();
        let hi_f = (hi_q.to_f64().unwrap_or(f64::INFINITY) * inv2_64).next_up();
        IntervalF64::from_bounds(lo_f, hi_f)
    }

    /// Format the midpoint of this fixed-point interval to `digits` decimal places.
    pub fn to_decimal_string(&self, digits: usize) -> String {
        let mid: BigInt = (&self.lo + &self.hi) >> 1u32;
        let neg = mid.is_negative();
        let abs_mid = mid.abs();
        let int_part = &abs_mid >> FRAC_BITS;
        let frac_part = abs_mid - (&int_part << FRAC_BITS);
        let ten_pow = BigInt::from(10u32).pow(digits as u32);
        let frac_dec = (&frac_part * &ten_pow) >> FRAC_BITS;
        let sign = if neg { "-" } else { "" };
        format!("{sign}{int_part}.{frac_dec:0digits$}")
    }
}

trait Exp2F64 {
    fn exp2_f64(self) -> f64;
}
impl Exp2F64 for i32 {
    fn exp2_f64(self) -> f64 {
        (self as f64).exp2()
    }
}

/// Certified 256-bit `atan(p / q)` for `|p| <= q` and `|p/q| <= 1/2` via alternating Taylor series.
fn atan_small_rational(p: i64, q: i64) -> BigInterval {
    assert!(q > 0 && p.abs() * 2 <= q, "atan_small_rational requires |p/q| <= 1/2");
    if p == 0 {
        return BigInterval::zero();
    }
    let neg = p < 0;
    let bp = BigInt::from(p.unsigned_abs());
    let bq = BigInt::from(q as u64);
    let p2 = &bp * &bp;
    let q2 = &bq * &bq;

    // Maintain exact numerator/denominator for x^(2j+1) * 2^FRAC_BITS
    // Term j: (-1)^j * (bp^(2j+1) * 2^FRAC_BITS) / ((2j+1) * bq^(2j+1))
    let mut sum_lo = BigInt::zero();
    let mut sum_hi = BigInt::zero();
    let mut num = &bp << FRAC_BITS;
    let mut den = bq.clone();

    for j in 0u64..400 {
        let d_term = &den * BigInt::from(2 * j + 1);
        let t_lo = floor_div(&num, &d_term);
        let t_hi = ceil_div(&num, &d_term);
        if t_hi.is_zero() {
            // Alternating series remainder is bounded by the next term (< 1 ULP).
            if j % 2 == 0 {
                sum_hi += BigInt::one();
            } else {
                sum_lo -= BigInt::one();
            }
            break;
        }
        if j % 2 == 0 {
            sum_lo += &t_lo;
            sum_hi += &t_hi;
        } else {
            sum_lo -= &t_hi;
            sum_hi -= &t_lo;
        }
        num *= &p2;
        den *= &q2;
    }

    let iv = BigInterval {
        lo: sum_lo,
        hi: sum_hi,
    };
    if neg {
        iv.scale_i64(-1)
    } else {
        iv
    }
}

/// Certified 256-bit `π = 16 * atan(1/5) - 4 * atan(1/239)` via Machin's formula.
pub fn pi_256() -> BigInterval {
    let a5 = atan_small_rational(1, 5);
    let a239 = atan_small_rational(1, 239);
    a5.scale_i64(16).sub(&a239.scale_i64(4))
}

/// Certified 256-bit `atan(p / q)` for any integers `p >= 0, q > 0`.
pub fn atan_pos_rational(p: i64, q: i64) -> BigInterval {
    assert!(p >= 0 && q > 0);
    if p == 0 {
        return BigInterval::zero();
    }
    if p > q {
        let pi = pi_256();
        let half_pi = BigInterval {
            lo: &pi.lo >> 1,
            hi: (&pi.hi + BigInt::one()) >> 1,
        };
        return half_pi.sub(&atan_pos_rational(q, p));
    }
    if p * 4 <= q {
        atan_small_rational(p, q)
    } else {
        // Exact tangent addition: atan(p/q) = atan(1/2) + atan((2p - q) / (2q + p))
        // For 1/4 < p/q <= 1, |(2p - q) / (2q + p)| <= 1/3 < 1/2.
        let base = atan_small_rational(1, 2);
        let rem = atan_small_rational(2 * p - q, 2 * q + p);
        base.add(&rem)
    }
}

/// Certified 256-bit `α = arg((a + b i)^2) / (2π) = atan(b / a) / π ∈ (0, 1/2)`
/// for positive Gaussian triple parameters `a > 0, b > 0`.
pub fn alpha_gaussian_256(a: i64, b: i64) -> BigInterval {
    assert!(a > 0 && b > 0, "Gaussian triple requires a > 0 and b > 0");
    let ang = atan_pos_rational(b, a);
    let pi = pi_256();
    ang.div_pos(&pi)
}

/// Certified 256-bit phase `φ = arg((u + v i)^2) / (2π) = atan(v / u) / π ∈ [0, 1/2)`
/// (returns `0` when `v == 0`).
pub fn phi_gaussian_256(u: i64, v: i64) -> BigInterval {
    assert!(u > 0 && v >= 0, "Phase triple requires u > 0 and v >= 0");
    if v == 0 {
        return BigInterval::zero();
    }
    let ang = atan_pos_rational(v, u);
    let pi = pi_256();
    ang.div_pos(&pi)
}

/// Lossless 256-bit range reduction computing `δ_m = (m * α - φ) - nearest_int(m * α - φ)`
/// in `(-1/2, 1/2]` plus the integer nearest multiple `k`.
/// Zero catastrophic cancellation even at `m = 10^15`.
pub fn signed_frac_256(m: u64, alpha: &BigInterval, phi: &BigInterval) -> (BigInt, BigInterval) {
    let raw = alpha.scale_u64(m).sub(phi);
    let one = scale_one();
    let half: BigInt = &one >> 1u32;
    // Nearest integer to midpoint: floor(mid + 1/2)
    let mid: BigInt = (&raw.lo + &raw.hi) >> 1u32;
    let k = floor_div(&(&mid + &half), &one);
    let shift = &k << FRAC_BITS;
    let reduced = BigInterval {
        lo: &raw.lo - &shift,
        hi: &raw.hi - &shift,
    };
    (k, reduced)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pi_and_alpha_match_high_precision() {
        let pi = pi_256();
        let s = pi.to_decimal_string(20);
        assert!(
            s.starts_with("3.1415926535897932384"),
            "unexpected pi_256: {s}"
        );
        // (a, b) = (2, 1) => alpha = atan(1/2) / pi ≈ 0.14758361765043327417...
        let alpha = alpha_gaussian_256(2, 1);
        let a_dec = alpha.to_decimal_string(18);
        assert!(
            a_dec.starts_with("0.14758361765043327"),
            "unexpected alpha(2,1): {a_dec}"
        );
        assert!(alpha.hi - alpha.lo < BigInt::from(1000u64));
    }

    #[test]
    fn signed_frac_preserves_precision_at_1e15() {
        let alpha = alpha_gaussian_256(2, 1);
        let phi = BigInterval::zero();
        let (_k, delta) = signed_frac_256(1_000_000_000_000_000, &alpha, &phi);
        let iv = delta.to_interval_f64();
        assert!(iv.lo >= -0.5001 && iv.hi <= 0.5001);
        assert!(iv.width() < 1e-15, "width too large at 1e15: {:?}", iv);
    }
}
