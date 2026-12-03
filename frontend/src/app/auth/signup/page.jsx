"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import useAuth from "@/hooks/useAuth";
import AuthLayout, { GoogleButton, safeNext } from "@/components/auth/AuthLayout";
import styles from "@/components/auth/auth.module.css";
import Button from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import Spinner from "@/components/ui/Spinner";

const USERNAME_RE = /^[a-z0-9._]{3,30}$/;

function SignupContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { signup, isLoading, isAuthenticated, isReady } = useAuth();
  const next = safeNext(params.get("next"));

  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isReady && isAuthenticated) router.replace(next);
  }, [isReady, isAuthenticated, next, router]);

  const usernameInvalid = username.length > 0 && !USERNAME_RE.test(username);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!USERNAME_RE.test(username)) return setError("Usernames are 3–30 characters: lowercase letters, numbers, . and _");
    if (password.length < 8) return setError("Passwords must be at least 8 characters.");
    try {
      await signup({ email: email.trim(), username, password });
      router.replace(next);
    } catch (err) {
      setError(err.message || "Unable to create account");
    }
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Join to share reels and follow creators."
      footer={
        <>
          Have an account?{" "}
          <Link href={next === "/" ? "/auth/login" : `/auth/login?next=${encodeURIComponent(next)}`}>Log in</Link>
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
        <Field hint={usernameInvalid ? "Use 3–30 lowercase letters, numbers, . or _" : null}>
          <Input
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, ""))}
            placeholder="Username"
            aria-label="Username"
            maxLength={30}
            aria-invalid={usernameInvalid}
            required
          />
        </Field>
        <div className={styles.passwordWrap}>
          <Input
            type={showPw ? "text" : "password"}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (8+ characters)"
            aria-label="Password"
            minLength={8}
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
        <Button type="submit" variant="gradient" size="lg" block pill loading={isLoading}>
          Sign up
        </Button>
        <p className={styles.terms}>By signing up you agree to our Terms and Community Guidelines.</p>
      </form>
    </AuthLayout>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<Spinner center />}>
      <SignupContent />
    </Suspense>
  );
}
