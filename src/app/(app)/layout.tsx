import { AppShell } from "@/components/layout/AppShell";
import { AuthGate, ForbiddenGate } from "@/components/layout/Gate";
import { getEarthnaAccess } from "@/lib/auth/access";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getEarthnaAccess();

  if (!ctx.userId && !ctx.demo) {
    return <AuthGate />;
  }

  if (!ctx.access.can_read) {
    return (
      <ForbiddenGate
        detail={
          ctx.access.is_member
            ? "Your Earthna access window is inactive. Contact a CityView admin."
            : "This account is signed in but is not a member of the Earthna organization on growagov."
        }
      />
    );
  }

  return (
    <AppShell email={ctx.email} access={ctx.access} demo={ctx.demo} pathname="">
      {children}
    </AppShell>
  );
}
