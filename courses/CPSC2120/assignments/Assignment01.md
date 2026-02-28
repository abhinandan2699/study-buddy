# CPSC 2120 — Assignment 1: Algorithm Analysis

**Due:** Week 2 · **Points:** 60

---

## Problem 1: Big-O Classification (20 pts)
For each function, give the tightest Big-O bound and justify in one sentence.

| Function f(n)                   | Big-O | Justification |
|---------------------------------|-------|---------------|
| `3n + 15`                      |       |               |
| `n² + 500n + 1000`             |       |               |
| `log₂(n) + 50`                 |       |               |
| `2n³ + n² log n`               |       |               |
| `n · log(n²)`                  |       |               |

---

## Problem 2: Analyze the Code (25 pts)
Give the worst-case time complexity for each snippet.

**a)**
```python
def mystery_a(n):
    total = 0
    for i in range(n):
        for j in range(i, n):
            total += 1
    return total
```

**b)**
```python
def mystery_b(n):
    i = n
    while i > 1:
        i = i // 2
```

**c)**
```python
def mystery_c(arr):
    n = len(arr)
    for i in range(n):
        for j in range(n):
            for k in range(100):
                arr[i] += arr[j]
```

**d)** What is the space complexity of `mystery_a`? Explain.

---

## Problem 3: True or False (15 pts)
For each statement, write **True** or **False** and explain in one sentence.

1. `O(n²)` algorithms are always slower than `O(n log n)` algorithms.
2. If `f(n) = O(g(n))`, then `g(n) = O(f(n))`.
3. An algorithm with worst-case `O(n²)` can never run in `O(n)` on a specific input.
4. `100n = O(n)`.
5. Binary search on an unsorted array runs in `O(log n)`.
