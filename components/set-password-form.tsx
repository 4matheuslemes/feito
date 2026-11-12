"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { TextField } from "@/components/text-field";
import { useToast } from "@/components/toast";
import { createClient } from "@/lib/supabase/client";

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

function isSessionExpiredError(error: { message?: string; status?: number; code?: string }): boolean {
  const msg = error.message ?? "";
  return (
    error.status === 401 ||
    error.status === 403 ||
    /session|auth_session_missing|not authenticated|jwt|reauthentication/i.test(msg) ||
    error.code === "session_expired"
  );
}

export function SetPasswordForm() {
  const router = useRouter();
  const { toast, showToast } = useToast();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const redirectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimer.current) clearTimeout(redirectTimer.current);
    };
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving || saved) return;

    setPasswordError(null);
    setConfirmError(null);
    setSubmitError(null);

    if (password.length < 10) {
      setPasswordError("A senha precisa ter pelo menos 10 caracteres.");
      return;
    }

    if (password !== confirmPassword) {
      setConfirmError("As senhas não são iguais.");
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password });

      if (error) {
        setSubmitError(
          isSessionExpiredError(error)
            ? "Sua sessão expirou. Entre com o link por e-mail e tente de novo."
            : "Não foi possível salvar a senha. Tente de novo.",
        );
        setSaving(false);
        return;
      }

      setPassword("");
      setConfirmPassword("");
      setShowPassword(false);
      setShowConfirm(false);
      setSaving(false);
      setSaved(true);
      showToast("Senha salva.");

      redirectTimer.current = setTimeout(() => {
        router.push("/");
        router.refresh();
      }, 1000);
    } catch {
      setSubmitError("Não foi possível salvar a senha. Tente de novo.");
      setSaving(false);
    }
  }

  const busy = saving || saved;

  return (
    <div className="space-y-4">
      <header className="px-1 pt-1">
        <h1 className="type-headline-medium text-on-surface">Definir senha</h1>
        <p className="mt-1 type-body-medium text-on-surface-variant">
          Use uma senha com pelo menos 10 caracteres.
        </p>
      </header>

      <section className="rounded-lg bg-surface-container-low p-4 text-on-surface">
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="relative">
            <TextField
              id="new-password"
              type={showPassword ? "text" : "password"}
              label="Nova senha"
              required
              autoComplete="new-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (passwordError) setPasswordError(null);
              }}
              error={passwordError ?? undefined}
              disabled={busy}
              className="[&_input]:pr-12"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              disabled={busy}
              aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
              aria-pressed={showPassword}
              className="state-layer absolute top-2 right-1 flex size-12 items-center justify-center rounded-full text-on-surface-variant disabled:pointer-events-none disabled:opacity-38"
            >
              {showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
            </button>
          </div>

          <div className="relative">
            <TextField
              id="confirm-password"
              type={showConfirm ? "text" : "password"}
              label="Confirmar senha"
              required
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (confirmError) setConfirmError(null);
              }}
              error={confirmError ?? undefined}
              disabled={busy}
              className="[&_input]:pr-12"
            />
            <button
              type="button"
              onClick={() => setShowConfirm((prev) => !prev)}
              disabled={busy}
              aria-label={showConfirm ? "Ocultar senha" : "Mostrar senha"}
              aria-pressed={showConfirm}
              className="state-layer absolute top-2 right-1 flex size-12 items-center justify-center rounded-full text-on-surface-variant disabled:pointer-events-none disabled:opacity-38"
            >
              {showConfirm ? <VisibilityOffIcon /> : <VisibilityIcon />}
            </button>
          </div>

          {submitError && (
            <div
              role="alert"
              className="type-body-medium flex min-h-12 items-center rounded-xs bg-error-container px-4 py-3 text-on-error-container"
            >
              <p>{submitError}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="state-layer flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 type-label-large text-on-primary disabled:opacity-38"
          >
            {saving ? (
              <>
                <M3Spinner />
                <span>Salvando…</span>
              </>
            ) : (
              "Salvar senha"
            )}
          </button>
        </form>
      </section>

      {toast}
    </div>
  );
}

