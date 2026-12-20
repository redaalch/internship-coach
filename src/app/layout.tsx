import type { Metadata } from "next";
import Workspace from "../components/workspace";
import type { ReactNode } from "react";
import "@fontsource-variable/inter";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Internship Coach", template: "%s | Internship Coach" },
  description: "Review an internship posting and check whether its dates and requirements fit your plans.",
  referrer: "no-referrer",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      {/* Browser extensions can add body attributes before React hydrates. */}
      <body suppressHydrationWarning>
        <a className="skip-link" href="#main">Skip to content</a>
        <Workspace>{children}</Workspace>
      </body>
    </html>
  );
}
