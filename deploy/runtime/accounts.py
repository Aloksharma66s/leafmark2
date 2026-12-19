"""Email challenges are scoped by purpose. Passwords are hashed before staging."""

import httpx
import json, os, hmac, smtplib, secrets, ssl, re
from email.message import EmailMessage
from email_validator import validate_email, EmailNotValidError
from fastapi import HTTPException, BackgroundTasks, Request, Response, Depends
from core import digest, password

E = os.environ


def configured():
    return bool((E.get("RESEND_API_KEY") or E.get("SMTP_HOST")) and E.get("SMTP_FROM"))


def send_code(address, code, purpose):
    msg = EmailMessage()
    msg["From"] = E["SMTP_FROM"]
    msg["To"] = address
    title = {
        "link": "Verify your email",
        "register": "Complete registration",
        "reset": "Reset your password",
    }[purpose]
    msg["Subject"] = "Leafmark | " + title
    msg.set_content(
        f"{title} with this Leafmark code: {code}\nIt expires in 10 minutes. Never share this code. If you did not request it, ignore this message."
    )
    try:
        if E.get("RESEND_API_KEY"):
            httpx.post(
                "https://api.resend.com/emails",
                headers={"Authorization": "Bearer " + E["RESEND_API_KEY"]},
                json={"from": E["SMTP_FROM"], "to": [address],
                      "subject": str(msg["Subject"]), "text": msg.get_content()},
                timeout=15,
            ).raise_for_status()
            return
        ctx = ssl.create_default_context()
        implicit = E.get("SMTP_SECURITY", "starttls") == "ssl"
        params = dict(
            host=E["SMTP_HOST"],
            port=int(E.get("SMTP_PORT", "465" if implicit else "587")),
            timeout=15,
        )
        with (
            smtplib.SMTP_SSL(**params, context=ctx)
            if implicit
            else smtplib.SMTP(**params)
        ) as smtp:
            if not implicit:
                smtp.starttls(context=ctx)
            if E.get("SMTP_USER"):
                smtp.login(E["SMTP_USER"], E["SMTP_PASSWORD"])
            smtp.send_message(msg)
    except Exception:
        print(
            "Leafmark email delivery failed. Check the mail provider and sender address.",
            flush=True,
        )


def require(ok, msg, status=422):
    if not ok:
        raise HTTPException(status, msg)


def address(d):
    try:
        return validate_email(
            d.get("email", ""), check_deliverability=False, allow_smtputf8=False
        ).normalized.lower()
    except (EmailNotValidError, TypeError, AttributeError):
        raise HTTPException(422, "Enter a valid email address.")


def secret(d):
    pw = d.get("password")
    require(
        isinstance(pw, str) and 8 <= len(pw) <= 200,
        "Use 8–200 characters for your password.",
    )
    return pw


