# STAT 8020 — Lecture 1: Review of Probability and Random Variables

## Probability Axioms (Kolmogorov)
For sample space S and events A, B:
1. **Non-negativity:** P(A) ≥ 0
2. **Normalization:** P(S) = 1
3. **Additivity:** If A ∩ B = ∅, then P(A ∪ B) = P(A) + P(B)

**Derived rules:**
- P(∅) = 0
- P(Aᶜ) = 1 − P(A)
- **Inclusion-exclusion:** P(A ∪ B) = P(A) + P(B) − P(A ∩ B)

## Conditional Probability & Bayes' Theorem

**Conditional probability:** P(A|B) = P(A ∩ B) / P(B)

**Independence:** A ⊥ B iff P(A ∩ B) = P(A)·P(B)

**Bayes' Theorem:**
> P(A|B) = P(B|A) · P(A) / P(B)

With partition {B₁, …, Bₖ}:
> P(Bⱼ|A) = P(A|Bⱼ)P(Bⱼ) / Σᵢ P(A|Bᵢ)P(Bᵢ)

## Random Variables

| Type | Description | Summarized by |
|------|-------------|---------------|
| **Discrete** | Countable values | PMF: p(x) = P(X = x), Σp(x) = 1 |
| **Continuous** | Uncountable values | PDF: f(x), ∫f(x)dx = 1 |

## Expected Value & Variance

**Mean:** E[X] = Σ x·p(x) or ∫ x·f(x)dx

**Linearity:** E[aX + b] = aE[X] + b · E[X+Y] = E[X] + E[Y] *(always)*

**Variance:** Var(X) = E[X²] − (E[X])²

**Scale:** Var(aX + b) = a²·Var(X) · If X⊥Y: Var(X+Y) = Var(X) + Var(Y)

## Key Distributions

**Discrete:**
| Distribution | PMF | E[X] | Var(X) |
|--------------|-----|------|--------|
| Bernoulli(p) | P(X=1)=p | p | p(1-p) |
| Binomial(n,p) | C(n,k)pᵏ(1-p)ⁿ⁻ᵏ | np | np(1-p) |
| Poisson(λ) | e⁻λλᵏ/k! | λ | λ |

**Continuous:**
| Distribution | E[X] | Var(X) |
|--------------|------|--------|
| Uniform(a,b) | (a+b)/2 | (b-a)²/12 |
| Normal(μ,σ²) | μ | σ² |
| Exponential(λ) | 1/λ | 1/λ² |

## Moment Generating Functions (MGFs)
M_X(t) = E[eᵗˣ]

**Why useful:**
1. k-th moment: E[Xᵏ] = M_X^(k)(0)
2. Uniqueness: same MGF → same distribution
3. Independence: M_{X+Y}(t) = M_X(t)·M_Y(t)

**Key MGFs:** Normal(μ,σ²): exp(μt + σ²t²/2) · Poisson(λ): exp(λ(eᵗ−1))

## LLN & Central Limit Theorem

**Law of Large Numbers:** X̄ₙ → μ as n → ∞ (in probability)

**Central Limit Theorem:**
> √n(X̄ₙ − μ)/σ → N(0,1) for iid X₁,…,Xₙ with mean μ, variance σ²

> Rule of thumb: n ≥ 30 is often "large enough" for CLT to apply.

## Key Takeaways
- Bayes' theorem connects **prior** and **posterior** probabilities
- Know the **discrete** (Binomial, Poisson) and **continuous** (Normal, Exponential) families cold
- MGFs **uniquely** identify distributions — if two RVs share an MGF, they're identical in distribution
- CLT justifies using normal approximations for sample means
