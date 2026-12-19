import httpx, uuid, os


def client():
    return httpx.Client(
        base_url=os.getenv("API", "http://127.0.0.1:8000") + "/api/",
        headers={"X-Folio": "1"},
        timeout=90,
        trust_env=False,
    )


def post(c, path, status=200, **data):
    r = c.post(path, json=data)
    assert r.status_code == status, (path, r.status_code, r.text)
    return r.json()


a, b, admin = client(), client(), client()
for c in (a, b):
    post(c, "auth/register", name="t" + uuid.uuid4().hex[:9], password="test12345")
post(admin, "auth/login", name="admin", password=os.environ["ADMIN_PASSWORD"])
assert admin.get("home").json()["catalog"]
assert a.get("home", params={"search": "moon"}).json()["books"]
doc = dict(
    title="Journey",
    genre="Space",
    summary="Space adventures",
    body="moon landing " * 200,
)
i = post(a, "write", **doc)["id"]


def op(c, action, code=200, **data):
    return post(c, f"book/{i}/" + action, code, **data)


op(b, "edit", 403)
op(b, "ticket", 403)
op(b, "hide", 403)
post(a, "write", **doc, id=i, live=True)
assert op(a, "edit")["body"] == doc["body"]
t = op(b, "ticket")["ticket"]
op(a, "read", 403, ticket=t)
assert "moon" in op(b, "read", ticket=t)["text"]
op(b, "mark", position=1, note="my note")
op(b, "review", comment="Good")
op(b, "save")
assert op(b, "read", ticket=t)["page"] == 1
assert op(a, "read", ticket=op(a, "ticket")["ticket"])["note"] == ""
assert b.get("home").raise_for_status().json()["books"]
op(admin, "hide")
op(b, "read", 403, ticket=t)
op(admin, "hide")
post(b, "auth/logout")
op(b, "ticket", 401)
post(a, "write", id=i, live=False, **doc)
slot=str(uuid.uuid4())
post(a,"recovery/save",slot=slot,id=i,title="New",body="Unpublished revision")
assert post(a,"recovery/open",slot=slot)["body"]=="Unpublished revision"
post(admin,"recovery/open",404,slot=slot)
assert op(a,"edit")["body"]==doc["body"]
post(a,"write",id=i,slot=slot,live=False,**doc)
post(a,"recovery/open",404,slot=slot)
for q in ("moon","folio","memoir","journey into space"):
 result=a.get("home",params={"search":q,"suggest":"true"}).json()
 assert result["books"] and len(result["books"])<=8 and set(result)=={"books"}
print("Integration passed")
