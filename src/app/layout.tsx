import "./globals.css";
import Link from "next/link";
import ClockBar from "@/components/ClockBar";

export const metadata = {
  title: "Alcovia · Onboarding Engine",
  description:
    "Zero-touch student onboarding & engagement engine — from payment to actively using the app, with no manual chasing.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <Link href="/" className="logo">
            <span className="logo-mark" aria-hidden="true">A</span>
            <span>
              Alcovia
              <small>Onboarding Engine</small>
            </span>
          </Link>
          <nav>
            <Link href="/admin">Pipeline</Link>
            <Link href="/admin/outbox">Outbox</Link>
            <Link href="/admin/config">Config</Link>
            <Link href="/admin/questions">Question tree</Link>
          </nav>
          <div className="spacer" />
          <ClockBar />
        </header>
        <main>{children}</main>
        <footer className="footer">
          Alcovia onboarding engine · Channels and payments are mocked for the
          demo — every message that would have been sent is in the outbox.
        </footer>
      </body>
    </html>
  );
}
