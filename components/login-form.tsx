"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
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

  const hasValue = email.length > 0;
  const isDisabled = state === "sending" || email.trim() === "";

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="relative">
        <input
          id="email"
          type="email"
          required
          autoComplete="email"
          placeholder="voce@exemplo.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className={`peer type-body-large h-14 w-full rounded-xs border border-outline bg-transparent px-4 text-on-surface focus:border-2 focus:border-primary focus:px-[15px] focus:outline-none ${
            hasValue
              ? "placeholder:text-on-surface-variant/60"
              : "placeholder:text-transparent focus:placeholder:text-on-surface-variant/60"
          }`}
        />
        <label
          htmlFor="email"
          className={`pointer-events-none absolute bg-surface px-1 transition-all duration-150 ${
            hasValue
              ? "type-body-small -top-2 left-3 text-on-surface-variant peer-focus:text-primary"
              : "type-body-large top-4 left-3 text-on-surface-variant peer-focus:-top-2 peer-focus:text-[12px] peer-focus:leading-4 peer-focus:tracking-[0.4px] peer-focus:text-primary"
          }`}
        >
          E-mail
        </label>
      </div>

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
