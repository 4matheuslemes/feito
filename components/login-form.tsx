"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { MailIcon, TextField } from "@/components/text-field";
import { createClient } from "@/lib/supabase/client";

type State = "idle" | "sending" | "sent" | "error";

function M3Spinner() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-6 animate-spin text-primary"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray="42 18"
      />
    </svg>
  );
}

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

  const isDisabled = state === "sending" || email.trim() === "";

  return (
    <form onSubmit={submit} className="space-y-4">
      <TextField
        id="email"
        type="email"
        label="E-mail"
        placeholder="voce@exemplo.com"
        required
        autoComplete="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        leadingIcon={<MailIcon size={24} />}
        error={state === "error"}
        disabled={state === "sending"}
        containerClass="bg-surface"
      />

      <button
        type="submit"
        disabled={isDisabled}
        className="flex min-h-12 w-full items-center justify-center py-1 disabled:pointer-events-none"
      >
        <span
          className={`state-layer type-label-large flex h-10 w-full items-center justify-center gap-2 rounded-full px-6 ${
            isDisabled
              ? "bg-on-surface/12 text-on-surface/38"
              : "bg-primary text-on-primary"
          }`}
        >
          {state === "sending" ? (
            <>
              <M3Spinner />
              <span>Enviando link…</span>
            </>
          ) : (
            <span>Enviar link</span>
          )}
        </span>
      </button>

      {state === "sent" && (
        <div
          role="status"
          className="type-body-medium flex min-h-12 items-center rounded-xs bg-primary-container px-4 py-3 text-on-primary-container"
        >
          <p>Link enviado. Abra o e-mail e toque no link para entrar.</p>
        </div>
      )}

      {state === "error" && (
        <div
          role="alert"
          className="type-body-medium flex min-h-12 items-center rounded-xs bg-error-container px-4 py-3 text-on-error-container"
        >
          <p>
            Não foi possível enviar o link. Verifique o e-mail e tente novamente.
          </p>
        </div>
      )}

      {linkFailed && state === "idle" && (
        <div
          role="alert"
          className="type-body-medium flex min-h-12 items-center rounded-xs bg-error-container px-4 py-3 text-on-error-container"
        >
          <p>O link é inválido ou expirou. Envie um novo link.</p>
        </div>
      )}
    </form>
  );
}
