import { Suspense } from "react";
import { LoginForm } from "@/components/login-form";

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col justify-center px-4">
      <h1 className="mb-1 text-2xl font-semibold">Checklist</h1>
      <p className="mb-6 text-sm text-muted">
        Informe seu e-mail para receber um link de acesso.
      </p>
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </main>
  );
}

