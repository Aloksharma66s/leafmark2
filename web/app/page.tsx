"use client";
import { Account, LinkEmail } from "./Account";
import { Cover, Designer, authorLabel } from "./Jacket";
import Spotlight from "./Spotlight";
import { useChoice, revoke } from "./Modal";
type Recovery = { slot: string; book: number; title: string; updated: string };
function snapshot(b: Book) {
  return JSON.stringify([b.title, b.genre, b.summary, b.body, b.cover, b.art]);
}

import { Assistant } from "./Assistant";
import { Navigation } from "./Navigation";
import { ArrowLeft, Sun } from "lucide-react";
import { useEffect, useState, useRef } from "react";
import {
  LibraryBig,
  Bookmark,
  Compass,
  Feather,
  Shield,
  Search,
  LogOut,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  LifeBuoy,
  X,
  Sparkles,
  Plus,
  Moon,
  Pause,
  Play,
} from "lucide-react";
export type Book = {
  id: number;
  title: string;
  author: string;
  genre: string;
  summary: string;
  cover: string;
  art: string;
  saved: boolean;
  opened: boolean;
  position: number;
  live: boolean;
  hidden: boolean;
  readers: number;
  comments: number;
  published: string;
  recent: string;
  body: string;
};
type User = {
  email?: string;
  recovery: Recovery[];
  name: string;
  admin: boolean;
  books: Book[];
  own: Book[];
  catalog: Book[];
  members: { name: string; blocked: boolean; admin: boolean }[];
  writer: string;
  images: boolean;
  artist: string;
};
type Page = {
  id: number;
  title: string;
  page: number;
  count: number;
  text: string;
  stamp: string;
  note: string;
  art: string;
  reviews: { member: string; comment: string }[];
};
const blank = {
  id: 0,
  title: "",
  genre: "",
  summary: "",
  body: "",
  cover: "",
  art: "",
} as Book;
const slides = [
  [
    "01 / DISCOVER",
    "A shelf of your own.",
    "Search by feeling, subject or story. Save a book to shape your recommendations.",
    "Find a book",
  ],
  [
    "02 / STUDIO",
    "Start with a sentence.",
    "Bring a draft, explore a character or publish a new story.",
    "Open studio",
  ],
  [
    "03 / LIBRARY",
    "Right where you left off.",
    "Return to your saved titles, bookmarks and personal reading notes.",
    "Visit my shelf",
  ],
];
export default function Home() {
  const [u, setU] = useState<User | null>(null),
    [loading, load] = useState(true),
    [tab, T] = useState("Discover"),
    [query, Q] = useState(""),
    [result, R] = useState(""),
    [slide, S] = useState(0),
    [pause, P] = useState(false),
    [error, E] = useState(""),
    [help, H] = useState(false),
    [draft, D] = useState<Book>(blank),
    [page, B] = useState<Page | null>(null),
    [artwork, painting] = useState(""),
    [busy, W] = useState(false),
    [note, N] = useState(""),
    [dark, L] = useState(false),
    [size, Z] = useState(21),
    [font, F] = useState("Georgia"),
    [genre, G] = useState("All"),
    [signup, U] = useState(false);
  const [detail, show] = useState<Book | null>(null),
    [sort, order] = useState("Recommended"),
    [tools, info] = useState<{ writing: string; images: string } | null>(null),
    [list, listView] = useState(false);
  useEffect(() => {
    return () => window.speechSynthesis?.cancel();
  }, [page]);
  useEffect(() => {
    if (
      u &&
      (help ||
        tab === "Settings" ||
        tab === "Profile" ||
        tab === "Studio" ||
        tab === "Editor")
    )
      api("tools")
        .then(info)
        .catch(() => info(null));
  }, [help, tab, u]);
  const { choose, modal } = useChoice();
  const [spot, SP] = useState(false),
    [saved, Saved] = useState(""),
    [stamp, Stamp] = useState(""),
    [tone, Tone] = useState("error");
  const baseline = useRef(""),
    slot = useRef(""),
    pendingSave = useRef(Promise.resolve()),
    version = useRef(0);
  const fingerprint = snapshot(draft);
  const dirty = tab === "Editor" && fingerprint !== saved;
  const current = useRef(fingerprint);
  current.current = fingerprint;
  function notify(msg: string, type = "success") {
    Tone(type);
    E(msg);
  }
  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => E(""), 4800);
    return () => clearTimeout(t);
  }, [error]);
  async function storeDraft() {
    const revision = ++version.current,
      body = { ...draft, slot: slot.current };
    const empty = fingerprint === baseline.current;
    const req = pendingSave.current
      .catch(() => {})
      .then(async () => {
        await api("recovery/" + (empty ? "discard" : "save"), body);
      });
    pendingSave.current = req;
    await req;
    if (version.current === revision && current.current === fingerprint) {
      Saved(fingerprint);
      Stamp(empty ? "No changes" : "Saved to Studio");
    }
  }
  useEffect(() => {
    if (!dirty || busy || modal) return;
    Stamp("Saving…");
    const id = setTimeout(() => {
      storeDraft().catch(() => Stamp("Autosave failed · save before leaving"));
    }, 850);
    return () => clearTimeout(id);
  }, [dirty, fingerprint, busy, !!modal]);
  async function allowLeave() {
    if (busy) return false;
    if (!dirty) return true;
    const answer = await choose(
      "Unsaved changes",
      "Your latest edits have not been saved. Discard keeps the last saved version.",
      ["Save and leave", "Discard", "Continue writing"],
    );
    if (answer < 0 || answer === 2) return false;
    try {
      if (answer === 0) await storeDraft();
      else await pendingSave.current.catch(() => {});
      return true;
    } catch {
      notify("Save failed. Keep this page open and try again.", "error");
      return false;
    }
  }
  async function removeRecovery(r: Recovery) {
    if (
      (await choose(
        "Discard recovery copy?",
        "This removes only the private autosave. Your published edition stays unchanged.",
        ["Discard", "Cancel"],
      )) !== 0
    )
      return;
    run(async () => {
      await api("recovery/discard", { slot: r.slot });
      await home("Studio");
      notify("Recovery copy removed", "warning");
    });
  }
  async function upload(f: File | undefined, key: "body" | "cover" | "art") {
    if (!f) return;
    if (
      draft[key] &&
      (await choose(
        "Replace " + key + "?",
        "The imported file will replace the current content in this editor.",
        ["Replace", "Cancel"],
      )) !== 0
    )
      return;
    run(async () => {
      if (f.size > 8388608) throw Error("Choose a file up to 8 MB.");
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = () => reject(Error("Could not read file"));
        reader.readAsDataURL(f);
      });
      const r = await api(
        "import/" +
          (key === "body" ? f.name.split(".").pop()?.toLowerCase() : "image"),
        { file: data },
      );
      D((old) => ({ ...old, [key]: r.body || r.key }));
      notify("Imported into your draft.");
    });
  }
  const viewport = useRef<HTMLDivElement>(null);
  const newThread = useRef("");
  const trail = useRef<
    { tab: string; q: string; y: number; g: string; sort: string }[]
  >([]);
  const detailStack = useRef<Book[]>([]);
  function remember() {
    if (tab === "Editor" || tab === "Reader") return;
    trail.current.push({
      tab,
      q: result,
      y: viewport.current?.scrollTop || 0,
      g: genre,
      sort,
    });
    if (trail.current.length > 40) trail.current.shift();
  }
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function toggle() {
    L(!dark);
    localStorage.setItem("folio-theme", dark ? "day" : "night");
  }
  useEffect(() => {
    L(localStorage.getItem("folio-theme") === "night");
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "night" : "day";
  }, [dark]);
  async function back() {
    if (!(await allowLeave())) return;
    run(async () => {
      if (page) await mark(page.page);
      const dest = trail.current.pop();
      await home(dest?.tab || "Discover", dest?.q || "", true);
      if (dest) {
        G(dest.g);
        order(dest.sort);
        requestAnimationFrame(() => viewport.current?.scrollTo(0, dest.y));
      }
    });
  }
  async function logout() {
    if (!(await allowLeave())) return;
    run(async () => {
      if (page) await mark(page.page);
      await api("auth/logout", {});
      sessionStorage.removeItem("recent:" + u?.name);
      notify("Signed out successfully");
      for (const k of Object.keys(sessionStorage))
        if (k.startsWith("folio-chat:") || k.startsWith("consent:"))
          sessionStorage.removeItem(k);
      trail.current = [];
      setU(null);
      U(false);
      B(null);
      D(blank);
      T("Discover");
      show(null);
      H(false);
      R("");
      Q("");
    });
  }
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) {
        H(false);
        show(null);
      }
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);

  async function api(path: string, data?: unknown) {
    const r = await fetch("/api/" + path, {
      method: data ? "POST" : "GET",
      headers: { "Content-Type": "application/json", "X-Folio": "1" },
      body: JSON.stringify(data),
      cache: "no-store",
    });
    if (!r.ok) {
      if (r.status === 401) {
        setU(null);
        B(null);
        D(blank);
        H(false);
        show(null);
        trail.current = [];
        T("Discover");
        for (const k of Object.keys(sessionStorage))
          if (k.startsWith("folio-chat:") || k.startsWith("consent:"))
            sessionStorage.removeItem(k);
      }
      throw Error(
        (await r.json().catch(() => ({}))).detail ||
          "Service unavailable. Check the Docker logs.",
      );
    }
    return r.json();
  }
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    W(true);
    E("");
    try {
      await fn();
    } catch (e) {
      notify((e as Error).message, "error");
    } finally {
      W(false);
      load(false);
    }
  }
  async function home(t = "Discover", q = "", restoring = false) {
    const v = await api("home?search=" + encodeURIComponent(q));
    if (!restoring && u && (t !== tab || q !== result)) {
      if (t === "Discover" && !q) trail.current = [];
      else remember();
    }
    detailStack.current = [];
    setU(v);
    show(null);
    order("Recommended");
    T(t);
    R(q);
    Q(q);
    G("All");
    B(null);

    viewport.current?.scrollTo(0, 0);
  }
  useEffect(() => {
    run(async () => {
      try {
        await home();
      } catch (e) {
        if ((e as Error).message !== "Please sign in") throw e;
      }
    });
  }, []);
  useEffect(() => {
    if (
      pause ||
      tab !== "Discover" ||
      !u ||
      result ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const t = setInterval(() => S((x) => (x + 1) % 3), 6500);
    return () => clearInterval(t);
  }, [pause, tab, u, result]);
  async function nav(t: string) {
    if (t === "Search") {
      SP(true);
      return;
    }
    if (!(await allowLeave())) return;
    run(async () => {
      if (page) await mark(page.page);
      await home(t);
    });
  }
  function edit(id = 0, recovery?: Recovery) {
    run(async () => {
      const r =
        recovery || (id ? u?.recovery.find((x) => x.book === id) : undefined);
      slot.current = r?.slot || crypto.randomUUID();
      newThread.current = slot.current;
      const orig = id ? await api("book/" + id + "/edit", {}) : blank;
      const next = r ? await api("recovery/open", { slot: r.slot }) : orig;
      baseline.current = snapshot(orig);
      Saved(snapshot(next));
      D(next);
      Stamp(r ? "Recovered from Studio" : "No changes");
      remember();
      T("Editor");
      viewport.current?.scrollTo(0, 0);
    });
  }
  async function read(id: number, p?: number) {
    const path = "book/" + id + "/";
    const { ticket } = await api(path + "ticket", {});
    const v = await api(path + "read", { ticket, page: p });
    B({ ...v, id });
    N(v.note);

    if (!page) remember();
    T("Reader");
    viewport.current?.scrollTo(0, 0);
  }
  async function mark(position: number) {
    if (page) await api("book/" + page.id + "/mark", { position, note });
  }
  function turn(p: number) {
    run(async () => {
      if (page) {
        await mark(p);
        await read(page.id, p);
      }
    });
  }
  function action(path: string, data = {}) {
    run(async () => {
      await api(path, data);
      await home(tab, result);
    });
  }
  async function ai(task: string) {
    if (!draft.title.trim() && !draft.summary.trim() && !draft.body.trim())
      return notify("Add a title or story first.", "warning");
    const key =
      "consent:" +
      u?.name +
      ":art:" +
      (draft.id || newThread.current) +
      ":" +
      u?.artist;
    if (!sessionStorage.getItem(key)) {
      if (
        (await choose(
          "Create artwork with " + u?.artist + "?",
          "Cover and illustration requests send up to 3,000 characters from the title, summary and opening text. This permission covers this manuscript and provider in this tab. Usage limits or charges may apply. Revoke in Settings.",
          ["Allow artwork", "Cancel"],
        )) !== 0
      )
        return;
      sessionStorage.setItem(key, "yes");
    }
    run(async () => {
      painting(task);
      try {
        const r = await api("assist", {
          task,
          text: (draft.title + "\n" + draft.summary + "\n" + draft.body).slice(
            0,
            3000,
          ),
        });
        D((old) => ({ ...old, [task]: r.key }));
        notify("Artwork preview ready.");
      } finally {
        painting("");
      }
    });
  }
  const message = error && (
    <div role="alert" className={"toast " + tone}>
      {error}
      <button onClick={() => E("")}>
        <X />
      </button>
    </div>
  );
  const logo = (
    <div className="logo">
      <LibraryBig size={32} />
      Leafmark
    </div>
  );
  if (loading)
    return (
      <main>
        {logo}
        <div className="bones" role="status" aria-label="Opening library">
          <i />
          <i />
          <i />
        </div>
      </main>
    );
  if (!u)
    return (
      <>
        {message}
        <Account
          toggle={toggle}
          dark={dark}
          complete={async () => {
            await home();
            notify("Welcome to Leafmark");
          }}
          message=""
        />
      </>
    );
  const shelf = tab === "My shelf",
    items = u.books.filter((b) => !shelf || b.saved || b.opened),
    s = slides[slide];
  const opened = items
    .filter((b) => b.opened)
    .sort((a, b) => b.recent.localeCompare(a.recent));
  const ordered = [...items];
  if (sort === "Most read") ordered.sort((a, b) => b.readers - a.readers);
  if (sort === "Newest")
    ordered.sort((a, b) => b.published.localeCompare(a.published));
  if (sort === "Title") ordered.sort((a, b) => a.title.localeCompare(b.title));
  const status = (
    <div className="status">
      <b>AI tools</b>
      <p>Writing · {tools?.writing || "Checking…"}</p>
      <p>Artwork · {tools?.images || "Checking…"}</p>
    </div>
  );
  const stats = (
    <div className="stats">
      {[
        ["Opened", opened.length],
        ["Saved", items.filter((b) => b.saved).length],
        ["My publications", u.own.filter((b) => b.live).length],
      ].map(([t, n]) => (
        <button
          key={t}
          onClick={() => nav(t === "My publications" ? "Studio" : "My shelf")}
        >
          <strong>{n}</strong>
          {t}
        </button>
      ))}
    </div>
  );
  const history = opened.length > 0 && (
    <>
      <div className="line">
        <h2>Continue reading</h2>
        <button onClick={() => nav("My shelf")}>
          My shelf <ArrowRight />
        </button>
      </div>
      <div className="trail">
        {opened.slice(0, 3).map((b) => (
          <button key={b.id} onClick={() => run(() => read(b.id))}>
            <BookOpen />
            <span>
              {b.title}
              <small>Page {1 + b.position}</small>
            </span>
            <ChevronRight />
          </button>
        ))}
      </div>
    </>
  );
  return (
    <>
      {modal}
      {spot && (
        <Spotlight
          who={u.name}
          initial={result}
          close={() => SP(false)}
          all={async (q) => {
            SP(false);
            if (!(await allowLeave())) return;
            run(async () => {
              if (page) await mark(page.page);
              await home("Search", q);
            });
          }}
          open={async (b) => {
            SP(false);
            if (!(await allowLeave())) return;
            run(async () => {
              if (page) await mark(page.page);
              await read(b.id);
            });
          }}
        />
      )}
      <div className="viewport" ref={viewport}>
        <Navigation
          user={u}
          tab={tab}
          go={nav}
          back={back}
          dark={dark}
          toggle={toggle}
          help={() => H(true)}
          logout={logout}
        />
        {busy && !artwork && (
          <div className="busy" role="status">
            Working…
          </div>
        )}
        {message}
        {help && (
          <div className="overlay" onClick={() => H(false)}>
            <section className="panel" onClick={(e) => e.stopPropagation()}>
              <button onClick={() => H(false)}>
                <ArrowLeft /> Back
              </button>
              <h2>Library guide</h2>
              {status}
              <p>
                {u.admin
                  ? "Open the side menu to access Administration."
                  : "Admin tools appear only when signed in as admin."}
              </p>
              <p>
                Search with a phrase like “a lonely journey through space”. Open
                or save books to personalize Discover.
              </p>
              <p>
                My shelf holds saved and opened books. Page turns save notes.
                Use Save bookmark before leaving the reader.
              </p>
              <p>
                Studio accepts TXT, text PDFs and EPUBs. Save drafts before
                leaving. AI tools require configured provider credentials or
                local Ollama.
              </p>
            </section>
          </div>
        )}
        <button className="floating" onClick={() => H(true)}>
          <LifeBuoy /> Help
        </button>
        {detail && (
          <div className="overlay" onClick={() => show(null)}>
            <section
              role="dialog"
              aria-label="Book details"
              className="panel"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="line">
                <small>{detail.genre}</small>
                <button onClick={() => show(detailStack.current.pop() || null)}>
                  <ArrowLeft />
                  Back
                </button>
              </div>
              <div className="detailJacket">
                <Cover b={detail} />
              </div>
              <h2>{detail.title}</h2>By {authorLabel(detail.author)}
              <p>{detail.summary}</p>
              <p>
                {detail.readers} readers · {detail.comments} reviews
              </p>
              <div className="row">
                <button
                  className="solid"
                  onClick={() => {
                    show(null);
                    run(() => read(detail.id));
                  }}
                >
                  {detail.opened ? "Resume" : "Read now"}
                </button>
                <button onClick={() => action("book/" + detail.id + "/save")}>
                  {detail.saved ? "Unsave" : "Save to shelf"}
                </button>
              </div>
              <h3>Same genre</h3>
              {items
                .filter((b) => b.id !== detail.id && b.genre === detail.genre)
                .map((b) => (
                  <button
                    key={b.id}
                    onClick={() => {
                      detailStack.current.push(detail);
                      show(b);
                    }}
                  >
                    {b.title}
                    <ArrowRight />
                  </button>
                ))}
              <button onClick={() => run(() => home("Search", detail.genre))}>
                Explore {detail.genre}
              </button>
            </section>
          </div>
        )}
        <main key={tab} className="screen">
          {tab === "Profile" && (
            <section className="profile">
              <div className="hero">
                <small>{u.admin ? "Administrator" : "Reader & author"}</small>
                <h1>{u.name}</h1>
                <div className="sun" />
              </div>
              {stats}
              <div className="panel options">
                <button onClick={() => nav("Dashboard")}>
                  Reading dashboard <ArrowRight />
                </button>
                <button onClick={() => nav("Studio")}>
                  Author studio <ArrowRight />
                </button>
                {u.admin && (
                  <button onClick={() => nav("Admin")}>
                    Administration <Shield />
                  </button>
                )}
                <button onClick={() => nav("Settings")}>
                  Settings <ArrowRight />
                </button>
                <button onClick={() => H(true)}>
                  Support <LifeBuoy />
                </button>
                <button onClick={logout}>
                  Sign out <LogOut />
                </button>
              </div>
            </section>
          )}
          {tab === "Settings" && (
            <section className="panel profile">
              <small>Preferences</small>
              <h2>Settings</h2>
              <LinkEmail
                current={u.email}
                done={(email) => {
                  setU({ ...u, email });
                  notify("Email verified");
                }}
              />
              <button
                onClick={() => {
                  revoke(u.name + ":");
                  notify("AI permissions revoked for this tab", "warning");
                }}
              >
                Revoke AI permissions
              </button>
              <button onClick={toggle}>
                {dark ? <Sun /> : <Moon />}Switch to {dark ? "light" : "dark"}{" "}
                mode
              </button>
              <p>Reader text size · {size}px</p>
              <input
                aria-label="Reader size"
                type="range"
                min="15"
                max="37"
                value={size}
                onChange={(e) => Z(+e.target.value)}
              />
              <label>
                Reading font
                <select value={font} onChange={(e) => F(e.target.value)}>
                  <option>Georgia</option>
                  <option>Arial</option>
                  <option>Verdana</option>
                </select>
              </label>
              {status}
              <p>
                Conversation history stays in this browser tab. Clear individual
                chats from the assistant. Signing out clears all chats in this
                tab.
              </p>
            </section>
          )}
          {tab === "Dashboard" && (
            <>
              <small>Reader dashboard</small>
              <h1>Welcome, {u.name}</h1>
              {stats}
              {history}
              <h2>Reading history</h2>
              {!opened.length && (
                <p>Open your first book to start keeping track.</p>
              )}
              {opened.map((b) => (
                <div className="panel line" key={b.id}>
                  <div>
                    <h3>{b.title}</h3>
                    {b.genre} · Page {b.position + 1} ·{" "}
                    {new Date(b.recent).toLocaleDateString()}
                  </div>
                  <button onClick={() => run(() => read(b.id))}>Resume</button>
                </div>
              ))}
              <button className="solid" onClick={() => nav("Discover")}>
                Browse books
              </button>
            </>
          )}
          {(tab === "Discover" || tab === "Search" || shelf) && (
            <>
              {tab === "Discover" && !result && (
                <div className={"hero slide" + slide}>
                  <div key={slide} className="copy">
                    <small>{s[0]}</small>
                    <h1>{s[1]}</h1>
                    <p>{s[2]}</p>
                    <button
                      className="gold"
                      onClick={() =>
                        slide
                          ? nav(slide === 1 ? "Studio" : "My shelf")
                          : nav("Search")
                      }
                    >
                      {s[3]}
                      <ArrowRight />
                    </button>
                  </div>
                  <div className="sun" />
                  <div className="controls">
                    {slides.map((_, i) => (
                      <button
                        key={i}
                        aria-label={"Slide " + (i + 1)}
                        className={i === slide ? "dot on" : "dot"}
                        onClick={() => S(i)}
                      />
                    ))}
                    <button
                      aria-label="Toggle autoplay"
                      onClick={() => P(!pause)}
                    >
                      {pause ? <Play /> : <Pause />}
                    </button>
                  </div>
                </div>
              )}
              {!result && tab === "Discover" && (
                <>
                  {history}
                  <div className="quick">
                    <button onClick={() => nav("Dashboard")}>
                      <LibraryBig />
                      Reading history
                    </button>
                    <button onClick={() => nav("Studio")}>
                      <Feather />
                      Author studio
                    </button>
                    <button onClick={() => edit()}>
                      <Plus />
                      Upload a book
                    </button>
                    <button onClick={() => H(true)}>
                      <Sparkles />
                      AI setup
                    </button>
                  </div>
                </>
              )}
              <div className="line">
                <h2>
                  {shelf
                    ? "My shelf"
                    : result
                      ? "Search results"
                      : tab === "Search"
                        ? "Search the library"
                        : items.some((b) => b.saved || b.opened)
                          ? "Picked for you"
                          : "Explore the library"}
                </h2>
                <button className="search trigger" onClick={() => SP(true)}>
                  <Search />
                  {result || "Search by story, title or author"}
                </button>
              </div>
              <div className="row filters">
                {["All", ...new Set(items.map((b) => b.genre))].map((g) => (
                  <button
                    className={genre === g ? "active" : ""}
                    key={g}
                    onClick={() => G(g)}
                  >
                    {g}
                  </button>
                ))}
              </div>
              <div className="line toolbar">
                <small>
                  {
                    ordered.filter((b) => genre === "All" || b.genre === genre)
                      .length
                  }{" "}
                  titles
                </small>
                <div className="row">
                  <select
                    aria-label="Sort books"
                    value={sort}
                    onChange={(e) => order(e.target.value)}
                  >
                    {["Recommended", "Most read", "Newest", "Title"].map(
                      (t) => (
                        <option key={t}>{t}</option>
                      ),
                    )}
                  </select>
                  <button onClick={() => listView(!list)}>
                    {list ? "Grid view" : "List view"}
                  </button>
                </div>
              </div>
              <div className={list ? "list" : "grid"}>
                {ordered
                  .filter((b) => genre === "All" || genre === b.genre)
                  .map((b) => (
                    <article key={b.id}>
                      <button
                        className="book"
                        onClick={() => run(() => read(b.id))}
                      >
                        <Cover b={b} />
                      </button>
                      <div className="line">
                        <button
                          className="link"
                          onClick={() => run(() => read(b.id))}
                        >
                          <BookOpen />
                          {b.opened ? "Resume" : "Read"}
                        </button>
                        <button
                          aria-label={b.saved ? "Unsave" : "Save"}
                          onClick={() => action("book/" + b.id + "/save")}
                        >
                          <Bookmark fill={b.saved ? "currentColor" : "none"} />
                        </button>
                      </div>
                      <strong className="jacketTitle">{b.title}</strong>
                      <button
                        className="details"
                        onClick={() => {
                          detailStack.current = [];
                          show(b);
                        }}
                      >
                        Book details <ChevronRight />
                      </button>
                      <p>{b.summary}</p>
                    </article>
                  ))}
              </div>
              {tab === "Discover" && !result && genre === "All" && (
                <div className="columns extras">
                  <section className="panel">
                    <small>Community</small>
                    <h2>Most read</h2>
                    {[...items]
                      .sort((a, b) => b.readers - a.readers)
                      .filter((b) => b.readers)
                      .slice(0, 5)
                      .map((b) => (
                        <button
                          className="rank"
                          key={b.id}
                          onClick={() => show(b)}
                        >
                          {b.title}
                          <span>{b.readers} readers</span>
                        </button>
                      ))}
                    {!items.some((b) => b.readers) && (
                      <p>Open a book to start the community chart.</p>
                    )}
                  </section>
                  <aside className="panel">
                    <small>For authors</small>
                    <h2>Publish your story</h2>
                    <p>
                      Bring a PDF, EPUB or text file. Choose a cover and share
                      it with the library.
                    </p>
                    <button className="solid" onClick={() => edit()}>
                      Open editor <ArrowRight />
                    </button>
                  </aside>
                </div>
              )}
              {!items.length && (
                <p>
                  {shelf
                    ? "Save or open a book to see it here."
                    : "No matches. Try another phrase."}
                </p>
              )}
            </>
          )}
          {tab === "Studio" && (
            <>
              <small>AUTHOR DASHBOARD</small>
              {u.recovery.length > 0 && (
                <section className="panel">
                  <h3>Private autosaves</h3>
                  <p>Only you can see these changes.</p>
                  {u.recovery.map((r) => (
                    <div className="line" key={r.slot}>
                      <div>
                        <b>{r.title || "Untitled manuscript"}</b>
                        <p>{new Date(r.updated).toLocaleString()}</p>
                      </div>
                      <div className="row">
                        <button onClick={() => edit(r.book, r)}>Recover</button>
                        <button onClick={() => removeRecovery(r)}>
                          Discard
                        </button>
                      </div>
                    </div>
                  ))}
                </section>
              )}
              {status}
              <p>
                Choose New manuscript to import a book, upload a cover or use
                the AI writing tools.
              </p>
              <div className="line">
                <h1>Writing studio</h1>
                <button className="solid" onClick={() => edit()}>
                  <Plus />
                  New manuscript
                </button>
              </div>
              <p>
                {u.own.length} manuscripts ·{" "}
                {u.own.filter((b) => b.live).length} published
              </p>
              {u.own.map((b) => (
                <div className="line panel" key={b.id}>
                  <div>
                    <h3>{b.title}</h3>
                    {b.hidden
                      ? "Hidden"
                      : b.live
                        ? "Published"
                        : "Draft"} · {b.readers} readers
                  </div>
                  <button onClick={() => edit(b.id)}>
                    Edit <Feather />
                  </button>
                </div>
              ))}
            </>
          )}
          {tab === "Editor" && (
            <div className="columns">
              <form
                noValidate
                className="panel"
                onSubmit={(e) => {
                  e.preventDefault();
                  const live =
                    (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                      "value",
                    ) === "publish";
                  run(async () => {
                    if (
                      ![
                        draft.title,
                        draft.genre,
                        draft.summary,
                        draft.body,
                      ].every((x) => x.trim())
                    )
                      throw Error(
                        "Add a title, genre, summary and story before saving. Partial drafts are autosaved.",
                      );
                    await pendingSave.current.catch(() => {});
                    const saved = await api("write", {
                      ...draft,
                      live,
                      slot: slot.current,
                    });
                    if (!draft.id) {
                      const oldKey =
                        "folio-chat:" + u.name + ":writer:" + newThread.current;
                      const data = sessionStorage.getItem(oldKey);
                      if (data) {
                        sessionStorage.setItem(
                          "folio-chat:" + u.name + ":writer:" + saved.id,
                          data,
                        );
                        sessionStorage.removeItem(oldKey);
                      }
                    }
                    if (trail.current.at(-1)?.tab === "Studio")
                      trail.current.pop();
                    await home("Studio");
                    notify(live ? "Published successfully" : "Draft saved");
                  });
                }}
              >
                <h2>Manuscript</h2>
                <p role="status" className="autosaved">
                  {stamp}
                </p>
                {(["title", "genre", "summary"] as const).map((k) => (
                  <label key={k}>
                    {k}
                    <input
                      required
                      maxLength={{ title: 100, genre: 40, summary: 600 }[k]}
                      value={draft[k]}
                      onChange={(e) => D({ ...draft, [k]: e.target.value })}
                    />
                  </label>
                ))}
                <label>
                  Import TXT, PDF or EPUB
                  <input
                    type="file"
                    accept=".txt,.pdf,.epub"
                    onChange={(e) => upload(e.target.files?.[0], "body")}
                  />
                </label>
                <p>Editable text only · 8 MB · 300,000 characters · no scans</p>
                {(["cover", "art"] as const).map((k) => (
                  <label key={k}>
                    Upload {k === "cover" ? "cover" : "illustration"}
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp"
                      onChange={(e) => upload(e.target.files?.[0], k)}
                    />
                  </label>
                ))}
                <label>
                  Story
                  <textarea
                    aria-label="Story"
                    required
                    rows={17}
                    maxLength={300000}
                    value={draft.body}
                    onChange={(e) => D({ ...draft, body: e.target.value })}
                  />
                </label>
                <p>
                  {draft.body.trim()
                    ? draft.body.trim().split(/\s+/).length
                    : 0}{" "}
                  words
                </p>
                <div className="row">
                  <button disabled={busy} value="draft">
                    {draft.live ? "Unpublish to draft" : "Save draft"}
                  </button>
                  <button disabled={busy} className="solid" value="publish">
                    {draft.live ? "Update publication" : "Publish"}
                  </button>
                </div>
              </form>
              <aside className="studioAI">
                <Assistant
                  provider={u.writer}
                  scope={u.name + ":writer:" + (draft.id || newThread.current)}
                  source={[draft.title, draft.summary, draft.body].join("\n")}
                />
                <section
                  className={"panel artPanel " + (artwork ? "thinking" : "")}
                >
                  <h3>Artwork</h3>
                  <Designer
                    book={draft}
                    author={u.name}
                    busy={busy}
                    apply={(file) => upload(file, "cover")}
                  />
                  <p>
                    {u.artist} ·{" "}
                    {u.images
                      ? "Preview before saving your manuscript"
                      : "Configure server credentials or upload artwork"}
                  </p>
                  {artwork && (
                    <div className="progressAI">Composing artwork…</div>
                  )}
                  {(["cover", "art"] as const).map((k) => (
                    <div key={k}>
                      <button
                        disabled={!u.images || busy}
                        onClick={() => ai(k)}
                      >
                        {draft[k] ? "Regenerate" : "Generate"}{" "}
                        {k === "cover" ? "cover" : "illustration"}
                      </button>
                      {draft[k] && (
                        <>
                          <img alt={k} src={"/api/image/" + draft[k]} />
                          <a
                            className="saveArt"
                            href={"/api/image/" + draft[k]}
                            download={k + ".png"}
                          >
                            Save PNG
                          </a>
                          <button onClick={() => D({ ...draft, [k]: "" })}>
                            Remove
                          </button>
                        </>
                      )}
                    </div>
                  ))}
                </section>
              </aside>
            </div>
          )}
          {page && (
            <section className={"panel reader " + (dark ? "night" : "")}>
              <div className="row">
                <button onClick={toggle}>
                  <Moon />
                </button>
                <button onClick={() => Z(Math.max(size - 2, 15))}>A−</button>
                <button onClick={() => Z(Math.min(size + 2, 37))}>A+</button>
                <select value={font} onChange={(e) => F(e.target.value)}>
                  <option>Georgia</option>
                  <option>Arial</option>
                  <option>Verdana</option>
                </select>
              </div>
              <h2>{page.title}</h2>
              <progress value={page.page + 1} max={page.count} />
              <div className="row">
                <button
                  onClick={() => {
                    if (!window.speechSynthesis)
                      return E("Speech unavailable in this browser");
                    speechSynthesis.cancel();
                    speechSynthesis.speak(
                      new SpeechSynthesisUtterance(
                        page.text.replace(/[\u200b\u200c\u2063]/g, ""),
                      ),
                    );
                  }}
                >
                  Read aloud
                </button>
                <button onClick={() => window.speechSynthesis?.cancel()}>
                  Stop audio
                </button>
                <form
                  noValidate
                  onSubmit={(e) => {
                    e.preventDefault();
                    const n = Number(
                      new FormData(e.currentTarget).get("target"),
                    );
                    if (!Number.isInteger(n) || n < 1 || n > page.count)
                      return notify("Enter a valid page number", "warning");
                    turn(n - 1);
                  }}
                  className="row"
                >
                  <input
                    aria-label="Page number"
                    key={page.page}
                    name="target"
                    type="number"
                    min={1}
                    max={page.count}
                    required
                    defaultValue={page.page + 1}
                  />
                  <button>Go to page</button>
                </form>
              </div>
              {page.art && page.page === 0 && (
                <img src={"/api/image/" + page.art} alt="Story illustration" />
              )}
              <div
                className="prose"
                onCopy={(e) => e.preventDefault()}
                onContextMenu={(e) => e.preventDefault()}
                style={{ fontSize: size, fontFamily: font }}
              >
                <div className="mark">
                  {Array(10).fill(page.stamp).join("　　")}
                </div>
                {page.text}
              </div>
              <small>{page.stamp}</small>
              <div className="line">
                <button
                  disabled={!page.page}
                  onClick={() => turn(page.page - 1)}
                >
                  <ChevronLeft />
                  Previous
                </button>
                {page.page + 1} / {page.count}
                <button
                  disabled={page.page + 1 >= page.count}
                  onClick={() => turn(page.page + 1)}
                >
                  Next
                  <ChevronRight />
                </button>
              </div>
              <label>
                Private notes
                <textarea
                  value={note}
                  maxLength={10000}
                  onChange={(e) => N(e.target.value)}
                />
              </label>
              <div className="row">
                <button
                  className="solid"
                  onClick={() =>
                    run(async () => {
                      await mark(page.page);
                      notify("Bookmark and note saved");
                    })
                  }
                >
                  Save bookmark
                </button>
              </div>
              <Assistant
                reader
                key={page.id}
                provider={u.writer}
                scope={u.name + ":reader:" + page.id}
                source={page.text.replace(/[\u200b\u200c\u2063]/g, "")}
              />
              <h3>Reader discussion</h3>
              {page.reviews.map((r) => (
                <p key={r.member}>
                  <b>{r.member}</b> {r.comment}
                  {(u.admin || u.name === r.member) && (
                    <button
                      onClick={() =>
                        run(async () => {
                          await mark(page.page);
                          await api("book/" + page.id + "/remove", {
                            member: r.member,
                          });
                          await read(page.id, page.page);
                        })
                      }
                    >
                      Remove
                    </button>
                  )}
                </p>
              ))}
              <form
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = e.currentTarget;
                  run(async () => {
                    await mark(page.page);
                    await api("book/" + page.id + "/review", {
                      comment: new FormData(f).get("comment"),
                    });
                    await read(page.id, page.page);
                    f.reset();
                  });
                }}
              >
                <input
                  name="comment"
                  required
                  maxLength={500}
                  placeholder="Share a public review"
                />
                <button>Post or update</button>
              </form>
            </section>
          )}
          {tab === "Admin" && u.admin && (
            <>
              <small>ADMINISTRATION</small>
              <h1>Library overview</h1>
              <p>
                {u.members.length} accounts · {u.catalog.length} publications ·{" "}
                {u.catalog.filter((b) => b.hidden).length} hidden
              </p>
              <div className="columns">
                <section className="panel">
                  <h2>Publications</h2>
                  {u.catalog.map((b) => (
                    <div className="line" key={b.id}>
                      <div>
                        <b>{b.title}</b>
                        <p>
                          {authorLabel(b.author)} · {b.readers} readers
                        </p>
                      </div>
                      <button onClick={() => action("book/" + b.id + "/hide")}>
                        {b.hidden ? "Restore" : "Hide"}
                      </button>
                    </div>
                  ))}
                </section>
                <aside className="panel">
                  <h2>Members</h2>
                  {u.members.map((v) => (
                    <div className="line" key={v.name}>
                      {authorLabel(v.name)}
                      {!v.admin && v.name !== "folio" && (
                        <button
                          onClick={() => action("block", { name: v.name })}
                        >
                          {v.blocked ? "Restore" : "Suspend"}
                        </button>
                      )}
                    </div>
                  ))}
                </aside>
              </div>
            </>
          )}
        </main>
        <footer>
          Leafmark · Digital library
          <button onClick={() => H(true)}>Support</button>
          <button onClick={() => viewport.current?.scrollTo(0, 0)}>
            Back to top ↑
          </button>
        </footer>
      </div>
    </>
  );
}
