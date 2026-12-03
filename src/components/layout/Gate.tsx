import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export function AuthGate({ next }: { next?: string }) {
  return (
    <div style={{ maxWidth: 480, margin: "80px auto", padding: 20 }}>
      <Card title="Sign in required">
        <p style={{ marginTop: 0, color: "var(--text-secondary)" }}>
          CityView is an invite-only Earthna workspace on Growa Gov authentication.
        </p>
        <Button href={`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`}>
          Continue to login
        </Button>
      </Card>
    </div>
  );
}

export function ForbiddenGate({
  title = "Access restricted",
  detail,
}: {
  title?: string;
  detail: string;
}) {
  return (
    <div style={{ maxWidth: 560, margin: "64px auto", padding: 20 }}>
      <Card title={title}>
        <p style={{ marginTop: 0, color: "var(--text-secondary)" }}>{detail}</p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Button href="/login" variant="secondary">
            Switch account
          </Button>
          <Link
            href="/"
            style={{
              alignSelf: "center",
              color: "var(--link)",
              fontWeight: "var(--fw-medium)" as unknown as number,
            }}
          >
            Back home
          </Link>
        </div>
      </Card>
    </div>
  );
}
