import os, json, time, re, base64, io, uuid, secrets, hmac
from contextlib import asynccontextmanager
from pathlib import Path
from datetime import datetime, timezone
import boto3, httpx, psycopg, redis
from psycopg.rows import dict_row
from botocore.config import Config
from botocore.exceptions import ClientError
from fastapi import FastAPI, HTTPException, Request, Response, Depends
from PIL import Image
from embeddings import Encoder
from fastapi.staticfiles import StaticFiles
from core import Vault, password, paginate, digest, hybrid

E = os.environ
master = E["MASTER_KEY"]
if not re.fullmatch(r"[0-9a-fA-F]{64}", master):
    master = base64.b64decode(master, validate=True).hex()
if len(master) != 64 or len(E["ADMIN_PASSWORD"]) < 16 or E["ADMIN_PASSWORD"] == E["MASTER_KEY"]:
    raise RuntimeError("Use independent strong secrets for MASTER_KEY and ADMIN_PASSWORD.")
if E.get("PRODUCTION") == "true" and E.get("SECURE_COOKIE") != "true":
    raise RuntimeError("Production requires SECURE_COOKIE=true.")
vault = Vault(master)
cache = redis.Redis.from_url(E["REDIS_URL"], decode_responses=True,
                             socket_connect_timeout=5, socket_timeout=5)


s3 = boto3.client(
    "s3",
    endpoint_url=E["S3_URL"],
    aws_access_key_id=E["S3_USER"],
    aws_secret_access_key=E["S3_PASSWORD"],
    region_name=E.get("S3_REGION","us-east-1"),
    config=Config(signature_version="s3v4", s3={"addressing_style": "path"}),
)
bucket = E.get("S3_BUCKET","folio")
q = httpx.Client(
    base_url=E["QDRANT_URL"].rstrip("/") + "/collections/", timeout=60, trust_env=False,
    headers={"api-key": E["QDRANT_API_KEY"]} if E.get("QDRANT_API_KEY") else {}
)


def db():
    return psycopg.connect(E["DATABASE_URL"], row_factory=dict_row)


def check(ok, msg="Access denied", status=403):
    if not ok:
        raise HTTPException(status, msg)


def put(raw):
    k = uuid.uuid4().hex
    s3.put_object(Bucket=bucket, Key=k, Body=vault.seal(raw, k))
    return k


def get(k):
    return vault.open(s3.get_object(Bucket=bucket, Key=k)["Body"].read(), k)


def embed(text):
    key = "vec:" + digest(text)
    v = cache.get(key)
    if v:
        return json.loads(v)
    v = model.encode(text).tolist()
    cache.setex(key, 900, json.dumps(v))
    return v


def index(b, body):
    mean = model.book(b,body)
    q.put(
        "folio/points?wait=true",
        json={"points": [dict(id=b["id"], vector=mean)]},
    ).raise_for_status()


def publish(c, name, d):
    i = int(d.get("id") or 0)
    if i:
        check(
            c.execute(
                "select id from books where id=%s and author=%s for update", (i, name)
            ).fetchone()
        )
    for k, n in [("title", 100), ("genre", 40), ("summary", 600), ("body", 300000)]:
        check(
            isinstance(d.get(k), str) and d[k].strip() and len(d[k]) <= n,
            f"Check {k} (maximum {n} characters)",
            422,
        )
    for k in ("art", "cover"):
        if d.get(k):
            check(
                cache.get("asset:" + d[k]) == name
                or c.execute(
                    "select 1 from owned_assets where asset=%s and member=%s",
                    (d[k], name),
                ).fetchone()
                or c.execute(
                    "select id from books where author=%s and (cover=%s or art=%s)",
                    (name, d[k], d[k]),
                ).fetchone(),
                "Generate this image again",
            )
    args = (
        d["title"],
        d["genre"],
        d["summary"],
        put(d["body"].encode()),
        d.get("cover", ""),
        d.get("art", ""),
        bool(d.get("live")),
    )
    if i:
        b = c.execute(
            "update books set title=%s,genre=%s,summary=%s,object_key=%s,cover=%s,art=%s,live=%s,updated=now() where id=%s returning *",
            (*args, i),
        ).fetchone()
    else:
        b = c.execute(
            "insert into books(title,genre,summary,object_key,cover,art,live,author) values(%s,%s,%s,%s,%s,%s,%s,%s) returning *",
            (*args, name),
        ).fetchone()
    if b["live"]:
        index(b, d["body"])
    return {"id": b["id"]}


