use num_complex::Complex;
use std::f64::consts::PI;

use super::FiniteFieldElement;

/// Modular exponentiation `(base^exp) % modulus` in `u128` to avoid overflow.
pub fn mod_pow(base: u64, mut exp: u64, modulus: u64) -> u64 {
    if modulus == 1 {
        return 0;
    }
    let m = modulus as u128;
    let mut acc: u128 = 1;
    let mut b: u128 = (base as u128) % m;
    while exp > 0 {
        if exp & 1 == 1 {
            acc = (acc * b) % m;
        }
        b = (b * b) % m;
        exp >>= 1;
    }
    acc as u64
}

/// Multiplicative inverse in `F_p` for prime `p`, returning `None` on `0`.
pub fn inv_mod_prime(a: u64, p: u64) -> Option<u64> {
    let a = a % p;
    if a == 0 {
        None
    } else {
        Some(mod_pow(a, p - 2, p))
    }
}

/// Element of `F_{p^n}` (`1 <= n <= 3`) represented modulo a monic irreducible polynomial
/// `x^n + irred[n-1]*x^(n-1) + ... + irred[0]` over `F_p`.
/// Stored inline with zero heap allocation so elements stay `Copy`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct FqElem {
    pub prime: u64,
    pub degree: u32,
    pub coeffs: [u64; 3],
    pub irred: [u64; 4],
}

/// Deterministic context for iterating over and computing characters in `F_{p^n}` (`1 <= n <= 3`).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FqContext {
    pub prime: u64,
    pub degree: u32,
    pub irred: [u64; 4],
}

impl FqContext {
    pub fn new(prime: u64, degree: u32) -> Self {
        assert!(prime >= 2, "prime must be >= 2");
        assert!((1..=3).contains(&degree), "extension degree must be 1, 2, or 3");
        let irred = find_irreducible_poly(prime, degree);
        Self {
            prime,
            degree,
            irred,
        }
    }

    pub fn q(&self) -> u64 {
        self.prime.pow(self.degree)
    }

    pub fn from_scalar(&self, c0: i64) -> FqElem {
        let m = self.prime as i128;
        let v = (c0 as i128).rem_euclid(m) as u64;
        FqElem {
            prime: self.prime,
            degree: self.degree,
            coeffs: [v, 0, 0],
            irred: self.irred,
        }
    }

    pub fn from_coeffs(&self, coeffs: [u64; 3]) -> FqElem {
        let mut norm = [0u64; 3];
        for i in 0..(self.degree as usize) {
            norm[i] = coeffs[i] % self.prime;
        }
        FqElem {
            prime: self.prime,
            degree: self.degree,
            coeffs: norm,
            irred: self.irred,
        }
    }

    /// Encode/decode an element bijectively as an index in `0..q` (base-`p` digits).
    pub fn from_index(&self, mut idx: usize) -> FqElem {
        let mut coeffs = [0u64; 3];
        let p = self.prime as usize;
        for slot in coeffs.iter_mut().take(self.degree as usize) {
            *slot = (idx % p) as u64;
            idx /= p;
        }
        self.from_coeffs(coeffs)
    }

    pub fn to_index(&self, elem: FqElem) -> usize {
        let mut acc = 0usize;
        let mut base = 1usize;
        for i in 0..(self.degree as usize) {
            acc += (elem.coeffs[i] as usize) * base;
            base *= self.prime as usize;
        }
        acc
    }

    pub fn all_elements(&self) -> Vec<FqElem> {
        let q = self.q() as usize;
        (0..q).map(|idx| self.from_index(idx)).collect()
    }

    /// Relative field trace `Tr_{F_q / F_p}(x) = x + x^p + ... + x^{p^(n-1)}`, returning in `0..p`.
    pub fn trace_fp(&self, x: FqElem) -> u64 {
        let mut acc = x;
        let mut cur = x;
        for _ in 1..self.degree {
            cur = cur.frobenius();
            acc = acc.add_mod(cur);
        }
        acc.coeffs[0] % self.prime
    }

