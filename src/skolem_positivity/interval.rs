use serde::{Deserialize, Serialize};

/// Three-tier rigorous interval sign classification for critical-wall evaluation.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SignTier {
    CertifiedNegative,
    CertifiedPositive,
    UnresolvedBracket,
}

/// Portable `wasm32`-safe IEEE-754 closed interval `[lo, hi]` using stabilized
/// `f64::next_up` / `f64::next_down` (zero reliance on x86 SIMD or `fesetround`).
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct IntervalF64 {
    pub lo: f64,
    pub hi: f64,
}

impl IntervalF64 {
    pub fn point(x: f64) -> Self {
        assert!(x.is_finite(), "IntervalF64 requires finite endpoints");
        Self { lo: x, hi: x }
    }

    pub fn from_bounds(lo: f64, hi: f64) -> Self {
        assert!(lo.is_finite() && hi.is_finite(), "IntervalF64 requires finite endpoints");
        if lo <= hi {
            Self { lo, hi }
        } else {
            Self { lo: hi, hi: lo }
        }
    }

    /// Certified enclosure of `π` (`3.141592653589793 < π < 3.1415926535897936`).
    pub fn pi() -> Self {
        Self {
            lo: 3.141592653589793_f64,
            hi: 3.141592653589793_f64.next_up(),
        }
    }

    pub fn width(self) -> f64 {
        (self.hi - self.lo).max(0.0)
    }

    pub fn midpoint(self) -> f64 {
        0.5 * (self.lo + self.hi)
    }

    pub fn classify_sign(self) -> SignTier {
        if self.hi < 0.0 {
            SignTier::CertifiedNegative
        } else if self.lo > 0.0 {
            SignTier::CertifiedPositive
        } else {
            SignTier::UnresolvedBracket
        }
    }

    pub fn neg(self) -> Self {
        Self {
            lo: -self.hi,
            hi: -self.lo,
        }
    }

    pub fn abs(self) -> Self {
        if self.lo >= 0.0 {
            self
        } else if self.hi <= 0.0 {
            self.neg()
        } else {
            Self {
                lo: 0.0,
                hi: self.lo.abs().max(self.hi.abs()),
            }
        }
    }

    pub fn add(self, rhs: Self) -> Self {
        Self {
            lo: (self.lo + rhs.lo).next_down(),
            hi: (self.hi + rhs.hi).next_up(),
        }
    }

    pub fn sub(self, rhs: Self) -> Self {
        Self {
            lo: (self.lo - rhs.hi).next_down(),
            hi: (self.hi - rhs.lo).next_up(),
        }
    }

    pub fn mul(self, rhs: Self) -> Self {
        let p1 = self.lo * rhs.lo;
        let p2 = self.lo * rhs.hi;
        let p3 = self.hi * rhs.lo;
        let p4 = self.hi * rhs.hi;
        let min_v = p1.min(p2).min(p3).min(p4);
        let max_v = p1.max(p2).max(p3).max(p4);
        Self {
            lo: min_v.next_down(),
            hi: max_v.next_up(),
        }
    }

    pub fn sq(self) -> Self {
        if self.lo >= 0.0 {
            Self {
                lo: (self.lo * self.lo).next_down().max(0.0),
                hi: (self.hi * self.hi).next_up(),
            }
        } else if self.hi <= 0.0 {
            Self {
                lo: (self.hi * self.hi).next_down().max(0.0),
                hi: (self.lo * self.lo).next_up(),
            }
        } else {
            let m = self.lo.abs().max(self.hi.abs());
            Self {
                lo: 0.0,
                hi: (m * m).next_up(),
            }
        }
    }

    /// Certified interval division; returns `None` when `0 ∈ [rhs.lo, rhs.hi]`.
    pub fn div(self, rhs: Self) -> Option<Self> {
        if rhs.lo <= 0.0 && rhs.hi >= 0.0 {
            return None;
        }
        let inv = Self {
            lo: (1.0 / rhs.hi).next_down(),
            hi: (1.0 / rhs.lo).next_up(),
        };
        Some(self.mul(inv))
    }

    /// Certified enclosure of `sin(x)` for a scalar `x` with `|x| <= π/2`, evaluated via
    /// degree-19 Taylor polynomial in `IntervalF64` plus explicit Lagrange remainder `|x|^21 / 21!`.
    fn sin_point_half_pi(x: f64) -> Self {
        let ax = x.abs();
        let xi = Self::point(x);
        let x2 = xi.sq();
        // sin(x) = x * (1 - x^2/3! + x^4/5! - ... - x^18/19!)
        // Remainder <= |x|^21 / 21! < 2.6e-16 for |x| <= pi/2.
        const FACT_DEN: [f64; 10] = [
            1.0,
            -6.0,
            120.0,
            -5040.0,
            362880.0,
            -39916800.0,
            6227020800.0,
            -1307674368000.0,
            355687428096000.0,
            -121645100408832000.0,
        ];
        let mut acc = Self::point(0.0);
        for &den in FACT_DEN.iter().rev() {
            let coeff = Self::point(1.0).div(Self::point(den)).unwrap();
            acc = acc.mul(x2).add(coeff);
        }
        let poly = xi.mul(acc);
        // 21! = 51090942171709440000
        let rem = (ax.powi(21) / 5.109_094_217_170_944e19_f64).next_up();
        Self {
            lo: (poly.lo - rem).next_down().max(-1.0),
            hi: (poly.hi + rem).next_up().min(1.0),
        }
    }

