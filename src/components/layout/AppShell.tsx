"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/brand/Logo";
import { Badge } from "@/components/ui/Badge";
import type { EarthnaAccess } from "@/lib/earthna/types";

const NAV = [
  { href: "/cityview", label: "CityView" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/inventory", label: "Inventory" },
  { href: "/data", label: "Data" },
  { href: "/reports", label: "Reports" },
  { href: "/admin", label: "Admin" },
  { href: "/settings", label: "Settings" },
];

export function AppShell({
  children,
  email,
  access,
  demo,
}: {
  children: React.ReactNode;
  email: string | null;
  access: EarthnaAccess;
  demo: boolean;
  pathname?: string;
}) {
  const pathname = usePathname();

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <header
        style={{
          height: "var(--top-bar-height)",
          display: "flex",
          alignItems: "center",
          gap: 20,
          padding: "0 var(--main-pad)",
          background: "var(--growa-white)",
          borderBottom: "1px solid var(--border-subtle)",
          position: "sticky",
          top: 0,
          zIndex: 40,
        }}
      >
        <Link
          href="/cityview"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            color: "var(--growa-ink)",
            flexShrink: 0,
          }}
        >
          <Logo style={{ height: 22, width: "auto" }} />
          <span
            className="growa-eyebrow"
            style={{ color: "var(--text-secondary)", whiteSpace: "nowrap" }}
          >
            CityView · Earthna
          </span>
        </Link>
        <nav style={{ display: "flex", gap: 2, marginLeft: 8, flexWrap: "wrap" }}>
          {NAV.map((item) => {
            const active = pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                style={{
                  padding: "8px 12px",
                  borderRadius: "var(--radius-pill)",
                  fontSize: 13,
                  fontWeight: "var(--fw-medium)" as unknown as number,
                  background: active ? "var(--growa-cream)" : "transparent",
                  color: active ? "var(--growa-ink)" : "var(--text-secondary)",
                  transition: "background-color var(--dur-fast) var(--ease-brand)",
                }}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 10 }}>
          {demo && <Badge tone="warn">DEMO MODE</Badge>}
          {access.role && <Badge tone="info">{access.role.replace("cityview_", "")}</Badge>}
          <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>{email}</span>
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="g-btn g-btn--ghost"
              style={{
                height: 36,
                padding: "0 14px",
                fontSize: 13,
                background: "transparent",
                color: "var(--growa-ink)",
                border: "1px solid var(--border-default)",
                borderRadius: 999,
                cursor: "pointer",
                fontWeight: 500,
              }}
            >
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main style={{ flex: 1 }}>{children}</main>
    </div>
  );
}
