# CPSC 1020 — Assignment 1: Variables, Types, and Expressions

**Due:** Week 2 · **Points:** 50

---

## Problem 1: Type Declarations (10 pts)
Declare variables of the appropriate type for each of the following. Write the declaration and initialize it with a sample value.

1. A student's age
2. A GPA (e.g., 3.75)
3. The first letter of a name
4. The number of students in a class
5. Pi to 10 decimal places

---

## Problem 2: Arithmetic Evaluation (15 pts)
Without running the code, determine the output of each snippet:

**a)**
```c
int a = 10, b = 3;
printf("%d\n", a / b);
printf("%d\n", a % b);
```

**b)**
```c
float x = 7;
int y = 2;
printf("%.2f\n", x / y);
printf("%d\n", (int)x / y);
```

**c)**
```c
int p = 5, q = 2;
printf("%d\n", p + q * 3);
printf("%d\n", (p + q) * 3);
```

---

## Problem 3: Fix the Bugs (15 pts)
Each snippet below contains at least one bug. Identify and fix it.

**a)** Intended to read an integer from the user:
```c
int num;
scanf("%d", num);
```

**b)** Intended to print a float with 2 decimal places:
```c
float price = 9.99;
printf("%d\n", price);
```

**c)** Intended to compute average of two integers:
```c
int x = 5, y = 8;
float avg = x + y / 2;
printf("%.2f\n", avg);
```

---

## Problem 4: Write a Program (10 pts)
Write a complete C program that:
1. Reads two integers from the user
2. Prints their sum, difference, product, and quotient (as a float)
3. Prints the remainder of the first divided by the second

**Sample output:**
```
Enter two integers: 10 3
Sum: 13
Difference: 7
Product: 30
Quotient: 3.33
Remainder: 1
```
