# CPSC 2120 — Lecture 2: Linked Lists

## Arrays vs Linked Lists

| Property           | Array         | Linked List       |
|--------------------|---------------|-------------------|
| Memory layout      | Contiguous    | Scattered         |
| Access by index    | O(1)          | O(n)              |
| Insert at front    | O(n)          | O(1)              |
| Insert at end      | O(1)*         | O(1)**            |
| Insert in middle   | O(n)          | O(1)***           |
| Delete at front    | O(n)          | O(1)              |
| Cache performance  | Excellent     | Poor              |

\* amortized · \*\* with tail pointer · \*\*\* if you hold the reference

## Singly Linked List
Each node holds **data** + **next pointer**:
```
head → [10 | •] → [20 | •] → [30 | null]
```

### Core Operations
```python
# Insert at head — O(1)
newNode.next = head
head = newNode

# Delete at head — O(1)
head = head.next

# Search — O(n)
curr = head
while curr != null:
    if curr.data == target: return curr
    curr = curr.next
```

## Doubly Linked List
Each node holds **prev** + **data** + **next**:
```
null ← [•|10|•] ↔ [•|20|•] ↔ [•|30|•] → null
```
- Can traverse **backwards**
- Delete any node in **O(1)** if you hold a reference (access prev directly)
- Costs: extra pointer per node, slightly more complex code

## When to Use Each

**Choose Linked List when:**
- Frequent insertions/deletions at the front
- No need for random access
- Size is unpredictable

**Choose Array when:**
- Need fast random access `arr[i]`
- Size is relatively stable
- Cache performance matters

> In practice, arrays (dynamic arrays: `ArrayList`, `std::vector`) win most of the time because of cache friendliness.

## Key Takeaways
- Linked lists trade random access for O(1) front insert/delete
- Singly: forward only · Doubly: bidirectional, O(1) delete at reference
- Always consider the **dominant operation** when choosing a data structure
