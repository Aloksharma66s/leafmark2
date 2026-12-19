"use client";
import { useState, useEffect, useRef } from "react";
import { ArrowLeft, Search, X, Clock, ArrowRight } from "lucide-react";
import { Modal } from "./Modal";
import { Cover, authorLabel, jacket } from "./Jacket";
import type { Book } from "./page";
export default function Spotlight({
  who,
  initial,
  close,
  all,
  open,
}: {
  who: string;
  initial: string;
  close: () => void;
  all: (q: string) => void;
  open: (b: Book) => void;
}) {
  const key = "recent:" + who;
  const [q, Q] = useState(initial),
    [items, I] = useState<Book[]>([]),
    [recent, R] = useState<string[]>([]),
    [loading, L] = useState(true),
    [error, E] = useState(""),
    [active, A] = useState(-1),
    [detail, D] = useState<Book | null>(null),
    [leaving, V] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const term = q.trim();
  useEffect(() => {
    try {
      R(JSON.parse(sessionStorage.getItem(key) || "[]"));
    } catch {}
  }, [key]);
  function remember() {
    if (!term) return;
    const m = [term, ...recent.filter((t) => t !== term)].slice(0, 6);
    R(m);
    sessionStorage.setItem(key, JSON.stringify(m));
  }
  useEffect(() => {
    const ctrl = new AbortController();
    L(true);
    E("");
    A(-1);
    I([]);
    const timer = setTimeout(
      async () => {
        try {
          const res = await fetch(
            "/api/home?suggest=true&search=" + encodeURIComponent(term),
            { signal: ctrl.signal, cache: "no-store" },
          );
          if (!res.ok) throw Error();
          const data = await res.json();
          if (!ctrl.signal.aborted) I(data.books);
        } catch {
          if (!ctrl.signal.aborted)
            E("Search unavailable. Check your connection or sign in again.");
        } finally {
          if (!ctrl.signal.aborted) L(false);
        }
      },
      term ? 250 : 0,
    );
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [term]);
  useEffect(() => {
    document
      .getElementById("match" + active)
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);
  function dismiss() {
    V(true);
    setTimeout(close, 160);
  }
  function back() {
    D(null);
    requestAnimationFrame(() => input.current?.focus());
  }
  function pick(b: Book) {
    remember();
    D(b);
  }
  function submit() {
    if (term) {
      remember();
      all(term);
    }
  }
  return (
    <Modal
      title="Search Leafmark"
      cls={"spot " + (leaving ? "leaving" : "")}
      close={dismiss}
    >
      {detail ? (
        <>
          <div className="spotLine">
            <button onClick={back}>
              <ArrowLeft />
              Back to results
            </button>
            <button aria-label="Close search" onClick={dismiss}>
              <X />
            </button>
          </div>
          <div className="insight">
            <div className="detailJacket">
              <Cover b={detail} />
            </div>
            <small>{detail.genre}</small>
            <h2>{detail.title}</h2>
            <b>By {authorLabel(detail.author)}</b>
            <p>{detail.summary}</p>
            <p>
              {detail.readers} readers · {detail.comments} reviews
            </p>
            <button className="solid" onClick={() => open(detail)}>
              {detail.opened ? "Resume" : "Read now"}
              <ArrowRight />
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="spotLine">
            <Search />
            <input
              ref={input}
              role="combobox"
              aria-label="Search books"
              aria-controls="matches"
              aria-expanded="true"
              aria-autocomplete="list"
              aria-activedescendant={active >= 0 ? "match" + active : undefined}
              placeholder="Search by title, author or idea…"
              value={q}
              maxLength={250}
              onChange={(e) => Q(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (["ArrowDown", "ArrowUp"].includes(e.key) && items.length) {
                  e.preventDefault();
                  A(
                    e.key === "ArrowDown"
                      ? (active + 1) % items.length
                      : active <= 0
                        ? items.length - 1
                        : active - 1,
                  );
                }
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (items[active]) pick(items[active]);
                  else if (items.length) pick(items[0]);
                  else submit();
                }
              }}
            />
            {q && (
              <button
                onClick={() => {
                  Q("");
                  input.current?.focus();
                }}
              >
                Clear
              </button>
            )}
            <button aria-label="Close search" onClick={dismiss}>
              <X />
            </button>
          </div>
          <div className="suggest">
            {!term && !!recent.length && (
              <div className="recent">
                <div className="row">
                  <small>Recent searches</small>
                  <button
                    onClick={() => {
                      R([]);
                      sessionStorage.removeItem(key);
                    }}
                  >
                    Clear history
                  </button>
                </div>
                <div className="row">
                  {recent.map((t) => (
                    <button
                      key={t}
                      onClick={() => {
                        Q(t);
                        input.current?.focus();
                      }}
                    >
                      <Clock />
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <small>
              {term ? "Best matches" : "Trending books · most readers"}
            </small>
            {loading ? (
              <div className="bones" role="status" aria-label="Searching">
                <i />
                <i />
              </div>
            ) : error ? (
              <p role="alert">{error}</p>
            ) : (
              !items.length && (
                <p>No titles found. Try another word or theme.</p>
              )
            )}
            <div id="matches" role="listbox" aria-label="Suggestions">
              {items.map((b, i) => (
                <button
                  key={b.id}
                  role="option"
                  id={"match" + i}
                  aria-selected={active === i}
                  onClick={() => pick(b)}
                >
                  <span
                    className={"mini c" + (b.id % 6)}
                    style={
                      jacket(b)
                        ? {
                            backgroundImage: "url(" + jacket(b) + ")",
                            backgroundSize: "100% 100%",
                          }
                        : {}
                    }
                  >
                    {!jacket(b) && b.title[0]}
                  </span>
                  <span>
                    <b>{b.title}</b>
                    <span>
                      {authorLabel(b.author)} · {b.genre}
                    </span>
                  </span>
                  <ArrowRight />
                </button>
              ))}
            </div>
          </div>
          {term && (
            <button className="seeAll" onClick={submit}>
              View all results <ArrowRight />
            </button>
          )}
        </>
      )}
    </Modal>
  );
}
