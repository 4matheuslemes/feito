"use client";

import { LogOut, Moon, Sun } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { createClient } from "@/lib/supabase/client";

const iconButton =
  "flex size-11 items-center justify-center rounded-full text-muted transition-colors hover:text-fg active:bg-subtle disabled:opacity-50";

export function AppHeader() {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const [leaving, setLeaving] = useState(false);

  async function signOut() {
    setLeaving(true);
    await createClient().auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-bg/80 px-4 backdrop-blur-xl">
      <span className="text-[15px] font-semibold tracking-tight">Checklist</span>
      <div className="-mr-2 flex items-center">
        <button
          type="button"
          aria-label="Alternar tema claro e escuro"
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
          className={iconButton}
        >
          <Sun className="hidden size-5 dark:block" aria-hidden="true" />
          <Moon className="size-5 dark:hidden" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Sair"
          onClick={signOut}
          disabled={leaving}
          className={iconButton}
        >
          <LogOut className="size-5" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
