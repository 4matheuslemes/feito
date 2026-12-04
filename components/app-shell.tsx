"use client";

import { Suspense } from "react";
import { usePathname } from "next/navigation";

function AppShellFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isFinanceiro =
    pathname === "/financeiro" || pathname.startsWith("/financeiro/");

  return (
    <div
      className={`mx-auto flex min-h-dvh w-full flex-col bg-surface text-on-surface ${
        isFinanceiro
          ? "max-w-[600px] md:max-w-4xl lg:max-w-6xl"
          : "max-w-[600px]"
      }`}
    >
      {children}
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex min-h-dvh w-full max-w-[600px] flex-col bg-surface text-on-surface">
          {children}
        </div>
      }
    >
      <AppShellFrame>{children}</AppShellFrame>
    </Suspense>
  );
}
