# CPSC 1020 — Assignment 2: Control Flow

**Due:** Week 3 · **Points:** 60

---

## Problem 1: Trace the Code (15 pts)
For each snippet, write the exact output.

**a)**
```c
for (int i = 1; i <= 5; i++) {
    if (i % 2 == 0)
        printf("%d is even\n", i);
    else
        printf("%d is odd\n", i);
}
```

**b)**
```c
int x = 10;
while (x > 0) {
    printf("%d ", x);
    x -= 3;
}
printf("\n");
```

**c)**
```c
for (int i = 0; i < 4; i++) {
    if (i == 2) continue;
    if (i == 3) break;
    printf("%d ", i);
}
printf("done\n");
```

---

## Problem 2: Grade Calculator (15 pts)
Write a program that:
1. Reads a numeric grade (0–100) from the user
2. Prints the corresponding letter grade using the scale below
3. Handles invalid input (below 0 or above 100) with an error message

| Score | Grade |
|-------|-------|
| 90–100 | A |
| 80–89  | B |
| 70–79  | C |
| 60–69  | D |
| 0–59   | F |

---

## Problem 3: Pattern Printing (15 pts)
Write programs to print each pattern using nested loops.

**a)** Right triangle (n = 4):
```
*
* *
* * *
* * * *
```

**b)** Multiplication table (5×5):
```
 1  2  3  4  5
 2  4  6  8 10
 3  6  9 12 15
 4  8 12 16 20
 5 10 15 20 25
```

---

## Problem 4: FizzBuzz (15 pts)
Print numbers from 1 to 100:
- Print `Fizz` if divisible by 3
- Print `Buzz` if divisible by 5
- Print `FizzBuzz` if divisible by both
- Otherwise print the number

Write it using: **(a)** a `for` loop and `if/else`, then **(b)** rewrite using `switch`.
