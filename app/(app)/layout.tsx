import { AppBadge } from "@/components/app-badge";
import { AppHeader } from "@/components/app-header";
import { AppShell } from "@/components/app-shell";
import { CorrectPaidHost } from "@/components/correct-paid-host";
import { FloatingNav } from "@/components/floating-nav";
import { PrivacyProvider } from "@/components/privacy-provider";
import { ServiceWorkerRegistrar } from "@/components/push-settings";
import { TasksProvider } from "@/components/tasks-provider";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <PrivacyProvider>
      <TasksProvider>
        <ServiceWorkerRegistrar />
        <AppBadge />
        <AppShell>
          <AppHeader />
          <main className="flex-1 px-4 pt-2 pb-[calc(120px+env(safe-area-inset-bottom))]">
            {children}
          </main>
          <FloatingNav />
        </AppShell>
        <CorrectPaidHost />
      </TasksProvider>
    </PrivacyProvider>
  );
}
