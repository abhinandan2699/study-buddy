# CPSC 2120 — Lecture 1: Introduction to Algorithm Analysis

## What is an Algorithm?
A well-defined procedure: **input → finite steps → output**. Key properties: definiteness, finiteness, effectiveness.

## Why Analyze Algorithms?
- Predict performance before implementing
- Compare approaches to the same problem
- Understand **scalability** — how runtime grows with input size `n`

We measure **time complexity** (operations) and **space complexity** (memory), focusing on **worst-case** for guarantees.

## Big-O Notation
`f(n) = O(g(n))` means `f` grows **no faster than** `g`.

> Drop constants and lower-order terms: `2n² + 100n = O(n²)`

## Common Growth Rates

| Notation    | Name          | Example                |
|-------------|---------------|------------------------|
| O(1)        | Constant      | Array access by index  |
| O(log n)    | Logarithmic   | Binary search          |
| O(n)        | Linear        | Linear search          |
| O(n log n)  | Linearithmic  | Merge sort             |
| O(n²)       | Quadratic     | Bubble sort            |
| O(2ⁿ)       | Exponential   | Brute-force subsets    |

> Rule of thumb: **O(n log n) or better** is efficient for most problems.

## Analyzing Loops

**Single loop → O(n):**
```python
for i in range(n):
    total += i      # runs n times → O(n)
```

**Nested loops → O(n²):**
```python
for i in range(n):
    for j in range(n):   # n × n = n²
        print(i, j)
```

Even if the inner loop starts at `i`: `n + (n-1) + ... + 1 = n(n+1)/2 = O(n²)`

## Best, Worst, and Average Case

| Case    | Definition                        | Linear Search Example      |
|---------|-----------------------------------|---------------------------|
| Best    | Fastest possible input            | Element at position 0      |
| Worst   | Slowest possible input            | Element not in array       |
| Average | Expected over random inputs       | Element at position n/2    |

We report **worst-case** because it gives a **guarantee** and is unambiguous.

## Key Takeaways
- Big-O drops constants; only the dominant term matters
- Nested loops typically multiply complexities
- Always think: "what happens when n gets very large?"
