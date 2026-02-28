# STAT 3090 — Lecture 1: Descriptive Statistics

## Types of Data

```
Data
├── Categorical (Qualitative)
│   ├── Nominal  — no order  (color, major, gender)
│   └── Ordinal  — ordered   (satisfaction: low/med/high)
└── Numerical (Quantitative)
    ├── Discrete   — countable  (# students, # defects)
    └── Continuous — any value  (weight, temperature, time)
```

> The data type determines which statistical methods are valid.

## Measures of Central Tendency

| Measure | Formula | Strength | Weakness |
|---------|---------|----------|---------|
| **Mean** | x̄ = Σxᵢ / n | Uses all data | Sensitive to outliers |
| **Median** | Middle value (sorted) | Robust to outliers | Ignores extreme values |
| **Mode** | Most frequent value | Works for categorical | May not be unique |

### When to Use Each
- **Symmetric** distribution → mean ≈ median → use **mean**
- **Right-skewed** (e.g., income) → mean > median → use **median**
- **Left-skewed** → mean < median → use **median**
- **Categorical** data → use **mode**

> Example: median household income is preferred over mean because a few billionaires pull the mean up significantly.

## Measures of Variability

**Range:** max − min *(simple, but sensitive to outliers)*

**Sample Variance:**
> s² = Σ(xᵢ − x̄)² / (n − 1)
> Uses **(n − 1)** — called **Bessel's correction** — to give an unbiased estimate.

**Standard Deviation:** s = √s² *(same units as data — most interpretable)*

**IQR = Q3 − Q1** — range of the middle 50%, robust to outliers

## The Empirical Rule (for ~Normal distributions)

| Range           | % of Data |
|-----------------|-----------|
| μ ± 1σ          | ~68%      |
| μ ± 2σ          | ~95%      |
| μ ± 3σ          | ~99.7%    |

> If a value is **> 2σ** from the mean → unusual. **> 3σ** → likely an outlier.

## Data Visualization Quick Guide

| Chart Type  | Best For                          |
|-------------|-----------------------------------|
| Histogram   | Distribution of numerical data    |
| Box Plot    | Five-number summary, comparing groups |
| Bar Chart   | Categorical data frequencies      |
| Scatter Plot| Relationship between two numerical variables |

## Key Takeaways
- Match your statistical method to the **data type**
- Use **median** when data is skewed or has outliers
- **Standard deviation** and **IQR** measure spread; IQR is more robust
- The empirical rule only applies to approximately **normal** distributions
