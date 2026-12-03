"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";

import useAuth from "@/hooks/useAuth";
import AuthLayout, { GOOGLE_NEXT_KEY, GoogleButton, safeNext } from "@/components/auth/AuthLayout";
import styles from "@/components/auth/auth.module.css";
import Button from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import Spinner from "@/components/ui/Spinner";

const GOOGLE_ERRORS = {
  access_denied: "Google sign-in was cancelled.",
  oauth_failed: "Google sign-in failed. Please try again.",
};

function LoginContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { login, exchangeGoogleCode, isLoading, isAuthenticated, isReady } = useAuth();
  const next = safeNext(params.get("next"));
  const code = params.get("code");
  const oauthError = params.get("error");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState(oauthError ? GOOGLE_ERRORS[oauthError] || oauthError : "");
  const exchangedRef = useRef(false);

  // Google redirects back with a one-time ?code= that is swapped for a session.
  useEffect(() => {
    if (!code || exchangedRef.current) return;
    exchangedRef.current = true;
    let target = "/";
    try {
      target = safeNext(sessionStorage.getItem(GOOGLE_NEXT_KEY));
      sessionStorage.removeItem(GOOGLE_NEXT_KEY);
    } catch {
      /* storage unavailable */
    }
    exchangeGoogleCode(code)
      .then(() => router.replace(target))
      .catch((err) => {
        setError(err?.message || "Google sign-in failed. Please try again.");
        router.replace("/auth/login");
      });
  }, [code, exchangeGoogleCode, router]);

  // Already signed in (e.g. opened /auth/login in a new tab).
  useEffect(() => {
    if (isReady && isAuthenticated && !code) router.replace(next);
  }, [isReady, isAuthenticated, code, next, router]);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    try {
      await login({ email: email.trim(), password });
      router.replace(next);
    } catch (err) {
      setError(err.message || "Unable to log in");
    }
  };

  if (code && !error) return <Spinner center />;

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Log in to like, comment and follow creators."
      footer={
        <>
          Don&apos;t have an account?{" "}
          <Link href={next === "/" ? "/auth/signup" : `/auth/signup?next=${encodeURIComponent(next)}`}>Sign up</Link>
        </>
      }
    >
      <div data-reveal>
        <GoogleButton next={next} disabled={isLoading} />
      </div>
      <div className={styles.divider} data-reveal>
        or
      </div>
      <form className={styles.form} onSubmit={submit} data-reveal>
        <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" aria-label="Email" required />
        <div className={styles.passwordWrap}>
          <Input
            type={showPw ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            aria-label="Password"
            required
          />
          {password ? (
            <button type="button" className={styles.showBtn} onClick={() => setShowPw((v) => !v)}>
              {showPw ? "Hide" : "Show"}
            </button>
          ) : null}
        </div>
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        <Button type="submit" variant="primary" size="lg" block pill loading={isLoading}>
          Log in
        </Button>
      </form>
    </AuthLayout>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<Spinner center />}>
      <LoginContent />
    </Suspense>
  );
}
