import base64, hashlib, hmac, secrets, time
from cryptography.hazmat.primitives.ciphers.aead import AESGCM


def digest(s):
    return hashlib.sha256(s.encode()).hexdigest()


def password(p, salt=None):
    salt = salt or secrets.token_hex(16)
    return (
        salt
        + hashlib.scrypt(
            p.encode(),
            salt=bytes.fromhex(salt) if len(salt) == 32 else b"disabled",
            n=16384,
            r=8,
            p=1,
        ).hex()
    )


class Vault:
    def __init__(self, key):
        self.key = bytes.fromhex(key)
        assert len(self.key) == 32
        self.cipher = AESGCM(self.key)

    def seal(self, data, label):
        nonce = secrets.token_bytes(12)
        return nonce + self.cipher.encrypt(nonce, data, label.encode())

    def open(self, data, label):
        return self.cipher.decrypt(data[:12], data[12:], label.encode())

    def sign(self, value):
        return hmac.new(self.key, value.encode(), "sha256").hexdigest()

    def ticket(self, session, book, ttl=180):
        end = int(time.time()) + ttl
        return str(end) + "." + self.sign(f"{session}/{book}/{end}")

    def valid(self, s, book, t):
        end, _, sig = t.partition(".")
        return (
            end.isdecimal()
            and len(end) < 13
            and int(end) > time.time()
            and hmac.compare_digest(
                sig.encode(), self.sign(f"{s}/{book}/{end}").encode()
            )
        )

    def imprint(self, user, book, text):
        code = self.sign(f"{user}/{book}")[:16]
        bits = f"{int(code,16):064b}"
        mark = (
            "\u2063"
            + "".join("\u200c" if c == "1" else "\u200b" for c in bits)
            + "\u2063"
        )
        return mark + text.replace("\n\n", "\n\n" + mark)


def paginate(body):
    out = []
    while len(body) > 1900:
        cut = body.rfind(" ", 950, 1900)
        if cut < 0:
            cut = 1900
        out.append(body[:cut])
        body = body[cut:]
    return out + [body]


def hybrid(records, me, similarity):
    profiles = {}
    for r in records:
        profiles.setdefault(r["member"], {})[r["book"]] = 1 if r["saved"] else 0.35
    mine = profiles.get(me, {})
    scores = {}
    for who, items in profiles.items():
        if who == me:
            continue
        overlap = sum(min(mine[k], items[k]) for k in mine.keys() & items.keys()) / len(
            mine.keys() | items.keys()
        )
        for k, w in items.items():
            scores[k] = scores.get(k, 0) + overlap * w
    return {
        k: 0.65 * sim
        + 0.35 * scores.get(k, 0) / (1 + scores.get(k, 0))
        - int(k in mine)
        for k, sim in similarity.items()
    }
