"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Lock } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { isStaffRole, loginIdToEmail } from "@/lib/auth-ids";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, Spinner } from "@/components/admin/common";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    params.get("error") === "not_staff" ? "This account does not have admin access." : null,
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!loginId.trim() || !password) {
      setError("Enter your Login ID and password.");
      return;
    }
    setBusy(true);
    const db = supabaseBrowser();
    const { data, error: authError } = await db.auth.signInWithPassword({
      email: loginIdToEmail(loginId, "admin"),
      password,
    });
    if (authError || !data.user) {
      setBusy(false);
      setError("Wrong Login ID or password.");
      return;
    }
    const { data: profile } = await db.from("profiles").select("role, is_blocked").eq("id", data.user.id).single();
    if (!profile || profile.is_blocked || !isStaffRole(profile.role)) {
      await db.auth.signOut();
      setBusy(false);
      setError("This account does not have admin access.");
      return;
    }
    const next = params.get("next");
    router.replace(next && next.startsWith("/admin") ? next : "/admin");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Login ID" htmlFor="login-id">
        <Input
          id="login-id"
          inputMode="numeric"
          autoComplete="username"
          autoFocus
          value={loginId}
          onChange={(e) => setLoginId(e.target.value)}
          className="h-10"
        />
      </Field>
      <Field label="Password" htmlFor="password">
        <div className="relative">
          <Input
            id="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-10 pr-10"
          />
          <button
            type="button"
            className="absolute top-1/2 right-2 -translate-y-1/2 p-1 text-muted-foreground"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? "Hide password" : "Show password"}
          >
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </Field>
      {error ? <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p> : null}
      <Button type="submit" className="h-10 w-full" disabled={busy}>
        {busy ? <Spinner /> : <Lock />} Log in
      </Button>
    </form>
  );
}

export default function AdminLoginPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-gradient-to-br from-brand-soft via-background to-background p-4">
      <div className="w-full max-w-sm rounded-2xl border bg-card p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="Marawadekar Mall" className="mb-3 size-16 rounded-2xl shadow-sm" />
          <h1 className="text-lg font-semibold">Marawadekar Mall Admin</h1>
          <p className="text-sm text-muted-foreground">Log in to manage your store</p>
          <span className="mt-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-amber-800 uppercase">
            Demo mode
          </span>
        </div>
        <Suspense fallback={<div className="h-56" />}>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