def model_init():
    global model
    model = Encoder()


@asynccontextmanager
async def lifespan(app):
    model_init()
    for attempt in range(60):
        try:
            cache.ping()
            if q.get("folio").status_code == 404:
                q.put(
                    "folio", json={"vectors": {"size": 384, "distance": "Cosine"}}
                ).raise_for_status()
            q.get("folio").raise_for_status()
            try:
                s3.head_bucket(Bucket=bucket)
            except ClientError:
                s3.create_bucket(Bucket=bucket)
            with db() as c:
                c.execute(Path("schema.sql").read_text())
                c.execute(
                    "insert into members(name,password,admin) values('admin',%s,true),('folio','!',false) on conflict do nothing",
                    (password(E["ADMIN_PASSWORD"]),),
                )
                for line in Path("stories.txt").read_text(encoding="utf8").splitlines():
                    title, genre, summary, body = line.split("|")
                    if c.execute(
                        "select id from books where author='folio' and title=%s",
                        (title,),
                    ).fetchone():
                        continue
                    publish(
                        c,
                        "folio",
                        dict(
                            title=title,
                            genre=genre,
                            summary=summary,
                            body=body.replace("~", "\n\n"),
                            live=True,
                        ),
                    )
            break
        except Exception as exc:
            print(type(exc).__name__, flush=True)
            if attempt == 59:
                raise
            time.sleep(3)
    yield


app = FastAPI(
    lifespan=lifespan,
    openapi_url=None if E.get("PRODUCTION") == "true" else "/openapi.json",
)


@app.middleware("http")
async def headers(req, call):
    if req.method == "POST" and req.headers.get("x-folio") != "1":
        return Response(status_code=403)
    r = await call(req)
    r.headers["Cache-Control"] = "private, no-store"
    return r


def session(req: Request):
    return digest(req.cookies.get("folio", ""))


def member(req: Request):
    name = cache.get("sid:" + session(req))
    check(name, "Please sign in", 401)
    name, _, ver = name.partition(":")
    with db() as c:
        u = c.execute(
            "select name,admin,email from members where name=%s and not blocked and session_version=%s",
            (name, int(ver or 0)),
        ).fetchone()
        check(u, "Account suspended", 401)
        return u


@app.get("/api/health")
def health():
    return {"ready": True, "edition": "leafmark-render-3.1", "storage":"external"}


from accounts import install

install(app, db, cache, vault, session, member)