def install(app, db, cache, vault, session, member):
    def limit(key, count, ttl):
        n = cache.incr(key)
        if n == 1:
            cache.expire(key, ttl)
        require(n <= count, "Too many attempts. Please try again later.", 429)

    def issue(task, kind, email, name, payload=None):
        require(
            configured(),
            "Email service is not configured. Contact the administrator.",
            503,
        )
        limit("mail:" + digest(email), 5, 3600)
        challenge = secrets.token_hex(24)
        if name:
            code = f"{secrets.randbelow(100000000):08d}"
            data = dict(
                name=name,
                email=email,
                kind=kind,
                proof=vault.sign(challenge + code),
                payload=payload,
            )
            cache.setex("mailcode:" + challenge, 600, json.dumps(data))
            task.add_task(send_code, email, code, kind)
        return {
            "challenge": challenge,
            "message": "If eligible, a code will arrive shortly.",
        }

    def consume(d, kind):
        key = d.get("challenge", "")
        code = d.get("code", "")
        require(
            isinstance(key, str)
            and re.fullmatch("[0-9a-f]{48}", key)
            and isinstance(code, str)
            and re.fullmatch("[0-9]{8}", code),
            "Enter the eight-digit code.",
        )
        limit("tries:" + key, 5, 600)
        rediskey = "mailcode:" + key
        data = json.loads(cache.get(rediskey) or "{}")
        err = "Code invalid or expired. Request a new one."
        require(
            data.get("kind") == kind
            and hmac.compare_digest(data["proof"], vault.sign(key + code)),
            err,
        )
        require(cache.getdel(rediskey), err)
        return data

    def login(req, response, name, version, remember):
        cache.delete("sid:" + session(req))
        token = secrets.token_urlsafe(32)
        ttl = 2592000 if remember else 86400
        cache.setex("sid:" + digest(token), ttl, f"{name}:{version}")
        response.set_cookie(
            "folio",
            token,
            httponly=True,
            samesite="strict",
            max_age=ttl if remember else None,
            secure=E.get("SECURE_COOKIE") == "true",
        )
        return {"ok": True}

    @app.get("/api/account-options")
    def options():
        return dict(
            mail=configured(),
            googleClientId=E.get("GOOGLE_CLIENT_ID", "").strip(),
            signup=E.get("PRODUCTION") != "true" or E.get("ALLOW_SIGNUP") == "true",
        )

    @app.post("/api/account/link")
    def link(d: dict, tasks: BackgroundTasks, u=Depends(member)):
        email = address(d)
        limit("link:" + u["name"], 10, 900)
        with db() as c:
            row = c.execute(
                "select * from members where name=%s", (u["name"],)
            ).fetchone()
            require(not row["email"], "An email is already linked.")
            require(
                hmac.compare_digest(
                    password(secret(d), row["password"][:32]), row["password"]
                ),
                "Check your current password.",
            )
            require(
                not c.execute(
                    "select 1 from members where email=%s", (email,)
                ).fetchone(),
                "That address cannot be linked.",
            )
        return issue(tasks, "link", email, u["name"], row["session_version"])

    @app.post("/api/account/verify")
    def verify(d: dict, u=Depends(member)):
        data = consume(d, "link")
        require(data["name"] == u["name"], "Sign in to the original account.", 403)
        with db() as c:
            require(
                c.execute(
                    "update members set email=%s where name=%s and email is null and session_version=%s and not exists(select 1 from members where email=%s) returning name",
                    (data["email"], u["name"], data["payload"], data["email"]),
                ).fetchone(),
                "Could not link this email.",
            )
        return {"email": data["email"]}

    @app.post("/api/auth/{mode}")
    def auth(
        mode: str, d: dict, req: Request, response: Response, tasks: BackgroundTasks
    ):
        if mode == "logout":
            cache.delete("sid:" + session(req))
            response.delete_cookie("folio")
            return {"ok": True}
        if E.get("PRODUCTION") == "true":
            limit("auth:" + digest(req.headers.get("x-real-ip", "shared")), 20, 60)
            if mode in ("register", "verify"):
                require(E.get("ALLOW_SIGNUP") == "true", "Registration is closed.", 403)
        if mode == "google":
            from google.oauth2 import id_token
            from google.auth.transport.requests import Request as GoogleRequest
            from google.auth.exceptions import GoogleAuthError, TransportError

            client = E.get("GOOGLE_CLIENT_ID", "").strip()
            require(client, "Google sign-in is disabled.", 503)
            token = d.get("credential")
            require(isinstance(token, str) and 0 < len(token) <= 8192,
                    "Missing Google credential.", 401)
            try:
                claims = id_token.verify_oauth2_token(token, GoogleRequest(), client)
            except TransportError:
                raise HTTPException(503, "Could not reach Google. Try again.")
            except (GoogleAuthError, ValueError, TypeError, KeyError):
                raise HTTPException(401, "Google sign-in failed. Please try again.")
            sub = claims.get("sub")
            require(isinstance(sub, str) and 0 < len(sub) <= 255
                    and claims.get("email_verified") is True,
                    "Use a verified Google account.", 401)
            email = address(claims)
            with db() as c:
                row = c.execute(
                    "SELECT m.name,m.blocked,m.session_version FROM members m "
                    "JOIN google_identities g ON g.member=m.name WHERE g.subject=%s",
                    (sub,),
                ).fetchone()
                if not row:
                    require(options()["signup"], "Registration is closed.", 403)
                    require(not c.execute("SELECT 1 FROM members WHERE lower(email)=%s",
                                          (email,)).fetchone(),
                            "This email already has a Leafmark account. Use your original login.", 409)
                    # Only Google-managed addresses can be used for password recovery.
                    recovery = email if email.endswith("@gmail.com") or claims.get("hd") else None
                    name = "reader" + secrets.token_hex(5)
                    row = c.execute(
                        "INSERT INTO members(name,password,email) VALUES(%s,%s,%s) "
                        "ON CONFLICT DO NOTHING RETURNING name,blocked,session_version",
                        (name, password(secrets.token_urlsafe(48)), recovery),
                    ).fetchone()
                    require(row, "Please retry or use your original login.", 409)
                    linked = c.execute(
                        "INSERT INTO google_identities(subject,member) VALUES(%s,%s) "
                        "ON CONFLICT DO NOTHING RETURNING member", (sub, name)
                    ).fetchone()
                    require(linked, "Sign in again.", 409)
                require(not row["blocked"], "Account unavailable.", 403)
            return login(req, response, row["name"], row["session_version"], d.get("remember") is True)
        if mode == "forgot":
            email = address(d)
            with db() as c:
                row = c.execute(
                    "select name,session_version from members where email=%s and not blocked",
                    (email,),
                ).fetchone()
            return issue(
                tasks,
                "reset",
                email,
                row and row["name"],
                row and row["session_version"],
            )
        if mode == "reset":
            pw = secret(d)
            data = consume(d, "reset")
            with db() as c:
                require(
                    c.execute(
                        "update members set password=%s,session_version=session_version+1 where name=%s and email=%s and session_version=%s and not blocked returning name",
                        (password(pw), data["name"], data["email"], data["payload"]),
                    ).fetchone(),
                    "Request a fresh code.",
                )
            return {"ok": True}
        require(mode in ("login", "register", "verify"), "Unknown request.")
        remember = d.get("remember") is True
        with db() as c:
            if mode == "verify":
                data = consume(d, "register")
                name, email, pw = data["name"], data["email"], data["payload"]
            else:
                name = str(d.get("name", "")).lower().strip()
                require(
                    re.fullmatch("[a-z0-9]{3,30}", name), "Use 3–30 letters or numbers."
                )
                pw = secret(d)
                if mode == "login":
                    limit("login:" + digest(name), 15, 600)
                    row = c.execute(
                        "select * from members where name=%s and not blocked", (name,)
                    ).fetchone()
                    require(
                        row
                        and hmac.compare_digest(
                            password(pw, row["password"][:32]), row["password"]
                        ),
                        "Incorrect username or password.",
                        401,
                    )
                    cache.delete("login:" + digest(name))
                    return login(req, response, name, row["session_version"], remember)
                email = address(d) if configured() else None
                require(
                    not c.execute(
                        "select 1 from members where name=%s", (name,)
                    ).fetchone(),
                    "Username already in use.",
                    409,
                )
                pw = password(pw)
                if email:
                    taken = c.execute(
                        "select 1 from members where email=%s", (email,)
                    ).fetchone()
                    return issue(tasks, "register", email, None if taken else name, pw)
            require(
                c.execute(
                    "insert into members(name,password,email) values(%s,%s,%s) on conflict do nothing returning name",
                    (name, pw, email),
                ).fetchone(),
                "Username or address unavailable.",
                409,
            )
        return login(req, response, name, 0, remember)
