"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  M3Spinner,
  VisibilityIcon,
  VisibilityOffIcon,
} from "@/components/icons";
import { MailIcon, TextField } from "@/components/text-field";
import { createClient } from "@/lib/supabase/client";

type AuthMode = "password" | "link";
type LinkState = "idle" | "loading" | "sent" | "error";

function mapPasswordError(error: { message?: string; status?: number; code?: string }): string {
  const msg = error.message ?? "";
  if (error.status === 429 || /rate limit|too many requests|over_request_rate_limit/i.test(msg)) {
    return "Muitas tentativas. Aguarde um pouco e tente de novo.";
  }
  if (
    error.code === "invalid_credentials" ||
    /invalid login credentials|invalid credentials/i.test(msg)
  ) {
    return "E-mail ou senha incorretos.";
  }
  return "Não foi possível entrar agora. Tente de novo.";
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const linkFailed = params.get("erro") === "link";

  const [mode, setMode] = useState<AuthMode>(linkFailed ? "link" : "password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [linkState, setLinkState] = useState<LinkState>("idle");

  function switchMode(nextMode: AuthMode) {
    setPassword("");
    setShowPassword(false);
    setPasswordError(null);
    setLinkState("idle");
    setSubmitting(false);
    setMode(nextMode);
  }

  async function onPasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password || submitting) return;

    setSubmitting(true);
    setPasswordError(null);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        setPasswordError(mapPasswordError(error));
        setSubmitting(false);
        return;
      }

      setPassword("");
      setShowPassword(false);
      router.refresh();
      router.push("/");
    } catch {
      setPasswordError("Não foi possível entrar agora. Tente de novo.");
      setSubmitting(false);
    }
  }

  async function onLinkSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || linkState === "loading") return;

    setLinkState("loading");
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      setLinkState(error ? "error" : "sent");
    } catch {
      setLinkState("error");
    }
  }

  if (mode === "link") {
    const busy = linkState === "loading";
    return (
      <form onSubmit={onLinkSubmit} className="space-y-4">
        <TextField
          id="email"
          type="email"
          label="E-mail"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={busy}
          containerClass="bg-surface"
          leadingIcon={<MailIcon />}
        />

        <button
          type="submit"
          disabled={busy}
          className="state-layer flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 type-label-large text-on-primary disabled:opacity-38"
        >
          {busy ? (
            <>
              <M3Spinner />
              <span>Enviando link…</span>
            </>
          ) : (
            "Enviar link"
          )}
        </button>

        {linkState === "sent" && (
          <div
            role="status"
            className="type-body-medium flex min-h-12 items-center rounded-xs bg-primary-container px-4 py-3 text-on-primary-container"
          >
            <p>Link enviado. Abra o e-mail e toque no link para entrar.</p>
          </div>
        )}

        {linkState === "error" && (
          <div
            role="alert"
            className="type-body-medium flex min-h-12 items-center rounded-xs bg-error-container px-4 py-3 text-on-error-container"
          >
            <p>Não foi possível enviar o link. Verifique o e-mail e tente novamente.</p>
          </div>
        )}

        {linkFailed && linkState === "idle" && (
          <div
            role="alert"
            className="type-body-medium flex min-h-12 items-center rounded-xs bg-error-container px-4 py-3 text-on-error-container"
          >
            <p>O link é inválido ou expirou. Envie um novo link.</p>
          </div>
        )}

        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={() => switchMode("password")}
            disabled={busy}
            className="state-layer inline-flex h-10 items-center justify-center rounded-full px-4 type-label-large text-primary disabled:opacity-38"
          >
            Voltar para senha
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={onPasswordSubmit} className="space-y-4">
      <TextField
        id="email"
        type="email"
        label="E-mail"
        required
        autoComplete="username"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        disabled={submitting}
        containerClass="bg-surface"
        leadingIcon={<MailIcon />}
      />

      <div className="relative">
        <TextField
          id="password"
          type={showPassword ? "text" : "password"}
          label="Senha"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={submitting}
          containerClass="bg-surface"
          className="[&_input]:pr-12"
        />
        <button
          type="button"
          onClick={() => setShowPassword((prev) => !prev)}
          disabled={submitting}
          aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
          aria-pressed={showPassword}
          className="state-layer absolute top-2 right-1 flex size-12 items-center justify-center rounded-full text-on-surface-variant disabled:pointer-events-none disabled:opacity-38"
        >
          {showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
        </button>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="state-layer flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 type-label-large text-on-primary disabled:opacity-38"
      >
        {submitting ? (
          <>
            <M3Spinner />
            <span>Entrando…</span>
          </>
        ) : (
          "Entrar"
        )}
      </button>

      {passwordError && (
        <div
          role="alert"
          className="type-body-medium flex min-h-12 items-center rounded-xs bg-error-container px-4 py-3 text-on-error-container"
        >
          <p>{passwordError}</p>
        </div>
      )}

      <div className="flex justify-center pt-1">
        <button
          type="button"
          onClick={() => switchMode("link")}
          disabled={submitting}
          className="state-layer inline-flex h-10 items-center justify-center rounded-full px-4 type-label-large text-primary disabled:opacity-38"
        >
          Entrar com link por e-mail
        </button>
      </div>
    </form>
  );
}
