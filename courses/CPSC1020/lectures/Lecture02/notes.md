# CPSC 1020 — Lecture 2: Control Flow — Conditionals and Loops

## Boolean Expressions
A boolean expression evaluates to `true` (non-zero) or `false` (0).

**Comparison:** `==` `!=` `<` `>` `<=` `>=`

**Logical:** `&&` (AND) · `||` (OR) · `!` (NOT)

## if / else / else if
```c
if (grade >= 90) {
    printf("A\n");
} else if (grade >= 80) {
    printf("B\n");
} else {
    printf("Below B\n");
}
```

### Common Mistakes
| Wrong | Right |
|-------|-------|
| `if (x = 5)` — assigns! | `if (x == 5)` — compares |
| Omitting `{}` — dangling else | Always use braces |

## switch Statements
Use when comparing one variable against **constant** values:
```c
switch (day) {
    case 1: printf("Monday"); break;
    case 2: printf("Tuesday"); break;
    default: printf("Other"); break;
}
```
> Without `break`, execution **falls through** to the next case!

## while Loops
```c
int count = 0;
while (count < 5) {
    printf("%d\n", count);
    count++;          // must update or infinite loop!
}
```

## for Loops
```c
for (int i = 0; i < 10; i++) {
    printf("%d ", i);
}
```
Equivalent to: init → check condition → body → update → repeat.

## Nested Loops
```c
for (int row = 0; row < 3; row++) {
    for (int col = 0; col < 4; col++) {
        printf("* ");
    }
    printf("\n");
}
// Total iterations: 3 × 4 = 12
```

## break and continue
```c
// break — exits the loop immediately
for (int i = 0; i < 100; i++) {
    if (i == 5) break;
}

// continue — skips to next iteration
for (int i = 0; i < 5; i++) {
    if (i == 2) continue;
    printf("%d ", i);   // prints: 0 1 3 4
}
```

## Key Takeaways
- Use `==` for comparison, never `=` inside conditions
- `switch` needs `break` to prevent fall-through
- `for` loops are best for counted loops; `while` for condition-based
- `break` exits, `continue` skips
