"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Wordmark from "./Wordmark";
import { getSession, type SessionUser } from "@/lib/session";

const links = [
  { href: "/demo", label: "Watch the demo" },
  { href: "#how", label: "How it works" },
  { href: "#capabilities", label: "Capabilities" },
];

export default function SiteNav() {
  const [user, setUser] = useState<SessionUser | null>(null);

  useEffect(() => {
    // Read the browser-local session after mount so server and client markup match
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUser(getSession());
  }, []);

  return (
    <header className="absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-4 px-5 py-5 md:px-8">
      <Wordmark />
      <nav aria-label="Primary" className="hidden md:block">
        <ul className="flex items-center gap-8 text-[12px] font-bold uppercase tracking-[0.14em]">
          {links.map((l, i) => (
            <li key={l.href}>
              <a href={l.href} className="group inline-flex gap-2 text-paper hover:text-hazard">
                <span className="text-hazard">0{i + 1}</span>
                <span className="border-b border-transparent group-hover:border-hazard">{l.label}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <Link
        href={user ? "/app" : "/auth"}
        className="btn !py-2.5 !px-4 !text-[12px]"
      >
        {user ? "Open workspace" : "Live workspace"}
      </Link>
    </header>
  );
}