    /// Standard additive character `e_q(x) = exp(2*pi*i * Tr(x) / p)`.
    pub fn additive_char(&self, x: FqElem) -> Complex<f64> {
        let tr = self.trace_fp(x) as f64;
        let theta = 2.0 * PI * tr / (self.prime as f64);
        Complex::new(theta.cos(), theta.sin())
    }

    /// Quadratic character `chi_2(x)` in `{-1, 0, +1}` for odd prime `p`.
    pub fn quadratic_char(&self, x: FqElem) -> i64 {
        assert!(self.prime >= 3, "quadratic character requires odd prime");
        if x.is_zero() {
            return 0;
        }
        let exp = (self.q() - 1) / 2;
        let r = x.pow_u64(exp);
        let one = FqElem {
            prime: self.prime,
            degree: self.degree,
            coeffs: [1, 0, 0],
            irred: self.irred,
        };
        if r == one {
            1
        } else {
            -1
        }
    }
}

impl FqElem {
    pub fn with_irred(mut self, irred: [u64; 4]) -> Self {
        self.irred = irred;
        self
    }

    pub fn is_zero(self) -> bool {
        self.coeffs[..(self.degree as usize)].iter().all(|&c| c == 0)
    }

    pub fn pow_u64(self, mut exp: u64) -> Self {
        let mut acc = FqElem {
            prime: self.prime,
            degree: self.degree,
            coeffs: [1, 0, 0],
            irred: self.irred,
        };
        let mut base = self;
        while exp > 0 {
            if exp & 1 == 1 {
                acc = acc.mul_mod(base);
            }
            base = base.mul_mod(base);
            exp >>= 1;
        }
        acc
    }

    pub fn neg_mod(self) -> Self {
        let mut coeffs = [0u64; 3];
        for i in 0..(self.degree as usize) {
            let c = self.coeffs[i] % self.prime;
            coeffs[i] = if c == 0 { 0 } else { self.prime - c };
        }
        Self { coeffs, ..self }
    }
}

impl FiniteFieldElement for FqElem {
    fn prime(&self) -> u64 {
        self.prime
    }

    fn extension_degree(&self) -> u32 {
        self.degree
    }

    fn zero(p: u64, n: u32) -> Self {
        Self {
            prime: p,
            degree: n,
            coeffs: [0; 3],
            irred: find_irreducible_poly(p, n),
        }
    }

    fn one(p: u64, n: u32) -> Self {
        Self {
            prime: p,
            degree: n,
            coeffs: [1, 0, 0],
            irred: find_irreducible_poly(p, n),
        }
    }

    fn add_mod(self, rhs: Self) -> Self {
        debug_assert_eq!(self.prime, rhs.prime);
        debug_assert_eq!(self.degree, rhs.degree);
        let mut coeffs = [0u64; 3];
        for i in 0..(self.degree as usize) {
            coeffs[i] = (self.coeffs[i] + rhs.coeffs[i]) % self.prime;
        }
        Self { coeffs, ..self }
    }

    fn sub_mod(self, rhs: Self) -> Self {
        debug_assert_eq!(self.prime, rhs.prime);
        debug_assert_eq!(self.degree, rhs.degree);
        let mut coeffs = [0u64; 3];
        for i in 0..(self.degree as usize) {
            coeffs[i] = (self.prime + self.coeffs[i] - (rhs.coeffs[i] % self.prime)) % self.prime;
        }
        Self { coeffs, ..self }
    }

    fn mul_mod(self, rhs: Self) -> Self {
        debug_assert_eq!(self.prime, rhs.prime);
        debug_assert_eq!(self.degree, rhs.degree);
        let d = self.degree as usize;
        let p = self.prime as u128;
        if d == 1 {
            let v = ((self.coeffs[0] as u128 * rhs.coeffs[0] as u128) % p) as u64;
            return Self {
                coeffs: [v, 0, 0],
                ..self
            };
        }
        let mut prod = [0u128; 5];
        for i in 0..d {
            for j in 0..d {
                prod[i + j] = (prod[i + j] + (self.coeffs[i] as u128 * rhs.coeffs[j] as u128)) % p;
            }
        }
        // Reduce top terms down to degree < d using irred[d] == 1:
        // x^d ≡ -(irred[0] + ... + irred[d-1]*x^(d-1)) (mod p).
        for k in (d..=(2 * d - 2)).rev() {
            let lead = prod[k] % p;
            prod[k] = 0;
            if lead != 0 {
                for j in 0..d {
                    let sub = (lead * (self.irred[j] as u128)) % p;
                    prod[k - d + j] = (prod[k - d + j] + p - sub) % p;
                }
            }
        }
        let mut coeffs = [0u64; 3];
        for i in 0..d {
            coeffs[i] = (prod[i] % p) as u64;
        }
        Self { coeffs, ..self }
    }