@app.get("/api/home")
def home(search: str = "", u=Depends(member), suggest: bool = False):
    name = u["name"]
    with db() as c:
        books = c.execute(
            """select id,title,genre,summary,author,cover,saved,opened,position,shelf.updated as recent,books.updated as published,(select count(*) from shelf x where x.book=books.id and x.opened) readers,(select count(*) from reviews r where r.book=books.id) comments from books left join shelf on book=id and member=%s where live and not hidden order by books.updated desc""",
            (name,),
        ).fetchall()
        own = c.execute(
            "select id,title,live,hidden,genre,cover,(select count(*) from shelf where book=id and opened) readers from books where author=%s order by updated desc",
            (name,),
        ).fetchall()
        records = c.execute(
            "select member,book,saved from shelf join books on id=book where live and not hidden and (saved or opened)"
        ).fetchall()
        recovery = (
            [
                dict(
                    slot=row["slot"],
                    book=row["book"],
                    updated=row["updated"],
                    title=json.loads(
                        vault.open(bytes(row["snapshot"]), name + "/" + row["slot"])
                    )["title"],
                )
                for row in c.execute(
                    "select * from recoveries where member=%s order by updated desc",
                    (name,),
                ).fetchall()
            ]
            if not suggest
            else []
        )
        result = dict(
            **u,
            recovery=recovery,
            own=own,
            images=ready(artist()),
            artist=artist(),
            writer=writer(),
        )
        if u["admin"]:
            result["members"] = c.execute(
                "select name,blocked,admin from members order by name"
            ).fetchall()
            result["catalog"] = c.execute(
                "select id,title,author,hidden,(select count(*) from shelf where book=id and opened) readers from books where live order by updated desc"
            ).fetchall()
    ids = [b["id"] for b in books]
    mine = [r for r in records if r["member"] == name]
    search = search.strip()[:250]
    if ids and (mine or search):
        spec = {"limit": len(ids), "filter": {"must": [{"has_id": ids}]}}
        if search:
            spec["query"] = embed(search)
        else:
            pts = (
                q.post(
                    "folio/points",
                    json={"ids": [r["book"] for r in mine], "with_vector": True},
                )
                .raise_for_status()
                .json()["result"]
            )
            weights = {r["book"]: 1 if r["saved"] else 0.35 for r in mine}
            spec["query"] = [
                sum(p["vector"][i] * weights[p["id"]] for p in pts) for i in range(384)
            ]
        pts = (
            q.post("folio/points/query", json=spec)
            .raise_for_status()
            .json()["result"]["points"]
        )
        sims = {p["id"]: p["score"] for p in pts}
        if search:
            scores = {
                b["id"]: sims.get(b["id"], 0)
                + int(
                    search.lower()
                    in " ".join(
                        ("Leafmark Editions " if k == "author" and b[k] == "folio" else "") + b[k] for k in ["title", "genre", "author", "summary"]
                    ).lower()
                )
                for b in books
            }
            books = [b for b in books if scores[b["id"]] > 0.18]
        else:
            scores = hybrid(records, name, sims)
        books.sort(key=lambda b: -scores.get(b["id"], 0))
    if suggest:
        if not search:
            books.sort(key=lambda b: -b["readers"])
        return dict(books=books[:8])
    return dict(**result, books=books)


@app.post("/api/write")
def write(d: dict, u=Depends(member)):
    with db() as c:
        result = publish(c, u["name"], d)
        if d.get("slot"):
            c.execute(
                "delete from recoveries where member=%s and slot=%s",
                (u["name"], d["slot"]),
            )
        return result


@app.get("/api/image/{key}")
def image(key: str, u=Depends(member)):
    with db() as c:
        check(
            cache.get("asset:" + key) == u["name"]
            or c.execute(
                "select 1 from owned_assets where asset=%s and member=%s",
                (key, u["name"]),
            ).fetchone()
            or c.execute(
                "select id from books where (cover=%s or art=%s) and ((live and not hidden) or author=%s)",
                (key, key, u["name"]),
            ).fetchone()
        )
    return Response(get(key), media_type="image/png")


