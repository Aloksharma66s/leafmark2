"use client";
import { useState, useEffect, useRef } from "react";
import {
  Eye,
  EyeOff,
  ArrowLeft,
  ArrowRight,
  Moon,
  Sun,
  LibraryBig,
  Mail,
  LockKeyhole,
} from "lucide-react";

async function send(path: string, data: object) {
  const r = await fetch("/api/" + path, {
    method: "POST",
    headers: { "X-Folio": "1", "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const v = await r.json().catch(() => ({}));
  if (!r.ok)
    throw Error(
      typeof v.detail === "string"
        ? v.detail
        : "Cannot reach Leafmark. Please retry.",
    );
  return v;
}
function Password({
  value,
  set,
  label = "Password",
  fresh = false,
}: {
  value: string;
  set: (v: string) => void;
  label?: string;
  fresh?: boolean;
}) {
  const [visible, V] = useState(false);
  const score =
    value.length < 8
      ? 1
      : Math.min(
          4,
          2 +
            Number(value.length >= 12) +
            Number(
              value.length >= 16 ||
                (/[0-9]/.test(value) && /[^a-z0-9]/i.test(value)),
            ),
        );
  return (
    <label>
      {label}
      <span className="pw">
        <input
          aria-label={label}
          name="password"
          autoComplete={fresh ? "new-password" : "current-password"}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => set(e.target.value)}
          maxLength={200}
          placeholder={fresh ? "8 or more characters" : "Enter your password"}
        />
        <button
          type="button"
          aria-label={visible ? "Hide password" : "Show password"}
          onClick={() => V(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </span>
      {fresh && value && (
        <span className={"strength s" + score}>
          <i />
          <i />
          <i />
          <i />
          {["", "Too short", "Fair", "Good", "Strong"][score]}
        </span>
      )}
    </label>
  );
}
const validEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
type Options = { googleClientId?: string; mail: boolean; signup: boolean };
function useOptions() {
  const [o, O] = useState<Options | null>(null);
  useEffect(() => {
    fetch("/api/account-options", { cache: "no-store" })
      .then((r) => r.json())
      .then(O)
      .catch(() => O(null));
  }, []);
  return o;
}
export function LinkEmail({
  current,
  done,
}: {
  current?: string;
  done: (email: string) => void;
}) {
  const o = useOptions(),
    [email, M] = useState(""),
    [pw, P] = useState(""),
    [challenge, C] = useState(""),
    [code, K] = useState(""),
    [error, E] = useState(""),
    [busy, W] = useState(false);
  return (
    <section className="emailLink">
      <h3>
        <Mail /> Account recovery
      </h3>
      {current ? (
        <p>Verified · {current}</p>
      ) : !o?.mail ? (
        <p>Email recovery needs SMTP configuration on the server.</p>
      ) : (
        <form
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            E("");
            W(true);
            try {
              if (challenge) {
                if (!/^\d{8}$/.test(code))
                  throw Error("Enter the eight-digit code.");
                const v = await send("account/verify", { challenge, code });
                done(v.email);
              } else {
                if (!validEmail(email) || !pw)
                  throw Error("Enter your email and current password.");
                const v = await send("account/link", { email, password: pw });
                C(v.challenge);
                P("");
              }
            } catch (e) {
              E((e as Error).message);
            } finally {
              W(false);
            }
          }}
        >
          {challenge ? (
            <label>
              Check your inbox · Code expires in 10 minutes
              <input
                autoComplete="one-time-code"
                inputMode="numeric"
                value={code}
                onChange={(e) => K(e.target.value)}
              />
            </label>
          ) : (
            <>
              <label>
                Email
                <input
                  type="email"
                  value={email}
                  onChange={(e) => M(e.target.value.trim())}
                />
              </label>
              <Password value={pw} set={P} label="Current password" />
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <button className="solid" disabled={busy}>
            {challenge ? "Verify address" : "Send verification code"}
          </button>
          {challenge && (
            <button
              type="button"
              onClick={() => {
                C("");
                K("");
              }}
            >
              Start again
            </button>
          )}
        </form>
      )}
    </section>
  );
}
const titles = {
  login: "Welcome back",
  register: "Begin your story",
  forgot: "Forgot password?",
  reset: "A fresh password",
  verify: "Check your inbox",
};
type Mode = keyof typeof titles;
export function Account({
  toggle,
  dark,
  complete,
  message,
}: {
  toggle: () => void;
  dark: boolean;
  complete: () => Promise<void>;
  message: string;
}) {
  const options = useOptions();
  const [mode, T] = useState<Mode>("login"),
    [user, N] = useState(""),
    [pw, P] = useState(""),
    [mail, M] = useState(""),
    [code, K] = useState(""),
    [remember, R] = useState(false),
    [challenge, C] = useState(""),
    [error, E] = useState(""),
    [pending, W] = useState(false),
    [note, S] = useState("");
  const login = mode === "login",
    reg = mode === "register",
    forgot = mode === "forgot",
    otp = mode === "verify" || mode === "reset";
  const googleBox = useRef<HTMLDivElement>(null);
  const rememberRef = useRef(remember);
  rememberRef.current = remember;
  const client = options?.googleClientId;
  useEffect(() => {
    if (!client || (!login && !reg)) return;
    let active = true;
    const box = googleBox.current;
    if (!box) return;
    const show = () => {
      if (!active) return;
      const gis = (window as any).google?.accounts?.id;
      if (!gis) return;
      gis.initialize({
        client_id: client,
        callback: async ({credential}: {credential: string}) => {
          if (!active) return;
          E(""); W(true);
          try {
            await send("auth/google", {credential, remember: rememberRef.current});
            await complete();
          } catch (err) { E((err as Error).message); }
          finally { W(false); }
        }
      });
      box.replaceChildren();
      gis.renderButton(box, {theme:"outline", text:"continue_with", size:"large",
        width: Math.max(200, Math.min(360, box.clientWidth))});
    };
    let script = document.querySelector<HTMLScriptElement>("#leafmark-gsi");
    if (!script) {
      script = document.createElement("script");
      script.id = "leafmark-gsi";
      script.async = true;
      script.src = "https://accounts.google.com/gsi/client";
      document.head.appendChild(script);
    }
    const fail = () => { if (active) E("Google sign-in is unavailable. Try your password."); };
    script.addEventListener("load", show);
    script.addEventListener("error", fail);
    show();
    return () => {
      active = false;
      script.removeEventListener("load", show);
      script.removeEventListener("error", fail);
      box.replaceChildren();
    };
  }, [client, login, reg]);
  function go(m: Mode) {
    T(m);
    P("");
    K("");
    E("");
    S("");
  }
  async function submit() {
    E("");
    S("");
    if ((login || reg) && !/^[a-zA-Z0-9]{3,30}$/.test(user))
      return E("Enter a username with 3–30 letters or numbers.");
    if (((reg && options?.mail) || forgot) && !validEmail(mail))
      return E("Enter a valid email address.");
    if (otp && !/^\d{8}$/.test(code))
      return E("Enter the eight-digit code from the email.");
    if (!forgot && mode !== "verify" && pw.length < 8)
      return E("Your password must contain at least 8 characters.");
    W(true);
    try {
      const v = await send("auth/" + mode, {
        name: user,
        password: pw,
        email: mail,
        remember,
        code,
        challenge,
      });
      if (v.challenge) {
        C(v.challenge);
        go(reg ? "verify" : "reset");
      } else if (mode === "reset") {
        go("login");
        S("Password updated. Sign in with your new password.");
      } else await complete();
    } catch (e) {
      E((e as Error).message);
    } finally {
      W(false);
    }
  }
  return (
    <main className="entrance">
      <div className="entranceTop">
        <div className="brandName">
          <LibraryBig />
          Leafmark
        </div>
        <button aria-label="Toggle theme" onClick={toggle}>
          {dark ? <Sun /> : <Moon />}
        </button>
      </div>
      <div className="entryCard">
        <div className="frontispiece">
          <small>LEAFMARK &nbsp; / &nbsp; DIGITAL LIBRARY</small>
          <h1>
            A world&nbsp;
            <br />
            between
            <br />
            <em>the lines.</em>
          </h1>
          <p>
            Collect stories, discover new voices
            <br />
            and write your own.
          </p>
          <svg viewBox="0 0 500 340" aria-hidden="true">
            <circle className="luna" fill="#f2ce88" cx="330" cy="112" r="65" />
            {Array.from({ length: 33 }, (_, i) => (
              <g
                key={i}
                fill="none"
                stroke="#edcf91"
                opacity=".76"
                strokeWidth=".95"
              >
                <path
                  d={`M -30 ${102 + i * 8} Q 135 ${83 + i * 6} 245 ${247 + i * 3} Q 350 ${114 + i * 6} 540 ${168 + i * 6}`}
                />
              </g>
            ))}
          </svg>
        </div>
        <div className="entryBody" key={mode}>
          {!login && (
            <button
              className="plain"
              onClick={() =>
                go(
                  mode === "reset"
                    ? "forgot"
                    : mode === "verify"
                      ? "register"
                      : "login",
                )
              }
            >
              <ArrowLeft />
              Back
            </button>
          )}
          <small>
            {otp
              ? "EMAIL VERIFICATION"
              : forgot
                ? "ACCOUNT RECOVERY"
                : "YOUR READING ROOM"}
          </small>
          <h2>{titles[mode]}</h2>
          {otp && (
            <p>
              If the email is eligible, an eight-digit code will arrive shortly.
              It lasts 10 minutes.
            </p>
          )}
          {forgot && (
            <p>Use the verified address linked to your Leafmark account.</p>
          )}
          {client && (login || reg) && <div ref={googleBox} style={{margin:"14px 0",minHeight:40,display:"flex",justifyContent:"center"}} />}
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (!pending) submit();
            }}
            onInput={() => E("")}
          >
            {(login || reg) && (
              <label>
                Username
                <input
                  autoComplete="username"
                  name="name"
                  maxLength={30}
                  placeholder="Your username"
                  value={user}
                  onChange={(e) => N(e.target.value.trim())}
                />
              </label>
            )}
            {((reg && options?.mail) || forgot) && (
              <label>
                Email
                <input
                  autoComplete="email"
                  name="email"
                  type="email"
                  placeholder="you@example.com"
                  value={mail}
                  onChange={(e) => M(e.target.value.trim())}
                />
              </label>
            )}
            {otp && (
              <label>
                Verification code
                <input
                  autoComplete="one-time-code"
                  name="code"
                  inputMode="numeric"
                  value={code}
                  maxLength={8}
                  onChange={(e) => K(e.target.value.trim())}
                />
              </label>
            )}
            {!forgot && mode !== "verify" && (
              <Password
                value={pw}
                set={P}
                fresh={!login}
                label={mode === "reset" ? "New password" : "Password"}
              />
            )}
            {(reg || login) && (
              <div className="entryRow">
                <label>
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => R(e.target.checked)}
                  />
                  Remember me
                </label>
                {login && (
                  <button
                    className="plain"
                    type="button"
                    onClick={() => go("forgot")}
                  >
                    Forgot password?
                  </button>
                )}
              </div>
            )}
            {forgot && options && !options.mail && (
              <p>
                Email recovery is unavailable on this server. Ask the
                administrator to configure SMTP.
              </p>
            )}
            {(error || message) && (
              <div className="inlineError" role="alert">
                {error || message}
              </div>
            )}
            {note && <p role="status">{note}</p>}
            <button
              className="solid"
              disabled={pending || !options || !!(forgot && !options.mail)}
            >
              {pending
                ? "Please wait…"
                : login
                  ? "Sign in"
                  : reg
                    ? "Register"
                    : forgot
                      ? "Send reset code"
                      : mode === "reset"
                        ? "Reset password"
                        : "Verify & sign in"}{" "}
              <ArrowRight />
            </button>
            {!options && (
              <button type="button" onClick={() => location.reload()}>
                Reconnect
              </button>
            )}
          </form>
          {otp ? (
            <button
              className="plain"
              onClick={() => go(mode === "verify" ? "register" : "forgot")}
            >
              Request another code
            </button>
          ) : (
            <div className="entryRow end">
              {login ? (
                options?.signup && (
                  <>
                    New here?
                    <button className="plain" onClick={() => go("register")}>
                      Create account
                    </button>
                  </>
                )
              ) : (
                <button className="plain" onClick={() => go("login")}>
                  Sign in instead
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="entryBase">
        <LockKeyhole /> Your private reading space
      </div>
    </main>
  );
}
