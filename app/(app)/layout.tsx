import { AppHeader } from "@/components/app-header";
import { BottomNav } from "@/components/bottom-nav";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col">
      <AppHeader />
      <main className="flex-1 px-4 pb-32 pt-4">{children}</main>
      <BottomNav />
    </div>
  );
}
