"""Run on the hosting machine once, before creating any volumes."""

import os, secrets, re
from pathlib import Path

domain = input("Public DNS name (e.g. books.example.org) ").strip().lower()
if (
    not re.fullmatch(r"[a-z0-9][a-z0-9.-]*\.[a-z]{2,}", domain)
    or domain == "books.example.org"
):
    raise SystemExit("Enter your own public hostname without a URL scheme or path.")
template = (
    Path(".env.production.example").read_text().replace("books.example.org", domain)
)
with open(
    os.open(".env.production", os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w"
) as f:
    for line in template.splitlines():
        print(
            (
                line.replace("=GENERATE", "=" + secrets.token_hex(32))
                if line.endswith("=GENERATE")
                else line
            ),
            file=f,
        )
print(
    "Created .env.production. Add the provider credentials privately and back up the file."
)
