"use client";

import { useId, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { MailIcon, TextField } from "@/components/text-field";
import { createClient } from "@/lib/supabase/client";

type AuthMode = "password" | "link";
type LinkState = "idle" | "loading" | "sent" | "error";

function M3Spinner() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="animate-spin"
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="3"
      />
      <path
        d="M12 3a9 9 0 0 1 9 9"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

function VisibilityIcon() {
  return (
    <svg width="24" height="24" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">
      <path d="M480-320q75 0 127.5-52.5T660-500q0-75-52.5-127.5T480-680q-75 0-127.5 52.5T300-500q0 75 52.5 127.5T480-320Zm0-72q-45 0-76.5-31.5T372-500q0-45 31.5-76.5T480-608q45 0 76.5 31.5T588-500q0 45-31.5 76.5T480-392Zm0 192q-146 0-266-81.5T40-500q54-137 174-218.5T480-800q146 0 266 81.5T920-500q-54 137-174 218.5T480-200Zm0-80q113 0 207.5-59.5T832-500q-50-101-144.5-160.5T480-720q-113 0-207.5 59.5T128-500q50 101 144.5 160.5T480-280Z" />
    </svg>
  );
}

function VisibilityOffIcon() {
  const maskId = useId();
  return (
    <svg width="24" height="24" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">
      <defs>
        <mask id={maskId}>
          <rect x="0" y="-960" width="960" height="960" fill="white" />
          <line
            x1="150"
            y1="-810"
            x2="810"
            y2="-150"
            stroke="black"
            strokeWidth="120"
            strokeLinecap="round"
          />
        </mask>
      </defs>
      <g mask={`url(#${maskId})`}>
        <path d="M480-320q75 0 127.5-52.5T660-500q0-75-52.5-127.5T480-680q-75 0-127.5 52.5T300-500q0 75 52.5 127.5T480-320Zm0-72q-45 0-76.5-31.5T372-500q0-45 31.5-76.5T480-608q45 0 76.5 31.5T588-500q0 45-31.5 76.5T480-392Zm0 192q-146 0-266-81.5T40-500q54-137 174-218.5T480-800q146 0 266 81.5T920-500q-54 137-174 218.5T480-200Zm0-80q113 0 207.5-59.5T832-500q-50-101-144.5-160.5T480-720q-113 0-207.5 59.5T128-500q50 101 144.5 160.5T480-280Z" />
      </g>
      <line
        x1="160"
        y1="-800"
        x2="800"
        y2="-160"
        stroke="currentColor"
        strokeWidth="60"
        strokeLinecap="round"
      />
    </svg>
  );
}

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
