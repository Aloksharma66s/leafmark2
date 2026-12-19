"use client";
import { useRef, useEffect, useState } from "react";
export function Modal({
  title,
  children,
  close,
  cls = "",
}: {
  title: string;
  children: React.ReactNode;
  close: () => void;
  cls?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    el.querySelector("input")?.focus();
    return () => el.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      className={"pop " + cls}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="popBody">{children}</div>
    </dialog>
  );
}
export function useChoice() {
  const [request, set] = useState<{
    title: string;
    description: string;
    buttons: string[];
    finish: (i: number) => void;
  } | null>(null);
  function choose(title: string, description: string, buttons: string[]) {
    return new Promise<number>((resolve) =>
      set({
        title,
        description,
        buttons,
        finish: (i: number) => {
          set(null);
          resolve(i);
        },
      }),
    );
  }
  const modal = request && (
    <Modal title={request.title} close={() => request.finish(-1)}>
      <h3>{request.title}</h3>
      <p>{request.description}</p>
      <div className="row">
        {request.buttons.map((t, i) => (
          <button
            key={t}
            className={i === 0 ? "solid" : ""}
            onClick={() => request.finish(i)}
          >
            {t}
          </button>
        ))}
      </div>
    </Modal>
  );
  return { choose, modal };
}
export function revoke(scope: string) {
  for (const k of Object.keys(sessionStorage))
    if (k.startsWith("consent:" + scope)) sessionStorage.removeItem(k);
}