@app.post("/api/book/{i}/{op}")
def book(i: int, op: str, d: dict, req: Request, u=Depends(member)):
    n = u["name"]
    with db() as c:
        b = c.execute("select * from books where id=%s", (i,)).fetchone()
        check(b, "Book unavailable", 404)
        if op == "edit":
            check(b["author"] == n)
            return dict(**b, body=get(b["object_key"]).decode())
        if op == "hide":
            check(u["admin"])
            c.execute("update books set hidden=not hidden where id=%s", (i,))
            return {}
        check(b["live"] and not b["hidden"], "Book unavailable")
        c.execute(
            "insert into shelf(member,book) values(%s,%s) on conflict do nothing",
            (n, i),
        )
        args = (n, i)
        if op == "save":
            c.execute(
                "update shelf set saved=not saved where member=%s and book=%s", args
            )
        elif op == "mark":
            check(
                0 <= d["position"] <= 300000 and len(d["note"]) <= 10000,
                "Invalid bookmark",
                422,
            )
            c.execute(
                "update shelf set position=%s,note=%s,updated=now() where member=%s and book=%s",
                (d["position"], d["note"], *args),
            )
        elif op == "review":
            check(
                0 < len(d["comment"].strip()) <= 500, "Enter up to 500 characters", 422
            )
            c.execute(
                "insert into reviews values(%s,%s,%s) on conflict(member,book) do update set comment=excluded.comment",
                (*args, d["comment"]),
            )
        elif op == "remove":
            check(u["admin"] or n == d["member"])
            c.execute(
                "delete from reviews where member=%s and book=%s", (d["member"], i)
            )
        elif op == "ticket":
            return {"ticket": vault.ticket(session(req), i)}
        elif op == "read":
            check(
                vault.valid(session(req), i, d.get("ticket", "")),
                "Reading pass expired",
            )
            row = c.execute(
                "update shelf set opened=true,updated=now() where member=%s and book=%s returning position,note",
                args,
            ).fetchone()
            pages = paginate(get(b["object_key"]).decode())
            p = min(len(pages) - 1, max(0, int(d.get("page", row["position"]))))
            reviews = c.execute(
                "select member,comment from reviews where book=%s", (i,)
            ).fetchall()
            return dict(
                title=b["title"],
                art=b["art"],
                reviews=reviews,
                note=row["note"],
                page=p,
                count=len(pages),
                text=vault.imprint(n, i, pages[p]),
                stamp=n
                + " · "
                + datetime.now(timezone.utc).strftime("%d %b %Y %H:%M UTC"),
            )
        else:
            check(False)
    return {}


@app.post("/api/block")
def block(d: dict, u=Depends(member)):
    check(u["admin"])
    with db() as c:
        c.execute(
            "update members set blocked=not blocked where name=%s and not admin and name<>'folio'",
            (d["name"],),
        )
    return {}


from ai import generate, stream, writer, artist, ready, Chat
from fastapi.responses import StreamingResponse


def quota(name):
    for key, limit in [
        ("quota:" + name, 20),
        ("quota:all-users", int(E.get("AI_HOURLY_CAP", "120"))),
    ]:
        n = cache.incr(key)
        if n == 1:
            cache.expire(key, 3600)
        if n > limit:
            wait = max(1, cache.ttl(key))
            raise HTTPException(
                429,
                f"Leafmark AI limit reached. Retry in {wait} seconds.",
                headers={"Retry-After": str(wait)},
            )


@app.post("/api/chat")
def chat(d: Chat, u=Depends(member)):
    check(
        writer() in ("groq", "openai", "ollama") and ready(writer()),
        "Set the server credentials for " + writer() + " and restart the API.",
        503,
    )
    quota(u["name"])
    return StreamingResponse(
        stream(d),
        media_type="application/x-ndjson",
        headers={"X-Accel-Buffering": "no", "Cache-Control": "no-store, no-transform"},
    )


@app.post("/api/feedback")
def feedback(d: dict, u=Depends(member)):
    check(
        d.get("vote") in ("up", "down")
        and re.fullmatch("[a-f0-9-]{36}", d.get("id", "")),
        "Invalid vote",
        422,
    )
    cache.setex("vote:" + u["name"] + ":" + d["id"], 2592000, d["vote"])
    return {"saved": True}


