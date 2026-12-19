"""Optional one-time transfer into a new installation. Run before creating reader accounts."""

import sqlite3
from pathlib import Path
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from main import db, publish, model_init

import os

old = Path(os.getenv("LEGACY_DIR", "/legacy"))
legacy = sqlite3.connect((old / "books.db").as_uri() + "?mode=ro", uri=True)
legacy.row_factory = sqlite3.Row
cipher = AESGCM((old / "secret").read_bytes())
model_init()
with db() as c:
    if c.execute(
        "select name from members where name not in ('admin','folio')"
    ).fetchone():
        raise SystemExit("Import only into an unused database.")
    names = {}
    for user in legacy.execute("select * from users"):
        oldname = user["name"]
        import re

        name = (
            oldname
            if re.fullmatch("[a-z0-9]{3,30}", oldname)
            and oldname not in ("admin", "folio")
            else "legacy" + str(len(names) + 1)
        )
        while name in names.values():
            name += "x"
        names[oldname] = name
        c.execute(
            "insert into members(name,password) values(%s,%s)",
            (name, user["salt"].hex() + user["pw"].hex()),
        )
        print(oldname, "->", name)
    books = {}
    for row in legacy.execute("select * from books"):
        if row["author"] == "Folio Editions":
            found = c.execute(
                "select id from books where author='folio' and title=%s",
                (row["title"],),
            ).fetchone()
            if found:
                books[row["id"]] = found["id"]
            continue
        blob = row["body"]
        text = cipher.decrypt(blob[:12], blob[12:], None).decode()
        if len(text) > 300000:
            raise SystemExit(
                "Split manuscripts over 300,000 characters before importing."
            )
        new = publish(c, names[row["author"]], dict(row, id=0, body=text))["id"]
        books[row["id"]] = new
        if row["hidden"]:
            c.execute("update books set hidden=true where id=%s", (new,))
    for row in legacy.execute("select * from shelf"):
        if row["id"] in books:
            c.execute(
                "insert into shelf(member,book,saved,position,opened,note) values(%s,%s,%s,%s,true,%s)",
                (
                    names[row["name"]],
                    books[row["id"]],
                    bool(row["saved"]),
                    row["page"],
                    row["note"],
                ),
            )
print("Transfer complete. Previous admins are ordinary members.")
