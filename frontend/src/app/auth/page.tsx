"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Wordmark from "@/components/Wordmark";
import { getSession, signIn, signUp } from "@/lib/session";

type Mode = "signin" | "signup";

function AuthForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [mode, setMode] = useState<Mode>(params.get("mode") === "signup" ? "signup" : "signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Already signed in: go straight to the workspace
  useEffect(() => {
    if (getSession()) router.replace("/app");
  }, [router]);

  const switchMode = (m: Mode) => {
    setMode(m);
    setError("");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (mode === "signup" && !name.trim()) return setError("Enter your name.");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter a valid email address.");
    if (mode === "signup" && password.length < 8) return setError("Use at least 8 characters for the password.");
    if (!password) return setError("Enter your password.");

    setBusy(true);
    const result = mode === "signup" ? await signUp(name, email, password) : await signIn(email, password);
    if (result.ok) {
      router.push("/app");
    } else {
      setError(result.error);
      setBusy(false);
    }
  };

  const isSignup = mode === "signup";

  return (
    <div className="grid min-h-[100svh] md:grid-cols-[1.1fr_1fr]">
      {/* Brand panel */}
      <aside className="relative hidden overflow-hidden border-r border-line md:flex md:flex-col md:justify-between md:p-10">
        <div className="tape absolute inset-x-0 top-[38%] h-40 opacity-95" aria-hidden="true" />
        <span className="cross left-[16%] top-[16%]" aria-hidden="true" />
        <span className="cross right-[18%] bottom-[22%]" aria-hidden="true" />
        <div className="relative z-10">
          <Wordmark size="text-2xl" />
        </div>
        <div className="relative z-10 bg-ink p-6">
          <p className="display text-[clamp(1.4rem,2.4vw,2.2rem)]">The agent runs your code before you do</p>
          <p className="mt-4 max-w-[40ch] text-dim">
            Sign in to describe a task, watch it run in a sandbox, and keep the fixed result.
          </p>
        </div>
      </aside>

      {/* Form panel */}
      <main className="flex flex-col justify-center px-5 py-10 md:px-14">
        <div className="mb-10 md:hidden">
          <Wordmark size="text-xl" />
        </div>

        <div className="mx-auto w-full max-w-[420px]">
          <div role="tablist" aria-label="Account" className="mb-8 grid grid-cols-2 border border-line">
            {(["signin", "signup"] as Mode[]).map((m) => (
              <button
                key={m}
                role="tab"
                type="button"
                aria-selected={mode === m}
                onClick={() => switchMode(m)}
                className={`px-4 py-3 text-[12px] font-bold uppercase tracking-[0.14em] transition-colors ${
                  mode === m ? "bg-hazard text-ink" : "text-dim hover:text-paper"
                }`}
              >
                {m === "signin" ? "Sign in" : "Create account"}
              </button>
            ))}
          </div>

          <h1 className="display text-[clamp(1.4rem,3vw,2rem)]">
            {isSignup ? "Create your account" : "Welcome back"}
          </h1>
          <p className="mt-3 text-dim">
            {isSignup ? "It takes a name, an email and a password." : "Sign in to open your workspace."}
          </p>

          <form onSubmit={submit} noValidate className="mt-8 flex flex-col gap-5">
            {isSignup && (
              <div>
                <label htmlFor="name" className="mb-2 block text-[12px] font-bold">
                  Name
                </label>
                <input
                  id="name"
                  className="field"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
            )}

            <div>
              <label htmlFor="email" className="mb-2 block text-[12px] font-bold">
                Email
              </label>
              <input
                id="email"
                type="email"
                className="field"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div>
              <label htmlFor="password" className="mb-2 block text-[12px] font-bold">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPw ? "text" : "password"}
                  className="field pr-20"
                  autoComplete={isSignup ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-describedby={isSignup ? "pw-hint" : undefined}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-pressed={showPw}
                  className="absolute right-0 top-0 h-full px-4 text-[12px] font-bold text-dim hover:text-hazard"
                >
                  {showPw ? "Hide" : "Show"}
                </button>
              </div>
              {isSignup && (
                <p id="pw-hint" className="mt-2 text-[12px] text-dim">
                  At least 8 characters.
                </p>
              )}
            </div>

            <p role="alert" aria-live="assertive" className={`min-h-5 text-[13px] text-alert ${error ? "" : "sr-only"}`}>
              {error}
            </p>

            <button type="submit" className="btn w-full" disabled={busy}>
              {busy ? "Working..." : isSignup ? "Create account" : "Sign in"}
            </button>
          </form>

          <p className="mt-8 text-[12px] leading-6 text-dim">
            Accounts are stored in this browser for now, so they won&apos;t follow you to another device.
          </p>
          <p className="mt-3 text-[12px] leading-6 text-dim">
            The live workspace runs code on a server, so it is invite-only. After you sign in your browser will ask
            for an access password.{" "}
            <Link href="/demo" className="text-hazard underline underline-offset-4">
              No password? Watch the recorded demo.
            </Link>
          </p>
          <p className="mt-4 text-[13px]">
            <Link href="/" className="text-dim underline underline-offset-4 hover:text-hazard">
              Back to the home page
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={null}>
      <AuthForm />
    </Suspense>
  );
}
