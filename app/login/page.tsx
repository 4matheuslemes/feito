import { Suspense } from "react";
import { FeitoMark } from "@/components/feito-mark";
import { LoginForm } from "@/components/login-form";

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh w-full flex-col items-center justify-center bg-surface px-4 py-12 text-on-surface">
      <div className="w-full max-w-[360px]">
        <header className="mb-8 flex flex-col items-center text-center">
          <div className="mb-6 flex size-[72px] items-center justify-center rounded-xl bg-primary text-on-primary">
            <FeitoMark size={36} />
          </div>
          <h1 className="type-headline-small text-on-surface">
            Entrar no Feito
          </h1>
          <p className="type-body-medium mt-2 text-on-surface-variant">
            Enviamos um link para o seu e-mail.
          </p>
        </header>

        <Suspense fallback={null}>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
