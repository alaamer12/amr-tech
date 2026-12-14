---
title: "Python's Hidden Diamonds: 93 Advanced Standard Library Tools, Typing Patterns, and CPython Internals"
description: "An exhaustive, code-complete engineering guide to 93 lesser-known Python standard library classes, functions, typing constructs, context lifecycle tools, metaprogramming dunders, and CPython runtime internals."
date: 2026-12-14
category: "Software Engineering"
tags: ["python", "standard-library", "metaprogramming", "typing", "cpython-internals", "software-engineering"]
lang: en
thumbnail: ../../assets/blogs/python-hidden-diamonds/cover.jpg
---
# Python's Hidden Diamonds: 93 Advanced Standard Library Tools, Typing Patterns, and CPython Internals

Most Python developers spend 90% of their day with `dict`, `list`, standard classes, and `with open(...)`—rarely touching the underlying standard library and interpreter hooks that power FastAPI, Pydantic, `attrs`, `dataclasses`, and `pytest`.

This guide documents **93 distinct Python tools, dunder hooks, typing constructs, and CPython runtime internals** in complete technical detail. Every entry includes a clear explanation of how it works under the hood, runnable code with expected output, and real-world engineering trade-offs.

## Table of Contents

* [Part 1: Data Structures, Class Factories & Immutable Containers (#1–#13)](#part-1-data-structures-class-factories--immutable-containers-113)
* [Part 2: Static Typing, Runtime Dispatch & Pattern Matching (#14–#23)](#part-2-static-typing-runtime-dispatch--pattern-matching-1423)
* [Part 3: Context Managers, Resource Lifecycles & Scoped State (#24–#34)](#part-3-context-managers-resource-lifecycles--scoped-state-2434)
* [Part 4: Functional Tools, Methods & Signature Controls (#35–#41)](#part-4-functional-tools-methods--signature-controls-3541)
* [Part 5: Metaprogramming, Dunder Magic & Dynamic Classes (#42–#63)](#part-5-metaprogramming-dunder-magic--dynamic-classes-4263)
* [Part 6: Introspection, Tracing, Debugging & Frame Internals (#64–#78)](#part-6-introspection-tracing-debugging--frame-internals-6478)
* [Part 7: Runtime Execution, AST, Binary I/O & Low-Level Modules (#79–#93)](#part-7-runtime-execution-ast-binary-io--low-level-modules-7993)

---

## Part 1: Data Structures, Class Factories & Immutable Containers (#1–#13)

### 1. `collections.namedtuple`

Introduced in Python 2.6, `collections.namedtuple` is a class factory function that dynamically generates a lightweight, immutable tuple subclass with named fields. Because it does not generate `__annotations__`, field docstrings, or typing metadata, it remains the fastest and smallest named container in the standard library.

```python
from collections import namedtuple
import sys

Point = namedtuple("Point", ["x", "y"])
p = Point(1, 2)

print(p.x, p[1])         # 1 2
print(p._asdict())       # {'x': 1, 'y': 2}
print(sys.getsizeof(p))  # ~56 bytes
```

**When to use it:**
* Hot inner loops or tight micro-optimizations where instantiation speed and memory footprint matter.
* Throwaway, inline local structs where static type checkers and default values are unnecessary.

### 2. `typing.NamedTuple`

`typing.NamedTuple` is the modern, recommended replacement for `collections.namedtuple` in typed Python codebases. It supports static type annotations, default values, docstrings, and custom methods via clean class syntax—while remaining a genuine immutable `tuple` at runtime.

```python
from typing import NamedTuple

class Point(NamedTuple):
    x: int
    y: int = 0

    def distance_sq(self) -> int:
        return self.x ** 2 + self.y ** 2

p = Point(3)
print(p)                     # Point(x=3, y=0)
print(p.distance_sq())       # 9
print(isinstance(p, tuple))  # True
```

#### Head-to-Head: `collections.namedtuple` vs. `typing.NamedTuple`

| Feature | `collections.namedtuple` | `typing.NamedTuple` |
| :--- | :--- | :--- |
| **Static type hints** | Not supported | Full support (`__annotations__`) |
| **Default values** | Awkward (`defaults=` kwarg) | Native via class syntax (`y: int = 0`) |
| **Custom methods & docstrings** | Requires subclass boilerplate | Native in class body |
| **Instantiation speed (1M runs)** | ~0.19 sec | ~0.22 sec |
| **Instance memory size** | ~56 bytes | ~64+ bytes |
| **Best use case** | Micro-optimizations / inline structs | Production systems & typed APIs |

### 3. The Class Factory Name Rule (`NamedTuple` & `TypedDict` Functional API)

Both `typing.NamedTuple` and `typing.TypedDict` expose a functional factory form alongside class inheritance. A frequent mistake is omitting the string name (`NamedTuple(("x", "z"))` raises a `TypeError`).

Whenever you call a Python class factory, **the first string argument sets the internal class name (`__name__` and `__qualname__`)**, which is completely independent of the variable name you assign it to:

```python
from typing import NamedTuple, TypedDict

# Creates an internal class named "Bar" stored in variable Foo
Foo = NamedTuple("Bar", [("x", int), ("y", int)])
print(Foo.__name__)      # Bar
print(Foo.__qualname__)  # Bar
print(Foo(1, 2))         # Bar(x=1, y=2)

# TypedDict works identically in functional form
UserDict = TypedDict("InternalUser", {"name": str, "age": int})
print(UserDict.__name__)  # InternalUser
```

> **Best Practice:** Always match the string name to the assignment variable (`Point = NamedTuple("Point", ...)`) or prefer standard class inheritance (`class Point(NamedTuple):`) so tracebacks, `repr()`, and debuggers stay consistent.

### 4. `types.SimpleNamespace`

`types.SimpleNamespace` is a mutable object that stores attributes in an internal `__dict__` and exposes them via dot notation (`obj.x`). It is useful for quick test mocks, temporary configuration bags, or converting a dictionary into dot-accessible fields.

```python
from types import SimpleNamespace

data = {"name": "Amr", "age": 25}
user = SimpleNamespace(**data)
user.location = "Cairo"

print(user.name)               # Amr
print(user.__dict__)           # {'name': 'Amr', 'age': 25, 'location': 'Cairo'}
print(isinstance(user, dict))  # False
```

**Critical Gotchas:**
1. **Not subscriptable:** `user["name"]` raises `TypeError: 'SimpleNamespace' object is not subscriptable` because it does not implement `__getitem__`. If you need both `obj.x` and `obj["x"]`, write a custom `DotDict(dict)` implementing `__getattr__` and `__setattr__`.
2. **Incompatible with Pydantic:** Inheriting from both `SimpleNamespace` and `pydantic.BaseModel` raises `TypeError: multiple bases have instance lay-out conflict` due to incompatible C-level instance memory layouts. Never use `SimpleNamespace` for validated schemas.

### 5. `dataclasses.make_dataclass()`

`make_dataclass` is the dynamic functional factory for `@dataclass`, allowing you to construct mutable or frozen dataclasses at runtime with full type annotations and default values.

```python
from dataclasses import make_dataclass

# 3-tuple format: (field_name, field_type, default_value)
Point = make_dataclass(
    "Point",
    [("x", int, 0), ("y", int, 0)],
    frozen=True
)

p = Point(x=5)
print(p)               # Point(x=5, y=0)
print(Point.__name__)  # Point
```

### 6. `dataclasses.replace()`

`dataclasses.replace()` creates a shallow copy of a dataclass instance while replacing specified fields. It is the cleanest idiomatic way to perform functional state updates on immutable (`frozen=True`) dataclasses without manual re-instantiation.

```python
from dataclasses import dataclass, replace

@dataclass(frozen=True)
class Point:
    x: int
    y: int

p1 = Point(1, 2)
p2 = replace(p1, y=99)

print(p1)  # Point(x=1, y=2)
print(p2)  # Point(x=1, y=99)
```

### 7. `dataclasses.asdict()` & `dataclasses.astuple()`

These two helpers recursively convert dataclass instances (including nested dataclasses, lists, and dicts) into standard Python dictionaries or tuples—ideal for JSON serialization, structured logging, and snapshot assertions.

```python
from dataclasses import dataclass, asdict, astuple

@dataclass
class User:
    name: str
    age: int

u = User("Amr", 25)
print(asdict(u))   # {'name': 'Amr', 'age': 25}
print(astuple(u))  # ('Amr', 25)
```

### 8. `@dataclass(frozen=True)` with `__post_init__`

Combining `frozen=True` with `__post_init__` gives you immutable objects that still enforce runtime invariants right after initialization. (Note: if you ever need to compute and assign a derived field inside `__post_init__` on a frozen dataclass, use `object.__setattr__(self, "field", val)`).

```python
from dataclasses import dataclass

@dataclass(frozen=True)
class Account:
    username: str
    age: int

    def __post_init__(self) -> None:
        if self.age < 0:
            raise ValueError("Age cannot be negative")

acc = Account("amr", 25)  # OK
# Account("amr", -1)      # Raises ValueError
```

### 9. `enum.Enum` (Functional Form with Explicit Values)

`enum.Enum` supports a functional factory syntax. Passing a list of member names auto-assigns integer values starting from `1`. To assign explicit custom values functionally, you **must pass a `dict`**, not a list of tuples (passing a list of tuples raises `TypeError`).

```python
from enum import Enum

# Auto-numbered from 1
Status = Enum("Status", ["PENDING", "ACTIVE", "CLOSED"])
print(Status.PENDING.value)  # 1

# Explicit values require a dict
Color = Enum("Color", {"RED": "#FF0000", "GREEN": "#00FF00", "BLUE": "#0000FF"})
print(Color.RED.value)       # #FF0000
```

### 10. `enum.Flag` + `enum.auto()`

`enum.Flag` creates enumerations whose members can be combined using bitwise operators (`|`, `&`, `^`, `~`). Pairing it with `enum.auto()` automatically assigns powers of two (`1, 2, 4, 8...`), making it effortless to model permission masks or feature flags.

```python
from enum import Flag, auto

class Permission(Flag):
    READ = auto()     # 1
    WRITE = auto()    # 2
    EXECUTE = auto()  # 4

user_perms = Permission.READ | Permission.WRITE
print(Permission.WRITE in user_perms)    # True
print(Permission.EXECUTE in user_perms)  # False
```

### 11. `collections.ChainMap`

`ChainMap` groups multiple dictionaries into a single unified mapping without copying data. Lookups search each dictionary in order (first match wins), while writes modify only the first dictionary in the chain—ideal for layered configurations (CLI args -> env vars -> defaults) or nested variable scopes.

```python
from collections import ChainMap

defaults = {"theme": "light", "retries": 3}
env_vars = {"theme": "dark"}
cli_args = {"timeout": 10}

config = ChainMap(cli_args, env_vars, defaults)
print(config["theme"])    # dark (from env_vars)
print(config["retries"])  # 3 (from defaults)
```

### 12. `types.MappingProxyType`

`MappingProxyType` wraps an existing dictionary in a read-only proxy view. Consumers can read keys, iterate, and check membership, but any attempt to mutate the proxy raises a `TypeError`.

```python
from types import MappingProxyType

raw_settings = {"theme": "dark", "debug": False}
readonly_settings = MappingProxyType(raw_settings)

print(readonly_settings["theme"])  # dark
# readonly_settings["theme"] = "light"  # TypeError: 'mappingproxy' object does not support item assignment
```

### 13. `__missing__` in `dict` Subclasses

When you subclass `dict` and define `__missing__(self, key)`, Python automatically invokes it whenever `d[key]` fails to find `key` (note: `.get(key)` does not trigger `__missing__`). This lets you build custom fallback or computed dictionaries without `collections.defaultdict`.

```python
class FallbackDict(dict):
    def __missing__(self, key: str) -> str:
        return f"<{key}: not configured>"

cfg = FallbackDict(host="localhost")
print(cfg["host"])  # localhost
print(cfg["port"])  # <port: not configured>
```

---

## Part 2: Static Typing, Runtime Dispatch & Pattern Matching (#14–#23)

### 14. `functools.singledispatch` & `functools.singledispatchmethod`

`@singledispatch` turns a function into a generic dispatcher that routes execution at runtime based on the type of its **first argument**. For methods inside classes (where the first argument is `self`), use `@singledispatchmethod` so dispatch occurs on the second argument.

```python
from functools import singledispatch, singledispatchmethod

@singledispatch
def serialize(val):
    raise TypeError(f"Unsupported type: {type(val)}")

@serialize.register
def _(val: int) -> str:
    return f"int:{val}"

@serialize.register
def _(val: list) -> str:
    return f"list[{len(val)}]"

class Processor:
    @singledispatchmethod
    def handle(self, arg):
        return f"default:{arg}"

    @handle.register
    def _(self, arg: int) -> str:
        return f"method-int:{arg}"

print(serialize(42))            # int:42
print(Processor().handle(99))   # method-int:99
```

### 15. `typing.overload`

`@overload` allows you to declare multiple input-to-return-type signatures for a single function so static type checkers (MyPy, Pyright) and IDEs know the exact return type for each input type. `@overload` definitions contain no code (`...`) and are completely erased at runtime.

```python
from typing import overload, Union

@overload
def parse_id(raw: int) -> str: ...
@overload
def parse_id(raw: str) -> int: ...

def parse_id(raw: Union[int, str]) -> Union[str, int]:
    if isinstance(raw, int):
        return str(raw)
    return len(raw)
```

### 16. Unified Dispatch Class Pattern (`@overload` + `@singledispatch`)

You **cannot** stack `@overload` and `@singledispatch` directly on the same function (`TypeError: @overload can only be used with function stubs`). However, you can get both static type inference and runtime dispatch by declaring `@overload` stubs first, followed by a `@singledispatch` implementation—or by encapsulating both inside a callable class using `__call__`:

```python
from functools import singledispatch
from typing import Union, overload

class OverloadDispatch:
    @overload
    def __call__(self, x: int) -> str: ...
    @overload
    def __call__(self, x: str) -> int: ...
    @overload
    def __call__(self, x: float) -> bool: ...

    def __init__(self) -> None:
        @singledispatch
        def core(x) -> Union[str, int, bool]:
            raise TypeError(f"Unsupported type: {type(x)}")

        @core.register
        def _(x: int) -> str:
            return f"int:{x}"

        @core.register
        def _(x: str) -> int:
            return len(x)

        @core.register
        def _(x: float) -> bool:
            return x > 0

        self.core = core

    def __call__(self, x) -> Union[str, int, bool]:
        return self.core(x)

handler = OverloadDispatch()
print(handler(42))       # int:42 (IDE knows return type is str)
print(handler("hello"))  # 5      (IDE knows return type is int)
print(handler(3.14))     # True   (IDE knows return type is bool)
```

### 17. `typing.TypeGuard`

`TypeGuard[T]` tells static type checkers that if a predicate function returns `True`, the inspected variable should be narrowed to type `T` inside the `if` branch.

```python
from typing import TypeGuard

def is_str_list(val: list[object]) -> TypeGuard[list[str]]:
    return all(isinstance(x, str) for x in val)

items: list[object] = ["alpha", "beta"]
if is_str_list(items):
    # Static type checkers now treat `items` as list[str]
    print(", ".join(items).upper())  # ALPHA, BETA
```

### 18. `typing.Literal` + Structural `match` (Python 3.10+)

`Literal` restricts function parameters to exact fixed values at the static analysis level. Pairing it with Python 3.10's `match`/`case` statement (PEP 634) produces clean, exhaustive dispatch for commands, state machines, and nested payloads.

```python
from typing import Literal

def move(direction: Literal["left", "right"]) -> None:
    match direction:
        case "left":
            print("Moving left")
        case "right":
            print("Moving right")

def handle_event(payload: dict) -> None:
    match payload:
        case {"status": "ok", "data": value}:
            print("Received:", value)
        case {"status": "error", "code": code}:
            print("Failed with code:", code)
```

### 19. `typing.Annotated`

`Annotated[T, metadata1, metadata2, ...]` attaches arbitrary runtime metadata to a type annotation without changing how static type checkers treat `T`. Frameworks like FastAPI and Pydantic v2 inspect this metadata to drive dependency injection, validation rules, and OpenAPI docs.

```python
from typing import Annotated, get_type_hints

PositiveInt = Annotated[int, "must be > 0", {"min": 1}]

def set_port(port: PositiveInt) -> None:
    pass

print(get_type_hints(set_port, include_extras=True))
# {'port': typing.Annotated[int, 'must be > 0', {'min': 1}]}
```

### 20. `typing.NewType`

`NewType("UserId", int)` creates a distinct nominal type for static type checkers so you cannot accidentally pass a raw `int` or `OrderId` where a `UserId` is expected. At runtime, `UserId(123)` is simply an identity function returning `123` with zero wrapper overhead.

```python
from typing import NewType

UserId = NewType("UserId", int)
uid = UserId(123)

print(uid)              # 123
print(type(uid))        # <class 'int'>
print(UserId.__name__)  # UserId
```

### 21. `typing._SpecialForm`

Internal typing constructs like `Any`, `Union`, and `Optional` are instances of `typing._SpecialForm`—callable, subscriptable objects that bypass normal class behavior. Knowing how `_SpecialForm` works explains how Python's `typing` module implements custom type expressions.

```python
from typing import _SpecialForm

@_SpecialForm
def ChaosType(self, parameters):
    return f"Chaos[{parameters}]"

print(ChaosType[int])  # Chaos[<class 'int'>]
```

### 22. `typing.Self` & `typing.Never` (Python 3.11+)

`typing.Self` eliminates `TypeVar` boilerplate when annotating methods (like builders or `@classmethod` constructors) that return an instance of the enclosing class or subclass. `typing.Never` marks functions that never return normally (e.g., always raise or exit).

```python
from typing import Self, Never

class QueryBuilder:
    def limit(self, n: int) -> Self:
        return self

def abort(msg: str) -> Never:
    raise RuntimeError(msg)
```

### 23. `__annotations__`

Every function, class, and module stores its raw type annotations in a live `__annotations__` dictionary at runtime. FastAPI, Pydantic, and `dataclasses` read `__annotations__` directly to inspect fields and build schemas dynamically.

```python
def greet(name: str, times: int = 1) -> str:
    return name * times

print(greet.__annotations__)
# {'name': <class 'str'>, 'times': <class 'int'>, 'return': <class 'str'>}
```

---

## Part 3: Context Managers, Resource Lifecycles & Scoped State (#24–#34)

### 24. `contextlib.contextmanager`

`@contextmanager` turns a generator function with a single `yield` into a context manager without writing a class with `__enter__` and `__exit__`. Everything before `yield` runs on entry; everything after `yield` (ideally wrapped in `try...finally`) runs on exit.

```python
from contextlib import contextmanager

@contextmanager
def timer_block(label: str):
    print(f"[{label}] start")
    try:
        yield
    finally:
        print(f"[{label}] end")

with timer_block("job"):
    print("running...")
```

### 25. `contextlib.ContextDecorator`

Subclassing `ContextDecorator` lets a class-based context manager work **both** in a `with` statement and as a `@decorator` on functions—while preserving stateful attributes on the instance.

```python
from contextlib import ContextDecorator

class trace_block(ContextDecorator):
    def __init__(self, name: str):
        self.name = name

    def __enter__(self):
        print(f"Entering {self.name}")
        return self

    def __exit__(self, exc_type, exc, tb):
        print(f"Exiting {self.name}")
        return False

@trace_block("decorated_fn")
def work():
    print("Inside function")

work()
```

### 26. `contextlib.suppress` & `contextlib.redirect_stdout`

Built-in utility context managers that replace noisy `try...except: pass` blocks and manual `sys.stdout` swapping with clean, self-documenting `with` blocks.

```python
import io
from contextlib import suppress, redirect_stdout

with suppress(FileNotFoundError):
    open("missing_file.txt")  # Safely ignored

buf = io.StringIO()
with redirect_stdout(buf):
    print("Captured output")

print(buf.getvalue().strip())  # Captured output
```

### 27. `contextlib.ExitStack` & `AsyncExitStack`

`ExitStack` solves dynamic context management when you do not know how many resources you will open until runtime (such as opening $N$ files in a loop or conditionally applying `suppress()`). It unwinds all entered contexts in strict LIFO order, even if an exception is raised partway through.

```python
from contextlib import ExitStack, suppress

filenames = ["a.txt", "b.txt", "c.txt"]
with ExitStack() as stack:
    stack.enter_context(suppress(FileNotFoundError))
    files = [stack.enter_context(open(fn)) for fn in filenames]
```

### 28. `ExitStack.enter_context()`

Takes any context manager object, executes its `__enter__()` method immediately, registers its `__exit__()` method on the stack, and returns whatever `__enter__()` produced.

### 29. `ExitStack.callback()`

Registers any arbitrary cleanup function and its arguments (`stack.callback(fn, *args, **kwargs)`) to run when the stack closes—eliminating the need to write dummy context manager classes for simple teardown steps like deleting temporary files or releasing locks.

```python
from contextlib import ExitStack

with ExitStack() as stack:
    stack.callback(print, "Cleanup B")
    stack.callback(print, "Cleanup A")
    print("Inside block")
# Output:
# Inside block
# Cleanup A
# Cleanup B
```

### 30. `ExitStack.push()`

Registers a raw `__exit__`-compatible function (`def custom_exit(exc_type, exc_val, tb): ...`) directly onto the stack when you already have low-level exit logic that does not belong to a full context manager object.

### 31. `ExitStack.close()`

Immediately unwinds all registered exits and callbacks in LIFO order. While `with ExitStack()` calls `close()` automatically on block exit, calling `stack.close()` manually lets you manage lifetimes across non-lexical scopes or async callbacks.

### 32. `ExitStack.pop_all()` & `_exit_callbacks`

`pop_all()` detaches all registered cleanup callbacks from the current stack (stored internally in `_exit_callbacks`) and transfers them to a **brand-new `ExitStack`**, leaving the original stack empty.

**Crucial distinction:** `pop_all()` does **not** execute `__exit__` or free any resources. It transfers cleanup responsibility to a new owner so you can extend resource lifetimes across function boundaries:

```python
from contextlib import ExitStack

def init_subsystems() -> ExitStack:
    temp_stack = ExitStack()
    temp_stack.callback(print, "Subsystem 1 torn down")
    temp_stack.callback(print, "Subsystem 2 torn down")
    # Transfer ownership to caller without running cleanups yet
    return temp_stack.pop_all()

with init_subsystems() as app_stack:
    print("Subsystems active and running")
# Cleanups run here when app_stack exits
```

### 33. `contextvars.ContextVar`

`ContextVar` provides isolated, context-local state that works seamlessly across both OS threads and `asyncio` tasks (unlike `threading.local()`, which leaks state across coroutines running on the same event-loop thread). FastAPI and Starlette rely on `ContextVar` to store per-request state.

```python
from contextvars import ContextVar

request_user: ContextVar[str] = ContextVar("request_user", default="anonymous")
token = request_user.set("amr")

print(request_user.get())  # amr
request_user.reset(token)
print(request_user.get())  # anonymous
```

### 34. `atexit`

`atexit.register(func, *args, **kwargs)` registers functions to execute automatically in LIFO order upon normal Python interpreter termination—commonly used for flushing telemetry buffers, closing persistent connections, or cleaning up lock files.

```python
import atexit

atexit.register(lambda: print("Interpreter shutting down cleanly."))
```

---

## Part 4: Functional Tools, Methods & Signature Controls (#35–#41)

### 35. `functools.partialmethod`

While `functools.partial` freezes arguments on standalone functions, `partialmethod` freezes arguments on **methods inside a class**, properly preserving descriptor binding (`self` / `cls`).

```python
from functools import partialmethod

class Greeter:
    def greet(self, name: str, style: str) -> str:
        return f"{style}, {name}!"

    hello = partialmethod(greet, style="Hello")
    hi = partialmethod(greet, style="Hi")

g = Greeter()
print(g.hello("Amr"))  # Hello, Amr!
print(g.hi("Amr"))     # Hi, Amr!
```

### 36. `functools.total_ordering`

Decorating a class with `@total_ordering` generates all remaining rich comparison methods (`<=`, `>`, `>=`) automatically as long as you implement `__eq__` and at least one ordering method (`__lt__`, `__le__`, `__gt__`, or `__ge__`).

```python
from functools import total_ordering

@total_ordering
class Version:
    def __init__(self, num: int):
        self.num = num

    def __eq__(self, other: object) -> bool:
        return isinstance(other, Version) and self.num == other.num

    def __lt__(self, other: "Version") -> bool:
        return self.num < other.num

print(Version(2) >= Version(1))  # True
print(Version(1) <= Version(1))  # True
```

### 37. `functools.lru_cache`

`@lru_cache(maxsize=128)` memoizes pure function calls in an in-memory Least Recently Used cache, turning exponential recursive algorithms into $O(n)$ lookups in a single line.

```python
from functools import lru_cache

@lru_cache(maxsize=None)
def fib(n: int) -> int:
    return n if n <= 1 else fib(n - 1) + fib(n - 2)

print(fib(35))           # 9227465
print(fib.cache_info())  # CacheInfo(hits=33, misses=36, maxsize=None, currsize=36)
```

### 38. `operator.attrgetter` & `operator.methodcaller`

`attrgetter` and `methodcaller` create fast, C-implemented callables for extracting attributes (including nested dotted paths like `"user.profile.age"`) or invoking methods by name—faster and cleaner than `lambda` expressions in `sorted()`, `map()`, and `min()`.

```python
from operator import attrgetter, methodcaller
from types import SimpleNamespace

users = [SimpleNamespace(name="Ziad", age=30), SimpleNamespace(name="Amr", age=22)]
print(sorted(users, key=attrgetter("age"))[0].name)  # Amr

words = ["  hello ", " world  "]
print(list(map(methodcaller("strip"), words)))       # ['hello', 'world']
```

### 39. Positional-Only (`/`) & Keyword-Only (`*`) Parameters

Using `/` and `*` in function signatures gives library authors strict control over public APIs: parameters before `/` can only be passed positionally (preventing callers from breaking when you rename internal parameter names), while parameters after `*` must be passed by keyword.

```python
def connect(host: str, port: int, /, *, timeout: float = 5.0) -> str:
    return f"{host}:{port} (timeout={timeout})"

print(connect("localhost", 8080, timeout=2.5))  # Valid
# connect(host="localhost", port=8080)          # TypeError: positional-only
# connect("localhost", 8080, 2.5)               # TypeError: keyword-only
```

### 40. `Ellipsis` (`...`)

`Ellipsis` (`...`) is a built-in singleton object used as an alternative to `pass`, in `@overload` stubs, for multi-dimensional array slicing in NumPy (`arr[..., 0]`), and as a custom sentinel in `__getitem__`.

```python
class Grid:
    def __getitem__(self, item):
        if item is Ellipsis:
            return "All dimensions selected"
        return item

print(Grid()[...])  # All dimensions selected
```

### 41. `warnings.warn_explicit()`

Unlike `warnings.warn()`, which reports the immediate caller's location, `warn_explicit()` lets you specify the exact `filename`, `lineno`, and `module` displayed in the warning—essential when building linters, compilers, or template engines.

```python
import warnings

warnings.warn_explicit(
    "Deprecated template syntax",
    category=UserWarning,
    filename="template.html",
    lineno=42
)
# template.html:42: UserWarning: Deprecated template syntax
```

---

## Part 5: Metaprogramming, Dunder Magic & Dynamic Classes (#42–#63)

### 42. `__slots__` (and the `__dict__` Co-existence Trick)

By default, every Python object stores attributes in a per-instance `__dict__`, which consumes significant RAM. Defining `__slots__ = ("x", "y")` replaces `__dict__` with compact fixed-offset C descriptors, cutting memory usage and speeding up attribute access.

**Pro Trick:** If you want slotted memory efficiency for known hot attributes while still allowing arbitrary dynamic attributes, include `"__dict__"` inside `__slots__`:

```python
class Point:
    __slots__ = ("x", "y")
    def __init__(self, x: int, y: int):
        self.x = x
        self.y = y

class HybridPoint:
    __slots__ = ("x", "__dict__")
    def __init__(self, x: int):
        self.x = x

hp = HybridPoint(10)
hp.extra = "allowed"  # Stored in __dict__, while `x` uses a fast slot
```

### 43. `__class_getitem__`

Implementing `__class_getitem__(cls, item)` on any class makes the class itself subscriptable (`MyBox[int]`), enabling custom generic types, validation wrappers, and DSLs without inheriting from `typing.Generic`.

```python
class MyBox:
    def __class_getitem__(cls, item):
        return f"MyBox[{item.__name__}]"

print(MyBox[int])  # MyBox[int]
```

### 44. `__init_subclass__`

Introduced in PEP 487, `__init_subclass__(cls, **kwargs)` is automatically invoked on a base class whenever a subclass is created. It replaces 90% of traditional metaclass use cases—such as plugin registration, subclass validation, and keyword class arguments—with zero metaclass conflicts.

```python
class PluginBase:
    registry: dict[str, type] = {}

    def __init_subclass__(cls, plugin_name: str, **kwargs):
        super().__init_subclass__(**kwargs)
        PluginBase.registry[plugin_name] = cls

class AuthPlugin(PluginBase, plugin_name="auth"):
    pass

print(PluginBase.registry)  # {'auth': <class '__main__.AuthPlugin'>}
```

### 45. `__set_name__` (Descriptor Protocol)

When a descriptor instance is assigned to a class attribute, Python automatically calls `descriptor.__set_name__(owner_class, attribute_name)`. `dataclasses`, `attrs`, and Pydantic use this hook so field descriptors know their own attribute names without duplicating strings.

```python
class ValidatedField:
    def __set_name__(self, owner, name: str):
        self.public_name = name
        self.private_name = f"_{name}"

    def __get__(self, obj, objtype=None):
        return getattr(obj, self.private_name)

    def __set__(self, obj, value):
        if value < 0:
            raise ValueError(f"{self.public_name} must be >= 0")
        setattr(obj, self.private_name, value)

class Product:
    price = ValidatedField()

p = Product()
p.price = 50
print(p.price)  # 50
```

### 46. `__prepare__` (Metaclass Namespace Hook)

Defined as a `@classmethod` on a metaclass, `__prepare__(metacls, name, bases)` returns the mapping object used as the local namespace while executing the class body—letting you pre-populate variables, track definition order, or detect duplicate attribute names.

```python
class PrepopulatedMeta(type):
    @classmethod
    def __prepare__(metacls, name, bases):
        return {"injected_constant": 42}

class Demo(metaclass=PrepopulatedMeta):
    computed = injected_constant * 2

print(Demo.computed)  # 84
```

### 47. `__mro_entries__`

Defined in PEP 560, `__mro_entries__(self, bases)` allows a non-class object placed inside a class's base list to dynamically resolve and inject actual base classes into the Method Resolution Order (MRO) at class creation time.

```python
class DynamicDictMixin:
    def __mro_entries__(self, bases):
        return (dict,)

class MySmartDict(DynamicDictMixin()):
    pass

d = MySmartDict(a=1)
print(isinstance(d, dict), d["a"])  # True 1
```

### 48. `__subclasshook__` (with `abc.ABCMeta`)

`__subclasshook__(cls, subclass)` lets an Abstract Base Class customize `issubclass(C, MyABC)` and `isinstance(obj, MyABC)` using structural duck typing—so any class implementing the required methods is treated as a virtual subclass without explicit inheritance.

```python
from abc import ABC

class Runnable(ABC):
    @classmethod
    def __subclasshook__(cls, subclass):
        return hasattr(subclass, "run") and callable(subclass.run)

class Worker:
    def run(self):
        pass

print(issubclass(Worker, Runnable))    # True (no inheritance needed!)
print(isinstance(Worker(), Runnable))  # True
```

### 49. `__match_args__`

Defining `__match_args__ = ("x", "y")` on a custom class tells Python's structural pattern matcher (`match`/`case`) which attributes correspond to positional arguments in class patterns (`case Point(1, y):`).

```python
class Point:
    __match_args__ = ("x", "y")
    def __init__(self, x: int, y: int):
        self.x = x
        self.y = y

p = Point(1, 99)
match p:
    case Point(1, y):
        print(f"Matched x=1, y={y}")  # Matched x=1, y=99
```

### 50. `type()` vs. `types.new_class()`

Both create classes dynamically at runtime, but `type(name, bases, dict)` only accepts a static attribute dictionary, whereas `types.new_class(name, bases, kwds, exec_body)` executes a full class body callback and honors metaclass `__prepare__`.

```python
from types import new_class

def populate_body(ns: dict) -> None:
    ns["answer"] = 42
    ns["double"] = lambda self: self.answer * 2

DynamicCls = new_class("DynamicCls", (object,), exec_body=populate_body)
print(DynamicCls().double())  # 84
```

### 51. `__classcell__`

When a method inside a class uses zero-argument `super()`, the Python compiler injects a free variable named `__classcell__` into the class body namespace so the `type` constructor can bind the closure cell to the newly created class. If you build classes dynamically via `exec()` + `type()`, you must preserve `__classcell__` from the executed namespace or `super()` will fail with `RuntimeError: super(): __class__ cell not found`.

### 52. `builtins.__build_class__`

Every `class` statement in Python compiles down to a call to `builtins.__build_class__`. Wrapping this function lets you intercept, log, or instrument every class creation across an entire Python process.

```python
import builtins

_orig_build_class = builtins.__build_class__

def audited_build_class(func, name, *args, **kwargs):
    print(f"[Audit] Building class: {name}")
    return _orig_build_class(func, name, *args, **kwargs)

builtins.__build_class__ = audited_build_class

class Sample:
    pass
# [Audit] Building class: Sample
```

### 53. Metaclass `__new__` & `__call__`

Overriding `__new__` on a `type` subclass lets you transform a class's namespace *before* the class object is constructed. Overriding `__call__` on a metaclass intercepts calls to the class itself (`MyClass()`), enabling singletons, object pools, or custom instantiation pipelines.

```python
class SingletonMeta(type):
    _instances: dict = {}
    def __call__(cls, *args, **kwargs):
        if cls not in cls._instances:
            cls._instances[cls] = super().__call__(*args, **kwargs)
        return cls._instances[cls]

class Config(metaclass=SingletonMeta):
    pass

print(Config() is Config())  # True
```

### 54. `types.FunctionType` & `types.CodeType`

Functions in Python are first-class objects backed by compiled `CodeType` bytecode objects (`fn.__code__`). Using `CodeType.replace()` and `types.FunctionType()`, you can synthesize or rewrite functions at the bytecode level at runtime.

```python
import types

template = lambda: 1
# Replace constant 1 with 42 in the bytecode constants table
new_code = template.__code__.replace(co_consts=(None, 42))
forged_fn = types.FunctionType(new_code, {})

print(forged_fn())  # 42
```

### 55. `__sizeof__`

Implementing `__sizeof__(self) -> int` customizes the byte count returned by `sys.getsizeof(obj)`—useful when a Python wrapper holds external C buffers or hidden memory allocations that CPython's default object header calculation would miss.

```python
import sys

class BufferedBlob(list):
    def __sizeof__(self) -> int:
        return super().__sizeof__() + 4096

print(sys.getsizeof(BufferedBlob()))  # 4152 (56 base + 4096 buffer)
```

### 56. `__reduce__` & `__reduce_ex__`

`__reduce__` gives you complete control over how `pickle` serializes and reconstructs an object by returning a `(callable, args_tuple)` pair that `pickle.loads()` executes to rebuild the instance.

```python
import pickle

class GreeterOnUnpickle:
    def __reduce__(self):
        return (print, ("Reconstructed from pickle!",))

payload = pickle.dumps(GreeterOnUnpickle())
pickle.loads(payload)  # Reconstructed from pickle!
```

### 57. `__getnewargs__` & `__getstate__`

For finer-grained `pickle` control without replacing the constructor callable, `__getnewargs__()` supplies positional arguments passed to `__new__` during unpickling, while `__getstate__()` / `__setstate__()` control which instance attributes are serialized (helpful for excluding open file handles or locks).

### 58. `__dir__`

Defining `__dir__(self)` overrides the list of names returned by `dir(obj)`, customizing interactive REPL autocomplete and hiding internal implementation attributes.

```python
class CleanAPI:
    def _secret(self): pass
    def public_run(self): pass
    def __dir__(self):
        return ["public_run"]

print(dir(CleanAPI()))  # ['public_run']
```

### 59. `__index__`

Implementing `__index__(self) -> int` allows a custom object to be losslessly converted into an integer wherever CPython requires an exact integer index—such as list slicing (`items[obj]`), `bin(obj)`, `hex(obj)`, and `range(obj)`.

```python
class Offset:
    def __init__(self, n: int):
        self.n = n
    def __index__(self) -> int:
        return self.n

nums = [10, 20, 30]
print(nums[Offset(1)])   # 20
print(hex(Offset(255)))  # 0xff
```

### 60. `__format__`

`__format__(self, format_spec: str)` hooks directly into `f"{obj:spec}"` and `format(obj, spec)`, enabling custom domain-specific formatting mini-languages on your classes.

```python
class Money:
    def __init__(self, amount: float):
        self.amount = amount
    def __format__(self, spec: str) -> str:
        if spec == "usd":
            return f"${self.amount:,.2f}"
        return str(self.amount)

print(f"{Money(1250.5):usd}")  # $1,250.50
```

### 61. `__round__`

Implementing `__round__(self, ndigits=None)` lets custom numeric or measurement types respond natively to Python's built-in `round()` function.

### 62. Dynamic `__doc__ = property(...)`

Because `__doc__` lookup on instances goes through descriptors, assigning `__doc__ = property(lambda self: ...)` on a class computes an instance's docstring dynamically at runtime.

### 63. Dynamic `exec()` Function Factories

Template engines (like Jinja2) and ORM query compilers generate Python source strings at runtime and compile them via `exec()` into isolated `locals` dictionaries to eliminate interpretation overhead inside tight loops.

```python
def make_adder(offset: int):
    ns: dict = {}
    exec(f"def add(x): return x + {offset}", {}, ns)
    return ns["add"]

add_ten = make_adder(10)
print(add_ten(5))  # 15
```

---

## Part 6: Introspection, Tracing, Debugging & Frame Internals (#64–#78)

### 64. `dis.dis()`

The `dis` module disassembles Python functions, methods, or code strings into human-readable CPython bytecode instructions—essential for verifying compiler optimizations and understanding how Python executes expressions under the hood.

```python
import dis

def add(x: int, y: int) -> int:
    return x + y

dis.dis(add)
```

### 65. `inspect.signature()` & `inspect.BoundArguments`

`inspect.signature()` extracts full parameter metadata (names, kinds, defaults, annotations) from any callable. Calling `sig.bind(*args, **kwargs)` produces a `BoundArguments` object that maps incoming arguments to parameter names without actually executing the function—the core mechanism behind dependency injection frameworks and custom decorators.

```python
import inspect

def endpoint(user_id: int, active: bool = True):
    pass

sig = inspect.signature(endpoint)
bound = sig.bind(42)
bound.apply_defaults()
print(bound.arguments)  # {'user_id': 42, 'active': True}
```

### 66. `sys.intern()`

`sys.intern(string)` enters a string into CPython's global interned string table. Interned strings share a single memory allocation and can be compared by pointer identity (`a is b`) in $O(1)$ time instead of character-by-character equality—widely used in tokenizers, parsers, and symbol tables.

```python
import sys

a = sys.intern("long_identifier_token")
b = sys.intern("".join(["long_", "identifier_", "token"]))
print(a is b)  # True
```

### 67. `sys._getframe()` & Frame Walking (`f_locals`, `f_globals`, `f_back`)

`sys._getframe(depth)` returns the live CPython execution frame object at the specified stack depth (`0` = current frame, `1` = caller). Inspecting `frame.f_code.co_name`, `f_locals`, `f_globals`, `f_back`, and `f_lineno` enables dynamic logging, debuggers, and caller introspection.

```python
import sys

def who_called_me() -> str:
    caller_frame = sys._getframe(1)
    return f"{caller_frame.f_code.co_name} (line {caller_frame.f_lineno})"

def run_task():
    print("Called from:", who_called_me())

run_task()  # Called from: run_task (line 8)
```

### 68. Writable `frame.f_lineno` (Debugger Jump Hack)

Inside a `sys.settrace()` trace function, `frame.f_lineno` is actually writable—allowing interactive debuggers (like `pdb`'s `jump` command) to skip lines or rewind execution within the current function frame at runtime.

### 69. `sys._current_frames()`

Returns a dictionary mapping every active thread ID (`thread_id`) to that thread's topmost execution frame—allowing production watchdog threads to dump stack traces of deadlocked or stalled worker threads without stopping the process.

```python
import sys

for tid, frame in sys._current_frames().items():
    print(f"Thread {tid}: currently in {frame.f_code.co_name}")
```

### 70. `sys.settrace()` & `sys.gettrace()`

`sys.settrace(tracefunc)` installs a global trace hook invoked on every `'call'`, `'line'`, `'return'`, and `'exception'` event. Beyond powering `pdb` and `coverage.py`, `settrace` can inspect or dynamically reroute function calls at runtime.

```python
import sys

def call_router(frame, event, arg):
    if event == "call" and frame.f_code.co_name == "dangerous":
        frame.f_globals["dangerous"] = safe_version
    return call_router

def dangerous(): print("Unsafe!")
def safe_version(): print("Safe!")

sys.settrace(call_router)
dangerous()
sys.settrace(None)
dangerous()  # Prints: Safe!
```

### 71. `sys.setprofile()`

Similar to `sys.settrace()`, `sys.setprofile()` hooks function calls and returns (including C-extension calls) without firing on every individual line—making it far faster for deterministic profilers (`cProfile` / `profile`).

### 72. `sys.setrecursionlimit()`

Adjusts CPython's maximum call stack depth (default `1000`) via `sys.setrecursionlimit(2000)`—necessary when traversing deeply nested ASTs, JSON trees, or recursive parsers.

### 73. `sys.set_coroutine_origin_tracking_depth()`

Configures how many stack frames CPython captures when a coroutine object is created (`sys.set_coroutine_origin_tracking_depth(10)`), dramatically improving traceback diagnostics when debugging unawaited coroutines in large `asyncio` applications.

### 74. `traceback.print_stack()`

Prints the complete active call stack to `stderr` (or a specified file) at any point during execution without raising an exception.

### 75. `faulthandler`

`faulthandler.enable()` installs low-level signal handlers that dump Python stack traces even when C extensions trigger fatal segmentation faults (`SIGSEGV`), `SIGFPE`, or `SIGABRT`—where normal Python `try...except` blocks never run.

### 76. `tracemalloc`

Built-in memory profiler that tracks CPython memory blocks down to the exact filename and line number where they were allocated, allowing you to diff snapshots and pinpoint memory leaks in production.

```python
import tracemalloc

tracemalloc.start()
data = [i for i in range(100_000)]
current, peak = tracemalloc.get_traced_memory()
print(f"Current: {current / 1024:.1f} KB, Peak: {peak / 1024:.1f} KB")
tracemalloc.stop()
```

### 77. `gc.get_referrers()`

Queries CPython's cyclic garbage collector to return every object currently holding a direct reference to a target object—invaluable for diagnosing why an object is not being garbage collected.

### 78. Code Object Internals (`co_consts`, `co_varnames`, `co_cellvars`, `__closure__`)

Every Python function exposes its compiled metadata through `__code__` and `__closure__`, letting static analysis tools inspect constants, local variables, and closed-over variables directly.

```python
def make_multiplier(factor: int):
    def multiply(x: int) -> int:
        return x * factor
    return multiply

fn = make_multiplier(7)
print(fn.__code__.co_varnames)               # ('x',)
print(fn.__closure__[0].cell_contents)       # 7
```

---

## Part 7: Runtime Execution, AST, Binary I/O & Low-Level Modules (#79–#93)

### 79. `types.coroutine` & Legacy Generator-Based Coroutines

Before `async`/`await` syntax was introduced in Python 3.5, coroutines were written using generators (`yield`). Decorating a generator with `@types.coroutine` makes it awaitable inside modern `async def` functions, bridging legacy async libraries (`gevent`, `greenlet`, `trio`) with `asyncio`.

```python
import asyncio
from types import coroutine

@coroutine
def legacy_step():
    yield
    return "done"

async def main():
    print(await legacy_step())

asyncio.run(main())  # done
```

### 80. `asyncio` Event Loop & Reactive Concurrency

Python's built-in `asyncio` module provides a single-threaded, cooperative event loop for high-concurrency network I/O, structured task groups, and reactive streams—pairing directly with `ContextVar` and `AsyncExitStack`.

### 81. `signal`

The `signal` module lets Python intercept asynchronous OS signals like `SIGINT` (`Ctrl+C`) and `SIGTERM` for graceful shutdowns, or schedule execution timeouts on Unix systems via `signal.alarm()`.

```python
import signal

def on_interrupt(signum, frame):
    print(f"Gracefully handling signal {signum}")

signal.signal(signal.SIGINT, on_interrupt)
```

### 82. `ast.NodeVisitor`, `ast.NodeTransformer` & `ast.literal_eval()`

The `ast` module parses Python source code into an Abstract Syntax Tree:
* **`ast.literal_eval()`**: Safely parses strings containing Python literals (dicts, lists, tuples, numbers, strings) without executing arbitrary code like `eval()`.
* **`ast.NodeVisitor` / `ast.NodeTransformer`**: Traverse or rewrite Python AST nodes programmatically to build linters, security scanners, or custom transpilers.

```python
import ast

safe_data = ast.literal_eval("{'x': [1, 2, 3], 'ok': True}")
print(safe_data["x"])  # [1, 2, 3]
```

### 83. `compile()` & Scoped `eval()` / `exec()`

`compile(source, filename, mode)` compiles Python source code or an AST into a reusable bytecode `CodeType` object (`mode="eval"` for expressions, `"exec"` for statements). Passing explicit `globals` and `locals` dictionaries to `eval()` / `exec()` creates sandboxed evaluation scopes for DSLs and rule engines.

```python
code_obj = compile("x * 2 + y", "<dsl>", "eval")
print(eval(code_obj, {"__builtins__": {}}, {"x": 10, "y": 5}))  # 25
```

### 84. `tokenize` & `token`

Provides a lexical scanner for Python source code, breaking scripts into exact `(token_type, token_string, start_pos, end_pos, line)` tuples—used by code formatters (`black`), auto-documenters, and refactoring tools.

### 85. `code.InteractiveConsole` & `codeop.Compile()`

* **`code.InteractiveConsole`**: Embeds a full interactive Python REPL inside a running application (useful for live admin debug shells).
* **`codeop.Compile()`**: Safely compiles partial multi-line Python statements, distinguishing incomplete blocks (waiting for indentation) from genuine syntax errors.

### 86. `importlib.util.spec_from_loader()`, `importlib.abc.Loader` & `__import__()`

Python's import machinery is completely programmable in pure Python. By implementing `importlib.abc.Loader` and `spec_from_loader()`, you can load modules directly from databases, encrypted archives, or remote APIs—or hook `builtins.__import__()` to audit imports at runtime.

### 87. `runpy.run_module()`

Locates and executes a module programmatically in the exact same way `python -m <module>` does from the command line, returning the module's executed globals dictionary.

### 88. `array.array`

Stores homogeneous C-typed numeric values (`'i'`, `'d'`, `'f'`) in contiguous memory—consuming a fraction of the RAM required by standard Python `list` objects of boxed `int`/`float` pointers.

```python
from array import array

nums = array("i", [10, 20, 30, 40])
print(nums.buffer_info())  # (memory_address, 4)
```

### 89. `struct`

Packs and unpacks Python values into fixed-layout C binary byte buffers (`struct.pack(">I4s", 1024, b"DATA")`)—indispensable for network protocols, binary file formats, and hardware communication.

### 90. `mmap`

Maps files directly into virtual memory (`mmap.mmap()`), allowing random-access reads and writes at OS page-cache speeds without loading multi-gigabyte files into Python heap memory.

### 91. `memoryview`

Exposes Python's buffer protocol so you can slice, cast, and manipulate underlying binary buffers (`bytes`, `bytearray`, `array`, `mmap`) with **zero memory copying**.

```python
buf = bytearray(b"ABCDEF")
view = memoryview(buf)
sub = view[2:4]
sub[:] = b"XY"
print(buf)  # bytearray(b'ABXYEF') — modified in place with zero copy
```

### 92. `weakref`, `marshal`, `ctypes` / `cffi`, `ThreadPoolExecutor`, `cython` & `byteplay`

* **`weakref`**: Creates weak references (`weakref.ref`, `WeakValueDictionary`) that do not increment an object's reference count—preventing memory leaks in caches and parent-child object graphs.
* **`marshal`**: Internal CPython binary serializer used for `.pyc` bytecode files (version-specific and unsafe for untrusted input).
* **`ctypes` & `cffi`**: Foreign Function Interfaces that load `.so` / `.dll` shared libraries and call raw C functions directly from Python without writing a C compiler extension.
* **`concurrent.futures.ThreadPoolExecutor` / `Executor.submit()`**: High-level worker pool returning `Future` objects for clean parallel I/O execution.
* **`cython`**: Compiles annotated Python code into native C extensions for C-level loop performance.
* **`byteplay`**: Classic third-party bytecode assembler/disassembler library used for programmatic bytecode manipulation and compiler experiments.

### 93. `zipapp`

Built into the standard library, `zipapp` bundles an entire multi-file Python application into a single self-contained executable `.pyz` archive (`python -m zipapp myapp -o myapp.pyz`) that runs anywhere a Python interpreter is installed.

---

## Quick Reference Decision Matrix

| Engineering Need | Recommended Hidden Diamond |
| :--- | :--- |
| Fast inline immutable record (no typing) | `collections.namedtuple` |
| Typed immutable record with defaults | `typing.NamedTuple` or `@dataclass(frozen=True)` |
| Quick dot-access mock / config bag | `types.SimpleNamespace` |
| Read-only view of an internal dict | `types.MappingProxyType` |
| Static type stubs + runtime polymorphism | `@overload` + `@singledispatch` (or `OverloadDispatch`) |
| Dynamic $N$-resource cleanup & ownership transfer | `contextlib.ExitStack` + `.pop_all()` |
| Async-safe per-request global state | `contextvars.ContextVar` |
| Plugin auto-registration without metaclasses | `__init_subclass__` + `__set_name__` |
| Memory-optimized instances with dynamic fallback | `__slots__ = ("field", "__dict__")` |
| Live production thread inspection & memory leaks | `sys._current_frames()`, `tracemalloc`, `faulthandler` |