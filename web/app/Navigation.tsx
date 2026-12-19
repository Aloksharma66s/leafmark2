"use client";
import { useRef, useState } from "react";
import {
  House,
  Search,
  LibraryBig,
  Feather,
  CircleUserRound,
  Menu,
  Sun,
  Moon,
  Settings,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Shield,
  ChevronRight,
  X,
  Sparkles,
  ArrowLeft,
} from "lucide-react";
const tabs = [
  ["Discover", "Home", House],
  ["Search", "Search", Search],
  ["My shelf", "My Shelf", LibraryBig],
  ["Studio", "Studio", Feather],
  ["Profile", "Profile", CircleUserRound],
] as const;
export function Navigation({
  user,
  tab,
  go,
  back,
  dark,
  toggle,
  help,
  logout,
}: {
  user: { name: string; admin: boolean };
  tab: string;
  go: (t: string) => void;
  back: () => void;
  dark: boolean;
  toggle: () => void;
  help: () => void;
  logout: () => void;
}) {
  const drawer = useRef<HTMLDialogElement>(null);
  const [closing, close] = useState(false);
  function dismiss(action?: () => void) {
    if (closing) return;
    close(true);
    setTimeout(() => {
      drawer.current?.close();
      close(false);
      document.body.style.overflow = "";
      action?.();
    }, 200);
  }
  const active =
    tab === "Editor"
      ? "Studio"
      : tab === "Reader"
        ? "My shelf"
        : ["Settings", "Dashboard", "Admin"].includes(tab)
          ? "Profile"
          : tab;
  const side = [
    tabs[0],
    tabs[1],
    ["Dashboard", "Dashboard", LayoutDashboard],
    ["My shelf", "My library", LibraryBig],
    ["Studio", "Author studio", Feather],
    ...(user.admin ? [["Admin", "Administration", Shield] as const] : []),
    ["Settings", "Settings", Settings],
  ] as const;
  return (
    <>
      <header className="mast">
        <div className="row">
          <button
            aria-label="Open menu"
            onClick={() => {
              drawer.current?.showModal();
              document.body.style.overflow = "hidden";
            }}
          >
            <Menu />
          </button>
          <button className="brand" onClick={() => go("Discover")}>
            <LibraryBig />
            Leafmark
          </button>
        </div>
        <div className="row">
          <button aria-label="Open search" onClick={() => go("Search")}>
            <Search />
          </button>
          <button aria-label="Toggle theme" onClick={toggle}>
            {dark ? <Sun /> : <Moon />}
          </button>
          <button aria-label="Support" onClick={help}>
            <LifeBuoy />
          </button>
          <button className="avatar" onClick={() => go("Profile")}>
            <CircleUserRound />
            <span>{user.name}</span>
          </button>
        </div>
      </header>
      <nav className="dock" aria-label="Main navigation">
        <span
          className="indicator"
          style={{
            transform:
              "translateX(" +
              100 *
                Math.max(
                  0,
                  tabs.findIndex((t) => t[0] === active),
                ) +
              "%)",
          }}
        />
        {tabs.map(([id, title, Icon]) => (
          <button
            key={id}
            onClick={() => go(id)}
            aria-current={active === id ? "page" : undefined}
          >
            <Icon />
            {title}
          </button>
        ))}
      </nav>
      <dialog
        className={"drawer " + (closing ? "closing" : "")}
        ref={drawer}
        aria-label="Navigation"
        onCancel={(e) => {
          e.preventDefault();
          dismiss();
        }}
        onClick={(e) => {
          if (e.clientX > e.currentTarget.getBoundingClientRect().right)
            dismiss();
        }}
      >
        <div className="drawerHead">
          <CircleUserRound />
          <div>
            Welcome back<h3>{user.name}</h3>
          </div>
          <button aria-label="Close menu" onClick={() => dismiss()}>
            <X />
          </button>
        </div>
        <button onClick={() => dismiss(() => go("Profile"))}>
          <CircleUserRound />
          Profile
          <ChevronRight />
        </button>
        {side.map(([id, title, Icon]) => (
          <button
            key={id}
            className={tab === id ? "active" : ""}
            onClick={() => dismiss(() => go(id))}
          >
            <Icon />
            {title}
            <ChevronRight />
          </button>
        ))}
        <button onClick={() => dismiss(toggle)}>
          {dark ? <Sun /> : <Moon />}
          {dark ? "Light" : "Dark"} mode
          <ChevronRight />
        </button>
        <button onClick={() => dismiss(help)}>
          <Sparkles />
          AI & support
          <ChevronRight />
        </button>
        <button onClick={() => dismiss(logout)}>
          <LogOut />
          Sign out
        </button>
      </dialog>
      {tab !== "Discover" && (
        <button className="return" onClick={back}>
          <ArrowLeft />
          Back
        </button>
      )}
    </>
  );
}
