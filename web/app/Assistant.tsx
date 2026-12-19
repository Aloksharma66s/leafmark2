"use client";
import { useChoice } from "./Modal";
import { useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import {
  ArrowLeft,
  Copy,
  Expand,
  Send,
  RefreshCw,
  ThumbsUp,
  ThumbsDown,
  Square,
  Trash2,
} from "lucide-react";
type Reply = {
  id: string;
  question: string;
  text: string;
  vote?: string;
  error?: string;
};
type Props = {
  scope: string;
  provider: string;
  source: string;
  reader?: boolean;
};
export function Assistant({ scope, provider, source, reader = false }: Props) {
  const { choose, modal } = useChoice();
  const [log, set] = useState<Reply[]>([]),
    [input, type] = useState(""),
    [running, start] = useState(false),
    [wide, expand] = useState(false),
    [notice, tell] = useState(""),
    [loaded, ready] = useState(false);
  const ctrl = useRef<AbortController | null>(null),
    thread = useRef<HTMLDivElement>(null),
    panel = useRef<HTMLDivElement>(null);
  const prompts: Record<string, string> = {
    Characters: "Develop the characters and suggest their motivations.",
    Plot: "Suggest three plot developments.",
    Consistency: "Check continuity, timeline and character consistency.",
    "Key themes": "Identify the central themes of this page.",
  };
  const key = "folio-chat:" + scope;
  useEffect(() => {
    try {
      set(JSON.parse(sessionStorage.getItem(key) || "[]"));
    } catch {}
    ready(true);
    return () => ctrl.current?.abort();
  }, [key]);
  useEffect(() => {
    if (loaded)
      try {
        sessionStorage.setItem(key, JSON.stringify(log));
      } catch {}
  }, [loaded, key, log]);
  useEffect(() => {
    if (wide) {
      const before = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      const esc = (e: KeyboardEvent) => {
        if (e.key === "Escape") expand(false);
      };
      window.addEventListener("keydown", esc);
      return () => {
        document.body.style.overflow = before;
        window.removeEventListener("keydown", esc);
      };
    }
  }, [wide]);
  const patch = (id: string, p: Partial<Reply>) =>
    set((old) => old.map((x) => (x.id === id ? { ...x, ...p } : x)));
  async function ask(question: string, redo = false) {
    question = question.trim();
    if (!question || running) return;
    if (
      provider !== "ollama" &&
      !sessionStorage.getItem("consent:" + scope + provider)
    ) {
      if (
        (await choose(
          "Ask " + provider + " for help?",
          "Leafmark will send your question, up to four recent exchanges and up to 12,000 characters of " +
            (reader
              ? "the current page"
              : "the title, summary and opening manuscript text") +
            ". Permission applies to this " +
            (reader ? "book" : "manuscript") +
            " and provider in this tab. Revoke it in Settings. Usage limits may apply.",
          ["Allow and send", "Cancel"],
        )) !== 0
      )
        return;
      sessionStorage.setItem("consent:" + scope + provider, "1");
    }
    const prev = redo ? log.slice(0, -1) : log;
    const id = crypto.randomUUID(),
      ac = new AbortController();
    ctrl.current = ac;
    start(true);
    tell("");
    type("");
    set([...prev.slice(-19), { id, question, text: "" }]);
    let text = "",
      done = false;
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        signal: ac.signal,
        headers: { "X-Folio": "1", "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          mode: reader ? "reader" : "writer",
          text: source.slice(0, 12000),
          history: prev
            .filter((x) => x.text && !x.error)
            .slice(-4)
            .flatMap((x) => [
              { role: "user", content: x.question },
              { role: "assistant", content: x.text.slice(0, 6000) },
            ]),
        }),
      });
      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({}));
        throw Error(
          typeof err.detail === "string"
            ? err.detail
            : "Could not start the assistant. Check your session and settings.",
        );
      }
      const pipe = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let pending = "";
      for (;;) {
        const chunk = await pipe.read();
        if (chunk.done) break;
        pending += chunk.value;
        const lines = pending.split("\n");
        pending = lines.pop() || "";
        for (const line of lines) {
          if (!line) continue;
          const event = JSON.parse(line);
          if (event.error) throw Error(event.error);
          if (event.done) done = true;
          if (event.delta) {
            text += event.delta;
            patch(id, { text });
          }
        }
      }
      if (!done) throw Error("Stream interrupted. Try regenerating.");
    } catch (e) {
      patch(id, {
        error: ac.signal.aborted ? "Stopped by you." : (e as Error).message,
      });
    } finally {
      start(false);
      ctrl.current = null;
    }
  }
  useEffect(() => {
    const el = thread.current;
    if (el && running) el.scrollTop = el.scrollHeight;
  }, [log, running]);
  async function vote(id: string, vote: string) {
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "X-Folio": "1", "Content-Type": "application/json" },
        body: JSON.stringify({ id, vote }),
      });
      if (!res.ok) throw Error();
      patch(id, { vote });
      tell("Feedback saved.");
    } catch {
      tell("Could not save feedback.");
    }
  }
  return (
    <div className={wide ? "aiWide" : ""}>
      {modal}
      <div ref={panel} className={"assistant " + (running ? "thinking" : "")}>
        <div className="aiHead">
          <span className="spark">✦</span>
          <div>
            <h3>Leafmark AI</h3>
            <p>
              {reader ? "Reader assistant" : "Writing partner"} · {provider}
            </p>
          </div>
          <button
            aria-label={wide ? "Back to workspace" : "Expand assistant"}
            onClick={() => expand(!wide)}
          >
            {wide ? <ArrowLeft /> : <Expand />}
          </button>
        </div>
        <div className="row chips">
          {(reader
            ? ["Explain", "Summarize", "Key themes"]
            : ["Proofread", "Outline", "Characters", "Plot", "Consistency"]
          ).map((t) => (
            <button
              disabled={running}
              key={t}
              onClick={() =>
                ask(
                  prompts[t] || t + " this " + (reader ? "page" : "manuscript"),
                )
              }
            >
              {t}
            </button>
          ))}
        </div>
        <div className="thread" ref={thread} aria-live="polite">
          {log.map((x, i) => (
            <div key={x.id}>
              <div className="prompt">{x.question}</div>
              <div className="markdown">
                <Markdown
                  remarkPlugins={[gfm]}
                  skipHtml
                  disallowedElements={["img", "a", "input"]}
                  unwrapDisallowed
                >
                  {x.text}
                </Markdown>
              </div>
              {x.error && <p role="alert">{x.error}</p>}
              {(!running || i < log.length - 1) && (
                <div className="row chattools">
                  {x.text && (
                    <button
                      aria-label="Copy response"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(x.text);
                          tell("Copied.");
                        } catch {
                          tell(
                            "Clipboard unavailable. Select the response to copy it.",
                          );
                        }
                      }}
                    >
                      <Copy />
                    </button>
                  )}
                  {i === log.length - 1 && (
                    <button
                      aria-label="Regenerate"
                      onClick={() => ask(x.question, true)}
                    >
                      <RefreshCw />
                      Retry
                    </button>
                  )}
                  {x.text &&
                    (["up", "down"] as const).map((v) => (
                      <button
                        key={v}
                        aria-label={v === "up" ? "Helpful" : "Unhelpful"}
                        aria-pressed={x.vote === v}
                        onClick={() => vote(x.id, v)}
                      >
                        {v === "up" ? <ThumbsUp /> : <ThumbsDown />}
                      </button>
                    ))}
                </div>
              )}
            </div>
          ))}
        </div>
        {running && (
          <div className="progressAI" role="status">
            {log.at(-1)?.text
              ? "Writing…"
              : reader
                ? "Reading the page…"
                : "Analyzing your manuscript…"}
            <button onClick={() => ctrl.current?.abort()}>
              <Square /> Stop
            </button>
          </div>
        )}
        <form
          noValidate
          className="ask"
          onSubmit={(e) => {
            e.preventDefault();
            ask(input);
          }}
        >
          <textarea
            maxLength={1500}
            value={input}
            onChange={(e) => type(e.target.value)}
            placeholder={log.length ? "Ask a follow-up…" : "Ask Leafmark AI…"}
            rows={2}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                ask(input);
              }
            }}
          />
          <button
            aria-label="Send question"
            className="solid"
            disabled={!input.trim() || running}
          >
            <Send />
          </button>
        </form>
        <div className="aiFoot">
          {notice || "History in this tab"}
          {!!log.length && (
            <button
              disabled={running}
              onClick={() => {
                set([]);
                tell("");
                sessionStorage.removeItem("consent:" + scope + provider);
              }}
            >
              <Trash2 />
              Clear
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