    fn inv_mod(self) -> Option<Self> {
        if self.is_zero() {
            return None;
        }
        let q = self.prime.pow(self.degree);
        Some(self.pow_u64(q - 2))
    }

    fn frobenius(self) -> Self {
        self.pow_u64(self.prime)
    }
}

/// Evaluate polynomial `poly` (coeffs ascending) at `x` in `F_p`.
fn eval_fp_poly(poly: &[u64], x: u64, p: u64) -> u64 {
    let pm = p as u128;
    let mut acc = 0u128;
    for &c in poly.iter().rev() {
        acc = (acc * (x as u128) + (c as u128)) % pm;
    }
    acc as u64
}

/// Find a deterministic monic irreducible polynomial of degree `1 <= d <= 3` over `F_p`.
/// Since `d <= 3`, irreducibility over `F_p` is equivalent to having no roots in `F_p` (when `d > 1`).
pub fn find_irreducible_poly(p: u64, d: u32) -> [u64; 4] {
    match d {
        1 => [0, 1, 0, 0], // x
        2 => {
            // Prefer sparse binomial x^2 + c0, falling back to general x^2 + c1*x + c0 (needed for p = 2: x^2 + x + 1).
            for c1 in 0..p {
                for c0 in 1..p {
                    let poly = [c0, c1, 1];
                    if (0..p).all(|x| eval_fp_poly(&poly, x, p) != 0) {
                        return [c0, c1, 1, 0];
                    }
                }
            }
            unreachable!("every finite prime field has an irreducible quadratic")
        }
        3 => {
            // Try x^3 + c1*x + c0 first (c0 >= 1, c1 >= 0)
            for c1 in 0..p {
                for c0 in 1..p {
                    let poly = [c0, c1, 0, 1];
                    if (0..p).all(|x| eval_fp_poly(&poly, x, p) != 0) {
                        return [c0, c1, 0, 1];
                    }
                }
            }
            unreachable!("every finite prime field has an irreducible cubic")
        }
        _ => panic!("unsupported extension degree {}", d),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_fq_field_axioms_and_frobenius() {
        for &(p, n) in &[(5, 2), (7, 2), (13, 2), (5, 3), (11, 2)] {
            let ctx = FqContext::new(p, n);
            let q = ctx.q();
            assert_eq!(q, p.pow(n));
            let zero = ctx.from_scalar(0);
            let one = ctx.from_scalar(1);

            for elem in ctx.all_elements().into_iter().take(40) {
                if !elem.is_zero() {
                    let inv = elem.inv_mod().unwrap();
                    assert_eq!(elem.mul_mod(inv), one);
                } else {
                    assert!(elem.inv_mod().is_none());
                }
                assert_eq!(elem.add_mod(zero), elem);
                // F_q Frobenius satisfies x^q == x
                let mut f = elem;
                for _ in 0..n {
                    f = f.frobenius();
                }
                assert_eq!(f, elem);
                // Trace takes values in prime field F_p
                let tr = ctx.trace_fp(elem);
                assert!(tr < p);
            }
        }
    }

    #[test]
    fn test_character_orthogonality_over_fp2() {
        let ctx = FqContext::new(5, 2);
        let elems = ctx.all_elements();
        for &a in &elems {
            let sum: Complex<f64> = elems
                .iter()
                .map(|&h| ctx.additive_char(h.mul_mod(a)))
                .sum();
            let expected = if a.is_zero() { 25.0 } else { 0.0 };
            assert!((sum.re - expected).abs() < 1e-9);
            assert!(sum.im.abs() < 1e-9);
        }
    }
}
