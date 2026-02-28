# CPSC 2120 — Assignment 2: Linked Lists

**Due:** Week 4 · **Points:** 70

---

## Problem 1: Trace the Operations (20 pts)
Start with an **empty** singly linked list. Draw the list state after each operation.

```
1. insertFront(5)
2. insertFront(3)
3. insertFront(8)
4. deleteFront()
5. insertFront(1)
6. insertFront(9)
7. deleteFront()
```

---

## Problem 2: Complexity Analysis (15 pts)
For a singly linked list **without** a tail pointer, give the worst-case time complexity:

| Operation                            | Complexity | Reason |
|--------------------------------------|------------|--------|
| Insert at head                       |            |        |
| Insert at tail                       |            |        |
| Insert at position k (0-indexed)     |            |        |
| Delete at head                       |            |        |
| Delete node with value x             |            |        |
| Find whether value x exists          |            |        |
| Get the k-th element                 |            |        |

---

## Problem 3: Implementation (25 pts)
Implement a singly linked list in Python (or Java/C++) with the following methods:

- `insert_front(val)` — O(1)
- `insert_back(val)` — O(n)
- `delete_front()` — O(1), handle empty list
- `find(val)` → returns True/False — O(n)
- `to_list()` → returns a Python list — O(n)

Include at least 5 test cases demonstrating each method.

---

## Problem 4: Short Answer (10 pts)
1. Why does accessing the k-th element of a linked list require O(n) time?
2. A doubly linked list uses more memory than a singly linked list. When is this trade-off worth it? Give a specific example operation.
3. Why are arrays generally more cache-friendly than linked lists?
