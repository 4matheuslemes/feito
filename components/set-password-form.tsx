"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  M3Spinner,
  VisibilityIcon,
  VisibilityOffIcon,
} from "@/components/icons";
import { TextField } from "@/components/text-field";
import { useToast } from "@/components/toast";
import { createClient } from "@/lib/supabase/client";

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

