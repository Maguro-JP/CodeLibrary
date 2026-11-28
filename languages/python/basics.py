"""Python basics (3.13). Run: python3 basics.py"""
from dataclasses import dataclass

# 1. Variables & types (型ヒントは任意だが付けると読みやすい)
name: str = "Ada"
age: int = 36
pi: float = 3.14
active: bool = True
nothing = None

# 2. f-string formatting
assert f"{name} is {age}" == "Ada is 36"

# 3. Collections
nums = [3, 1, 2]                 # list (可変)
point = (1, 2)                   # tuple (不変)
tags = {"a", "b"}                # set (重複なし)
user = {"name": name, "age": age}  # dict

# 4. Control flow
total = 0
for n in nums:
    if n % 2 == 0:
        continue
    total += n
assert total == 4

# 5. Comprehensions (内包表記)
squares = [n * n for n in sorted(nums)]
assert squares == [1, 4, 9]

# 6. Functions: default / keyword args
def greet(who: str, greeting: str = "Hello") -> str:
    return f"{greeting}, {who}!"
assert greet("Bob", greeting="Hi") == "Hi, Bob!"

# 7. Pattern matching (3.10+)
def describe(value: object) -> str:
    match value:
        case int(n) if n < 0: return "negative"
        case int(): return "int"
        case [x, y]: return f"pair {x},{y}"
        case {"name": str(n)}: return f"user {n}"
        case _: return "other"
assert describe(-1) == "negative" and describe([1, 2]) == "pair 1,2"
assert describe(user) == "user Ada"

# 8. Classes with dataclass (ボイラープレートを自動生成)
@dataclass
class Item:
    title: str
    price: int
    def with_tax(self, rate: float = 0.1) -> int:
        return round(self.price * (1 + rate))
assert Item("pen", 100).with_tax() == 110

# 9. Error handling
try:
    int("x")
except ValueError as e:
    err = type(e).__name__
finally:
    pass
assert err == "ValueError"

# 10. Generic function (3.12+ 新構文)
def first[T](items: list[T]) -> T | None:
    return items[0] if items else None
assert first([5]) == 5 and first([]) is None

print("OK")
