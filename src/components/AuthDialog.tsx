"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Eye, EyeOff, Loader2, Lock, Mail, MailCheck, User, X } from "lucide-react";
import clsx from "clsx";
import {
  useAuth,
  signInWithEmail,
  signUpWithEmail,
  signInWithGoogle,
  sendReset,
  setNewPassword,
} from "@/lib/auth";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function strength(pw: string): { score: number; label: string; color: string } {
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  const score = Math.min(4, s);
  return [
    { score, label: "Too weak", color: "#fb7185" },
    { score, label: "Weak", color: "#fb923c" },
    { score, label: "Okay", color: "#facc15" },
    { score, label: "Strong", color: "var(--glow)" },
    { score, label: "Legendary", color: "var(--glow-2)" },
  ][score];
}

function Field({
  icon,
  type,
  value,
  onChange,
  placeholder,
  autoComplete,
  trailing,
}: {
  icon: React.ReactNode;
  type: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  autoComplete: string;
  trailing?: React.ReactNode;
}) {
  return (
    <label className="flex items-center gap-3 rounded-2xl border border-line bg-white/[0.03] px-4 py-3 transition focus-within:border-glow/50 focus-within:shadow-[0_0_24px_-8px_rgb(var(--glow-rgb)/0.6)]">
      <span className="text-ink-faint">{icon}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        aria-label={placeholder}
        className="w-full bg-transparent text-[16px] text-ink placeholder:text-ink-faint focus:outline-none sm:text-sm"
      />
      {trailing}
    </label>
  );
}

