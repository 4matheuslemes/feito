"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type State = "idle" | "sending" | "sent" | "error";

export function LoginForm() {
  const params = useSearchParams();
  const linkFailed = params.get("erro") === "link";
  const [email, setEmail] = useState("");
  const [state, setState] = useState<State>("idle");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (state === "sending") return;
    setState("sending");
    const { error } = await createClient().auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setState(error ? "error" : "sent");
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor="email" className="mb-2 block text-sm text-muted">
          E-mail
        </label>
        <input
          id="email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="min-h-12 w-full rounded-sq border border-line bg-surface px-3 text-base text-fg"
        />
      </div>
      <button
        type="submit"
        disabled={state === "sending" || email.trim() === ""}
        className="min-h-12 w-full rounded-sq bg-accent px-4 text-base font-semibold text-bg disabled:opacity-50"
      >
        {state === "sending" ? "Enviando…" : "Enviar link"}
      </button>

      {state === "sent" && (
        <p role="status" className="rounded-sq border border-accent bg-surface p-3 text-sm">
          Link enviado. Abra o e-mail e toque no link para entrar.
        </p>
      )}
      {state === "error" && (
        <p role="alert" className="rounded-sq border border-danger bg-surface p-3 text-sm">
          Não foi possível enviar o link. Verifique o e-mail e tente novamente.
        </p>
      )}
      {linkFailed && state === "idle" && (
        <p role="alert" className="rounded-sq border border-danger bg-surface p-3 text-sm">
          O link é inválido ou expirou. Envie um novo link.
        </p>
      )}
    </form>
  );
}

