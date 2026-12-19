from core import *
from cryptography.exceptions import InvalidTag

v = Vault("ab" * 32)
c = v.seal(b"novel", "a")
assert v.open(c, "a") == b"novel"
for bad, label in [(c, "b"), (c[:-1] + bytes([c[-1] ^ 1]), "a")]:
    try:
        v.open(bad, label)
        raise AssertionError()
    except InvalidTag:
        pass
t = v.ticket("s", 1)
assert (
    v.valid("s", 1, t)
    and not v.valid("x", 1, t)
    and not v.valid("s", 2, t)
    and not v.valid("s", 1, v.ticket("s", 1, -1))
)
assert v.imprint("a", 1, "test") != v.imprint("b", 1, "test")
assert "".join(paginate("word " * 3000)) == "word " * 3000
r = [dict(member=m, book=b, saved=True) for m, b in [("a", 1), ("b", 1), ("b", 2)]]
s = hybrid(r, "a", {1: 1, 2: 0.5, 3: 0.5})
assert s[2] > s[3] > s[1]
print("Core passed")
