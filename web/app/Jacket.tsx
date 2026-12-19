"use client";
import { useState, useEffect, useRef } from "react";
import type { Book } from "./page";

const editions = [
  "The Last Ferry",
  "Orbit of Silence",
  "The Tea Garden",
  "Paper Moons",
  "A Map of Rain",
  "The Blue Hour",
  "After the Whistle",
  "The Borrowed Sky",
  "Northbound",
  "The Quiet Stand",
  "A Second Sunrise",
  "The House of Keys",
  "Monsoon Letters",
];
export const authorLabel = (s: string) =>
  s === "folio" ? "Leafmark Editions" : s;
export function jacket(b: Book) {
  if (b.cover) return "/api/image/" + b.cover;
  const i = b.author === "folio" ? editions.indexOf(b.title) : -1;
  return i < 0 ? "" : "/art/" + (i === 12 ? "valley" : i) + ".webp";
}
export function Cover({ b }: { b: Book }) {
  const src = jacket(b);
  const printed = !b.cover && src && editions.indexOf(b.title) < 6;
  return (
    <div
      className={"cover c" + (b.id % 6) + (src ? " illustrated" : "")}
      role="img"
      aria-label={b.title + " by " + authorLabel(b.author)}
      style={
        src
          ? {
              backgroundImage:
                (printed
                  ? ""
                  : "linear-gradient(#07171299,transparent 65%,#071712bb),") +
                "url(" +
                src +
                ")",
              backgroundSize: printed ? "100% 100%" : "cover",
            }
          : {}
      }
    >
      {!printed && (
        <>
          <small>{b.genre}</small>
          <strong
            className={
              b.title.length > 40 ? "long" : b.title.length > 19 ? "medium" : ""
            }
          >
            {b.title}
          </strong>
          {!src && <i />}
          <small>{authorLabel(b.author)}</small>
        </>
      )}
    </div>
  );
}
const themes = [
  "Valley",
  "Football",
  "Kite",
  "Night train",
  "Goalkeeper",
  "Summit",
  "Golden key",
];
export function Designer({
  book,
  author,
  apply,
  busy,
}: {
  book: Book;
  author: string;
  apply: (f: File) => void;
  busy: boolean;
}) {
  const [theme, setTheme] = useState("valley"),
    [preview, setPreview] = useState(""),
    [error, setError] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const title = book.title.trim() || "Untitled";
  const src =
    theme === "current" && book.cover
      ? "/api/image/" + book.cover
      : "/art/" + (theme === "current" ? "valley" : theme) + ".webp";
  useEffect(() => {
    let valid = true;
    const img = new Image();
    setPreview("");
    setError("");
    img.onerror = () => {
      if (valid) setError("Cannot load this artwork. Try another design.");
    };
    img.onload = () => {
      if (!valid || !canvas.current) return;
      const el = canvas.current,
        ctx = el.getContext("2d")!;
      const scale = Math.max(900 / img.width, 1350 / img.height);
      ctx.drawImage(
        img,
        (900 - img.width * scale) / 2,
        (1350 - img.height * scale) / 2,
        img.width * scale,
        img.height * scale,
      );
      const shade = ctx.createLinearGradient(0, 0, 0, 1350);
      shade.addColorStop(0, "#071e1af0");
      shade.addColorStop(0.55, "#071e1a22");
      shade.addColorStop(1, "#071e1acc");
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, 900, 1350);
      ctx.fillStyle = "#ffe2ab";
      ctx.textAlign = "center";
      ctx.font = "bold 26px sans-serif";
      ctx.fillText(
        (book.genre.trim() || "Leafmark").toUpperCase(),
        450,
        106,
        760,
      );
      ctx.fillStyle = "#fff8e7";
      let size = 100,
        lines: string[] = [];
      for (; size >= 32; size -= 4) {
        ctx.font = "bold " + size + "px Georgia, serif";
        lines = [""];
        for (const word of title.split(/\s+/)) {
          const i = lines.length - 1,
            next = (lines[i] + " " + word).trim();
          if (lines[i] && ctx.measureText(next).width > 760) lines.push(word);
          else lines[i] = next;
        }
        if (lines.length * size <= 420) break;
      }
      lines.forEach((line, i) =>
        ctx.fillText(line, 450, 155 + size * (1 + i * 1.1), 760),
      );
      ctx.font = "42px Georgia,serif";
      ctx.fillText(author, 450, 1250, 760);
      setPreview(el.toDataURL("image/png"));
    };
    img.src = src;
    return () => {
      valid = false;
    };
  }, [src, title, book.genre, author]);
  return (
    <details className="designer">
      <summary>Design a cover</summary>
      <p>
        Use bundled artwork or add a title to a generated image. No AI request
        is made here.
      </p>
      <select
        aria-label="Cover background"
        value={theme === "current" && !book.cover ? "valley" : theme}
        onChange={(e) => setTheme(e.target.value)}
      >
        {book.cover && <option value="current">Current cover</option>}
        {themes.map((t, i) => (
          <option key={t} value={i ? String(5 + i) : "valley"}>
            {t}
          </option>
        ))}
      </select>
      <canvas ref={canvas} width={900} height={1350} hidden={!preview} />
      {error && <p role="alert">{error}</p>}
      {preview && (
        <a className="saveArt" href={preview} download="Leafmark-cover.png">
          Download titled PNG
        </a>
      )}
      {theme !== "current" && (
        <button
          type="button"
          disabled={busy || !preview}
          onClick={() => {
            const image = new Image();
            image.onload = () => {
              const el = document.createElement("canvas");
              el.width = 900;
              el.height = 1350;
              const scale = Math.max(900 / image.width, 1350 / image.height);
              el.getContext("2d")!.drawImage(
                image,
                (900 - image.width * scale) / 2,
                (1350 - image.height * scale) / 2,
                image.width * scale,
                image.height * scale,
              );
              el.toBlob(
                (blob) => {
                  if (blob)
                    apply(
                      new File([blob], "cover.jpg", { type: "image/jpeg" }),
                    );
                },
                "image/jpeg",
                0.92,
              );
            };
            image.src = src;
          }}
        >
          Use background on book
        </button>
      )}
      <p>
        The library adds the title and author automatically. Save the draft to
        keep changes.
      </p>
    </details>
  );
}