@app.post("/api/assist")
def assist(d: dict, u=Depends(member)):
    check(
        isinstance(d.get("text"), str) and d["text"].strip(), "Add some text first", 422
    )
    check(d.get("task") in ("cover", "art"), "Use the chat endpoint for text", 422)
    quota(u["name"])
    result = generate(d["task"], d["text"])
    if isinstance(result, bytes):
        key = put(result)
        retain(key, u["name"])
        return {"key": key}
    return {"text": result}


from imports import extract, photo


@app.post("/api/import/{kind}")
def upload(kind: str, d: dict, u=Depends(member)):
    try:
        raw = base64.b64decode(d["file"], validate=True)
        if len(raw) > 8 * 1024 * 1024:
            raise ValueError()
        if kind == "image":
            data = photo(raw)
        else:
            return {"body": extract(raw, kind)}
    except Exception:
        raise HTTPException(
            422,
            "Use a readable, unprotected file up to 8 MB. Text limit 300,000 characters. Scanned PDFs need OCR. Images must be JPG, PNG or WebP up to 16 MP.",
        )
    key = put(data)
    retain(key, u["name"])
    return {"key": key}


@app.get("/api/tools")
def tools(u=Depends(member)):
    status = (
        artist() + " · " + ("configured" if ready(artist()) else "credentials needed")
    )
    writing = writer() + " · " + ("configured" if ready(writer()) else "API key needed")
    if writer() == "ollama":
        try:
            models = (
                httpx.get(
                    E.get("OLLAMA_URL", "http://host.docker.internal:11434")
                    + "/api/tags",
                    timeout=3,
                )
                .raise_for_status()
                .json()["models"]
            )
            name = E.get("OLLAMA_MODEL", "llama3.2")
            writing = (
                "Local model installed"
                if any(m["name"] in (name, name + ":latest") for m in models)
                else "Install " + name + " in Ollama"
            )
        except Exception:
            writing = "Ollama unreachable"
    return dict(writing=writing, images=status)


def retain(key, name):
    with db() as c:
        c.execute(
            "insert into owned_assets(asset,member) values(%s,%s) on conflict do nothing",
            (key, name),
        )
    cache.setex("asset:" + key, 86400, name)


@app.post("/api/recovery/{op}")
def recovery(op: str, d: dict, u=Depends(member)):
    name = u["name"]
    slot = d.get("slot", "")
    check(
        isinstance(slot, str) and re.fullmatch("[0-9a-f-]{36}", slot),
        "Invalid recovery slot",
        422,
    )
    args = (name, slot)
    with db() as c:
        if op == "discard":
            c.execute("delete from recoveries where member=%s and slot=%s", args)
            return {}
        if op == "open":
            row = c.execute(
                "select snapshot from recoveries where member=%s and slot=%s", args
            ).fetchone()
            check(row, "Draft is no longer available", 404)
            return json.loads(vault.open(bytes(row["snapshot"]), name + "/" + slot))
        check(op == "save")
        book = d.get("id", 0)
        if book:
            check(
                c.execute(
                    "select id from books where id=%s and author=%s", (book, name)
                ).fetchone()
            )
        data = {"id": book, "live": bool(d.get("live"))}
        for k, n in [
            ("title", 100),
            ("genre", 40),
            ("summary", 600),
            ("body", 300000),
            ("art", 64),
            ("cover", 64),
        ]:
            v = d.get(k, "")
            check(isinstance(v, str) and len(v) <= n, "Invalid draft field", 422)
            data[k] = v
        c.execute(
            "insert into recoveries(member,slot,book,snapshot) values(%s,%s,%s,%s) on conflict(member,slot) do update set snapshot=excluded.snapshot,updated=now()",
            (
                *args,
                book,
                vault.seal(
                    json.dumps(data, ensure_ascii=False).encode(), name + "/" + slot
                ),
            ),
        )
    return {"saved": True}
# Mount last, keeping /api/* and streaming responses on the same origin.
app.mount("/", StaticFiles(directory=E.get("STATIC_DIR", "/site"), html=True), name="site")
