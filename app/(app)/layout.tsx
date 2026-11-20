import { AppBadge } from "@/components/app-badge";
import { AppHeader } from "@/components/app-header";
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
        <div className="mx-auto flex min-h-dvh w-full max-w-[600px] flex-col bg-surface text-on-surface">
          <AppHeader />
          <main className="flex-1 px-4 pt-2 pb-[calc(120px+env(safe-area-inset-bottom))]">
            {children}
          </main>
          <FloatingNav />
        </div>
        <CorrectPaidHost />
      </TasksProvider>
    </PrivacyProvider>
  );
}