    /// Certified enclosure of `cos(x)` for a scalar `x` with `|x| <= π/2`, evaluated via
    /// degree-20 Taylor polynomial in `IntervalF64` plus explicit Lagrange remainder `|x|^22 / 22!`.
    fn cos_point_half_pi(x: f64) -> Self {
        let ax = x.abs();
        let x2 = Self::point(x).sq();
        const FACT_DEN: [f64; 11] = [
            1.0,
            -2.0,
            24.0,
            -720.0,
            40320.0,
            -3628800.0,
            479001600.0,
            -87178291200.0,
            20922789888000.0,
            -6402373705728000.0,
            2432902008176640000.0,
        ];
        let mut acc = Self::point(0.0);
        for &den in FACT_DEN.iter().rev() {
            let coeff = Self::point(1.0).div(Self::point(den)).unwrap();
            acc = acc.mul(x2).add(coeff);
        }
        // 22! = 1.1240007277776077e21
        let rem = (ax.powi(22) / 1.124_000_727_777_607_7e21_f64).next_up();
        Self {
            lo: (acc.lo - rem).next_down().max(-1.0),
            hi: (acc.hi + rem).next_up().min(1.0),
        }
    }

    /// Certified enclosure of `sin(x)` on `[-π/2, π/2]` using strict monotonicity of `sin`.
    pub fn sin_half_pi(self) -> Self {
        let half_pi = Self::pi().hi * 0.5;
        let lo_c = self.lo.clamp(-half_pi, half_pi);
        let hi_c = self.hi.clamp(-half_pi, half_pi);
        let s_lo = Self::sin_point_half_pi(lo_c);
        let s_hi = Self::sin_point_half_pi(hi_c);
        Self {
            lo: s_lo.lo.min(s_hi.lo),
            hi: s_lo.hi.max(s_hi.hi),
        }
    }

    /// Certified enclosure of `cos(x)` on `[-π/2, π/2]` handling the peak at `0`.
    pub fn cos_half_pi(self) -> Self {
        let half_pi = Self::pi().hi * 0.5;
        let lo_c = self.lo.clamp(-half_pi, half_pi);
        let hi_c = self.hi.clamp(-half_pi, half_pi);
        let c_lo = Self::cos_point_half_pi(lo_c);
        let c_hi = Self::cos_point_half_pi(hi_c);
        let min_lo = c_lo.lo.min(c_hi.lo).max(0.0);
        let max_hi = if lo_c <= 0.0 && hi_c >= 0.0 {
            1.0
        } else {
            c_lo.hi.max(c_hi.hi).min(1.0)
        };
        Self {
            lo: min_lo,
            hi: max_hi,
        }
    }

    /// Certified enclosure of `tan(x) = sin(x) / cos(x)` for `x ⊂ (-π/2, π/2)`.
    /// Returns `None` if the interval touches `±π/2` (`cos` enclosure includes `0`).
    pub fn tan_half_pi(self) -> Option<Self> {
        let s = self.sin_half_pi();
        let c = self.cos_half_pi();
        if c.lo <= 0.0 {
            return None;
        }
        s.div(c)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn interval_arithmetic_encloses_exact_trig_values() {
        let pi = IntervalF64::pi();
        assert!(pi.lo <= std::f64::consts::PI && std::f64::consts::PI < pi.hi);

        for &x in &[-1.2, -0.5, -1e-6, 0.0, 1e-9, 0.37, 1.0, 1.4] {
            let iv = IntervalF64::point(x);
            let s = iv.sin_half_pi();
            let c = iv.cos_half_pi();
            let t = iv.tan_half_pi().expect("away from pi/2");
            assert!(s.lo <= x.sin() && x.sin() <= s.hi, "sin failed at {x}: {s:?}");
            assert!(c.lo <= x.cos() && x.cos() <= c.hi, "cos failed at {x}: {c:?}");
            assert!(t.lo <= x.tan() && x.tan() <= t.hi, "tan failed at {x}: {t:?}");
            assert!(t.width() < 1e-11, "unexpectedly wide tan interval at {x}: {t:?}");
        }
    }
}
