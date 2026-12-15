"use client";

import { useRef, useState, type FormEvent } from "react";
import { isEmail } from "@/lib/email";
import { signInErrorMessage } from "@/lib/auth-messages";
import { createClient } from "@/lib/supabase/client";
import s from "./login.module.css";

type Status = "idle" | "working";

const MIN_PASSWORD = 6;

// Email + password. Students can create an account; faculty accounts are set up by an admin.
export function LoginForm({ role }: { role: "student" | "faculty" }) {
  const [creating, setCreating] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [bad, setBad] = useState(false);
  const [badPassword, setBadPassword] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const isCreate = role === "student" && creating;

  const checkEmail = () => setBad(email.trim() !== "" && !isEmail(email));
  const checkPassword = () => setBadPassword(isCreate && password !== "" && password.length < MIN_PASSWORD);

  const switchMode = () => {
    setCreating(!creating);
    setError("");
    setBadPassword(false);
    inputRef.current?.focus();
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isEmail(email)) {
      setBad(true);
      return;
    }
    if (isCreate && password.length < MIN_PASSWORD) {
      setBadPassword(true);
      return;
    }
    const address = email.trim();
    setStatus("working");
    setError("");
    try {
      const supabase = createClient();
      const { data, error: authError } = isCreate
        ? await supabase.auth.signUp({ email: address, password })
        : await supabase.auth.signInWithPassword({ email: address, password });
      if (authError) {
        setError(signInErrorMessage(authError));
        setStatus("idle");
        return;
      }
      // Email confirmation is off, so signUp returns a session. Without one, the user cannot continue.
      if (isCreate && !data.session) {
        setError("Your account was created, but it still needs email confirmation. Ask the site admin to turn that off.");
        setStatus("idle");
        return;
      }
      const { data: faculty } = await supabase.rpc("is_faculty");
      // Full navigation: the client router cache can hold the earlier proxy redirect to /login.
      window.location.assign(faculty ? "/faculty" : "/review");
    } catch (e) {
      // Thrown errors (missing env vars, network failure) would otherwise leave the button disabled.
      setError(signInErrorMessage(e as { message?: string }));
      setStatus("idle");
    }
  };

  const passwordHint = isCreate ? `At least ${MIN_PASSWORD} characters.` : "";
  const passwordHintBad = badPassword ? "Use a password of at least 6 characters." : passwordHint;

  return (
    <form className={s.form} onSubmit={onSubmit} noValidate>
      <div>
        <label className={s.flabel} htmlFor="email">Email</label>
        <input
          ref={inputRef}
          className="field" id="email" type="email" autoComplete="email" placeholder="you@example.com" required
          value={email} onChange={(e) => { setEmail(e.target.value); if (bad) setBad(false); }} onBlur={checkEmail}
          aria-invalid={bad} aria-describedby="email-hint"
        />
        <p id="email-hint" className={bad ? `${s.hint} ${s.hintBad}` : s.hint} aria-live="polite">
          {bad ? "Enter a valid email address, like you@example.com." : ""}
        </p>
      </div>
      <div>
        <label className={s.flabel} htmlFor="password">Password</label>
        <input
          className="field" id="password" type="password" required
          autoComplete={isCreate ? "new-password" : "current-password"}
          value={password} onChange={(e) => { setPassword(e.target.value); if (badPassword) setBadPassword(false); }} onBlur={checkPassword}
          aria-invalid={badPassword} aria-describedby="password-hint"
        />
        <p id="password-hint" className={badPassword ? `${s.hint} ${s.hintBad}` : s.hint} aria-live="polite">
          {passwordHintBad}
        </p>
      </div>
      <p className={error ? `${s.hint} ${s.hintBad}` : s.hint} aria-live="polite">{error}</p>
      <button className="btn btn-solid btn-block" type="submit" disabled={status === "working"} style={{ marginTop: 6 }}>
        {status === "working" ? "Please wait…" : isCreate ? "Create account" : "Sign in"}
      </button>
      {role === "student" ? (
        <button className={`${s.switch} link`} type="button" onClick={switchMode}>
          {creating ? "Have an account? Sign in" : "New here? Create account"}
        </button>
      ) : null}
    </form>
  );
}
