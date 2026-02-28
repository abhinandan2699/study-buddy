# CPSC 1020 — Lecture 1: Variables, Types, and Expressions

## What is Programming?
Programming is writing instructions a computer executes to perform a task. Programs are written in a language (C, Python, Java), translated by a **compiler** or **interpreter**, and follow sequential execution with decisions and loops.

## Variables
A variable is a **named storage location** in memory that holds a value.

```c
int age = 21;
float gpa = 3.5;
char grade = 'A';
```

**Naming rules:** start with letter or `_`, can contain letters/digits/underscores, case-sensitive, no reserved words.

## Data Types in C

| Type     | Size    | Example         |
|----------|---------|-----------------|
| `int`    | 4 bytes | `42`, `-7`      |
| `float`  | 4 bytes | `3.14`          |
| `double` | 8 bytes | `3.14159265`    |
| `char`   | 1 byte  | `'A'`           |

Type determines: memory allocated, valid operations, and precision.

## Arithmetic Operators (by precedence)
1. `()` — parentheses
2. `*` `/` `%` — multiply, divide, modulus
3. `+` `-` — add, subtract

> `5 + 3 * 2 = 11` (not 16!) because `*` has higher precedence.

## Integer vs Float Division
```c
7 / 2      // = 3  (truncates!)
7.0 / 2    // = 3.5
(float)7/2 // = 3.5  (casting)
```
**Common bug:** writing `1/3` when you mean `1.0/3.0`.

## Input / Output
```c
printf("Name: %s, Age: %d\n", name, age);  // output
scanf("%d", &age);                          // input — & required!
```

**Format specifiers:** `%d` int · `%f` float · `%c` char · `%s` string

## Key Takeaways
- Every variable has a **type** that determines size and valid operations
- Integer division **truncates** — add `.0` to get a decimal result
- Always use `&` with `scanf` for non-array variables
