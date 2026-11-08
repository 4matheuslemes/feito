import { AppHeader } from "@/components/app-header";
import { FloatingNav } from "@/components/floating-nav";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[600px] flex-col bg-surface text-on-surface">
      <AppHeader />
      <main className="flex-1 px-4 pt-2 pb-[calc(104px+env(safe-area-inset-bottom))]">
        {children}
      </main>
      <FloatingNav />
    </div>
  );
}