export default function AuthDialog() {
  const { open, view, closeAuth, setView } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const st = useMemo(() => strength(pw), [pw]);

  useEffect(() => {
    setError(null);
    setInfo(null);
  }, [view, open]);

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && view !== "new-password" && closeAuth();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open, view, closeAuth]);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(null);
    }
  };

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (view === "signin")
      run("email", async () => {
        if (!emailOk) throw new Error("Enter a valid email address.");
        if (!pw) throw new Error("Enter your password.");
        await signInWithEmail(email.trim(), pw);
      });
    else if (view === "signup")
      run("email", async () => {
        if (!emailOk) throw new Error("Enter a valid email address.");
        if (pw.length < 8) throw new Error("Use at least 8 characters for your password.");
        const { needsConfirm } = await signUpWithEmail(email.trim(), pw, name.trim());
        if (needsConfirm) setView("check-email");
      });
    else if (view === "forgot")
      run("email", async () => {
        if (!emailOk) throw new Error("Enter a valid email address.");
        await sendReset(email.trim());
        setInfo("If an account exists for that email, a reset link is on its way.");
      });
    else if (view === "new-password")
      run("email", async () => {
        if (pw.length < 8) throw new Error("Use at least 8 characters for your password.");
        await setNewPassword(pw);
        setPw("");
        closeAuth();
      });
  };

  const titles: Record<string, { t: string; s: string }> = {
    signin: { t: "Welcome back, diver", s: "Sign in to sync your chats across every device" },
    signup: { t: "Join the abyss", s: "Create your Hydra account. It's free." },
    forgot: { t: "Reset your password", s: "We'll email you a link to set a new one" },
    "check-email": { t: "Check your inbox", s: "" },
    "new-password": { t: "Set a new password", s: "Choose something strong you'll remember" },
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 backdrop-blur-md sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => view !== "new-password" && closeAuth()}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={titles[view].t}
            onClick={(e) => e.stopPropagation()}
            initial={{ y: 40, opacity: 0, scale: 0.97 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 40, opacity: 0, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 260, damping: 28 }}
            className="glass-strong relative max-h-[92dvh] w-full max-w-md overflow-y-auto overflow-x-hidden rounded-t-[32px] p-6 sm:rounded-[32px] sm:p-8"
          >
            <div
              className="pointer-events-none absolute -top-32 left-1/2 h-64 w-64 -translate-x-1/2 rounded-full opacity-40 blur-3xl"
              style={{ background: "radial-gradient(circle, var(--glow), transparent 65%)" }}
            />
            {view !== "new-password" && (
              <button
                onClick={closeAuth}
                className="absolute right-4 top-4 rounded-xl p-2 text-ink-dim hover:bg-white/5"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            )}

            <div className="relative text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/hydra.svg" alt="" className="mx-auto h-14 w-14 rounded-2xl shadow-[0_0_40px_rgb(var(--glow-rgb)/0.45)]" />
              <h2 className="mt-4 font-display text-2xl font-semibold text-ink">{titles[view].t}</h2>
              {titles[view].s && <p className="mt-1.5 text-sm text-ink-dim">{titles[view].s}</p>}
            </div>

            {view === "check-email" ? (
              <div className="relative mt-6 text-center">
                <motion.div
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-glow/15 text-glow"
                >
                  <MailCheck size={30} />
                </motion.div>
                <p className="mt-4 text-sm leading-relaxed text-ink-dim">
                  We sent a confirmation link to <span className="font-medium text-ink">{email}</span>. Click it to
                  activate your account. You&apos;ll land right back in Hydra, signed in.
                </p>
                <p className="mt-2 text-xs text-ink-faint">Can&apos;t find it? Check spam or promotions.</p>
                <button onClick={() => setView("signin")} className="mt-5 text-sm text-glow hover:underline">
                  Back to sign in
                </button>
              </div>
            ) : (
              <div className="relative mt-6">
                {(view === "signin" || view === "signup") && (
                  <>
                    <motion.button
                      whileTap={{ scale: 0.98 }}
                      onClick={() => run("google", signInWithGoogle)}
                      disabled={!!busy}
                      className="flex w-full items-center justify-center gap-3 rounded-2xl bg-[#fff] px-4 py-3.5 text-sm font-semibold text-[#1f2937] shadow-[0_10px_30px_-10px_rgba(255,255,255,0.4)] transition hover:bg-white/90 disabled:opacity-60"
                    >
                      {busy === "google" ? <Loader2 size={18} className="animate-spin" /> : <GoogleIcon />}
                      Continue with Google
                    </motion.button>
                    <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-[0.2em] text-ink-faint">
                      <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
                    </div>
                  </>
                )}

                <form onSubmit={submit} className="space-y-3" noValidate>
                  {view === "signup" && (
                    <Field icon={<User size={17} />} type="text" value={name} onChange={setName} placeholder="Your name" autoComplete="name" />
                  )}
                  {view !== "new-password" && (
                    <Field icon={<Mail size={17} />} type="email" value={email} onChange={setEmail} placeholder="Email address" autoComplete="email" />
                  )}
                  {view !== "forgot" && (
                    <Field
                      icon={<Lock size={17} />}
                      type={show ? "text" : "password"}
                      value={pw}
                      onChange={setPw}
                      placeholder={view === "new-password" ? "New password" : "Password"}
                      autoComplete={view === "signin" ? "current-password" : "new-password"}
                      trailing={
                        <button
                          type="button"
                          onClick={() => setShow((v) => !v)}
                          className="text-ink-faint hover:text-ink"
                          aria-label={show ? "Hide password" : "Show password"}
                        >
                          {show ? <EyeOff size={17} /> : <Eye size={17} />}
                        </button>
                      }
                    />
                  )}

                  {(view === "signup" || view === "new-password") && pw && (
                    <div>
                      <div className="flex gap-1.5">
                        {[0, 1, 2, 3].map((i) => (
                          <div key={i} className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/8">
                            <motion.div
                              className="h-full rounded-full"
                              initial={false}
                              animate={{ width: i < st.score ? "100%" : "0%", backgroundColor: st.color }}
                              style={{ boxShadow: `0 0 8px ${st.color}` }}
                            />
                          </div>
                        ))}
                      </div>
                      <div className="mt-1.5 text-right text-[11px]" style={{ color: st.color }}>
                        {st.label}
                      </div>
                    </div>
                  )}

                  {view === "signin" && (
                    <div className="text-right">
                      <button type="button" onClick={() => setView("forgot")} className="text-xs text-ink-dim hover:text-glow">
                        Forgot password?
                      </button>
                    </div>
                  )}

                  <AnimatePresence>
                    {(error || info) && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className={clsx(
                          "rounded-2xl border px-3.5 py-2.5 text-sm",
                          error ? "border-danger/30 bg-danger/10 text-danger-soft" : "border-glow/30 bg-glow/10 text-[var(--glow-soft)]",
                        )}
                        role={error ? "alert" : "status"}
                      >
                        {error ?? info}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <motion.button
                    whileTap={{ scale: 0.98 }}
                    type="submit"
                    disabled={!!busy}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-glow to-[var(--sky)] px-4 py-3.5 text-sm font-semibold text-abyss-0 shadow-[0_0_30px_-6px_rgb(var(--glow-rgb)/0.7)] transition disabled:opacity-60"
                  >
                    {busy === "email" && <Loader2 size={17} className="animate-spin" />}
                    {view === "signin" && "Sign in"}
                    {view === "signup" && "Create account"}
                    {view === "forgot" && "Send reset link"}
                    {view === "new-password" && "Save new password"}
                  </motion.button>
                </form>

                <div className="mt-5 text-center text-sm text-ink-dim">
                  {view === "signin" && (
                    <>
                      New to Hydra?{" "}
                      <button onClick={() => setView("signup")} className="font-medium text-glow hover:underline">
                        Create an account
                      </button>
                    </>
                  )}
                  {view === "signup" && (
                    <>
                      Already have an account?{" "}
                      <button onClick={() => setView("signin")} className="font-medium text-glow hover:underline">
                        Sign in
                      </button>
                    </>
                  )}
                  {view === "forgot" && (
                    <button onClick={() => setView("signin")} className="inline-flex items-center gap-1.5 text-glow hover:underline">
                      <ArrowLeft size={14} /> Back to sign in
                    </button>
                  )}
                </div>
                {(view === "signin" || view === "signup") && (
                  <button onClick={closeAuth} className="mt-3 w-full text-center text-xs text-ink-faint hover:text-ink">
                    Continue as guest →
                  </button>
                )}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
