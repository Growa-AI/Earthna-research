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
          height: 64,
          display: "flex",
          alignItems: "center",
          gap: 18,
          padding: "0 20px",
          background: "#fff",
          borderBottom: "1px solid var(--border)",
          position: "sticky",
          top: 0,
          zIndex: 40,
        }}
      >
        <Link href="/cityview" style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Logo />
          <div>
            <div style={{ fontWeight: 800, letterSpacing: 1.4, color: "#216341" }}>GROWA</div>
            <div style={{ fontSize: 11, color: "var(--muted)" }}>CityView · Earthna</div>
          </div>
        </Link>
        <nav style={{ display: "flex", gap: 4, marginLeft: 18, flexWrap: "wrap" }}>
          {NAV.map((item) => {
            const active = pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                style={{
                  padding: "8px 11px",
                  borderRadius: 8,
                  fontSize: 13,
                  fontWeight: 650,
                  background: active ? "#edf4ee" : "transparent",
                  color: active ? "#216341" : "var(--muted)",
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
          <span style={{ fontSize: 12, color: "var(--muted)" }}>{email}</span>
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              style={{
                border: "1px solid var(--border)",
                background: "#fff",
                borderRadius: 8,
                padding: "7px 10px",
                fontWeight: 650,
                cursor: "pointer",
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
