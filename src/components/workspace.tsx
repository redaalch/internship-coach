"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Icon } from "./icon";

export default function Workspace({ children }: { children: ReactNode }) {
  const path = usePathname();
  if (path === "/demo") return children;
  return <>
    <header className="masthead" data-home={path === "/"}>
      <div className="container masthead-content">
        <Link className="brand" href="/">
          <span className="brand-mark" aria-hidden="true" />
          Internship Coach
        </Link>
        <nav aria-label="Workspace">
          <Link href="/saved-internships" aria-current={path === "/saved-internships" ? "page" : undefined}>
            <Icon name="bookmark" />Saved internships
          </Link>
        </nav>
      </div>
    </header>
    <main id="main" className="container" tabIndex={-1}>{children}</main>
  </>;
}
