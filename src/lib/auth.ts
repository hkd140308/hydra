"use client";

import { create } from "zustand";
import type { User } from "@supabase/supabase-js";
import { supabase, enabledProviders } from "./supabase";
import { startSync, stopSync } from "./sync";

export type AuthView = "signin" | "signup" | "forgot" | "check-email" | "new-password";

interface AuthState {
  user: User | null;
  ready: boolean;
  open: boolean;
  view: AuthView;
  syncing: boolean;
  syncError: string | null;
  openAuth: (view?: AuthView) => void;
  closeAuth: () => void;
  setView: (v: AuthView) => void;
}

export const useAuth = create<AuthState>((set) => ({
  user: null,
  ready: false,
  open: false,
  view: "signin",
  syncing: false,
  syncError: null,
  openAuth: (view = "signin") => set({ open: true, view }),
  closeAuth: () => set({ open: false }),
  setView: (view) => set({ view }),
}));

const redirectTo = () => (typeof window === "undefined" ? undefined : window.location.origin);

/** Turn Supabase errors into friendly messages. */
export function friendlyError(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes("invalid login credentials")) return "Email or password is incorrect.";
  if (m.includes("email not confirmed")) return "Please confirm your email first. Check your inbox for the link.";
  if (m.includes("user already registered")) return "An account with this email already exists. Try signing in.";
  if (m.includes("password should be at least")) return "Password must be at least 6 characters.";
  if (m.includes("rate limit") || m.includes("too many")) return "Too many attempts. Please wait a minute and try again.";
  if (m.includes("provider is not enabled") || m.includes("unsupported provider"))
    return "Google sign-in is not switched on yet. Use email for now.";
  if (m.includes("same password")) return "New password must be different from the old one.";
  return msg;
}

export async function signInWithEmail(email: string, password: string) {
  const { error } = await supabase().auth.signInWithPassword({ email, password });
  if (error) throw new Error(friendlyError(error.message));
}

export async function signUpWithEmail(email: string, password: string, name: string) {
  const { data, error } = await supabase().auth.signUp({
    email,
    password,
    options: { emailRedirectTo: redirectTo(), data: { full_name: name } },
  });
  if (error) throw new Error(friendlyError(error.message));
  // With email confirmation on, there is no session until the link is clicked.
  return { needsConfirm: !data.session };
}

export async function signInWithGoogle() {
  // Without this check, Supabase shows a raw error page when Google isn't switched on.
  const p = await enabledProviders();
  if (!p.google) throw new Error("Google sign-in is not switched on yet. Please use email for now.");
  const { error } = await supabase().auth.signInWithOAuth({ provider: "google", options: { redirectTo: redirectTo() } });
  if (error) throw new Error(friendlyError(error.message));
}

export async function sendReset(email: string) {
  const { error } = await supabase().auth.resetPasswordForEmail(email, { redirectTo: redirectTo() });
  if (error) throw new Error(friendlyError(error.message));
}

export async function setNewPassword(password: string) {
  const { error } = await supabase().auth.updateUser({ password });
  if (error) throw new Error(friendlyError(error.message));
}

export async function signOut() {
  await stopSync({ clearLocal: true });
  await supabase().auth.signOut();
}

let started = false;

/** Call once on app start: restores the session and listens for sign-in/out. */
export function initAuth() {
  if (started || typeof window === "undefined") return;
  started = true;
  const sb = supabase();

  sb.auth.getSession().then(({ data }) => {
    const user = data.session?.user ?? null;
    useAuth.setState({ user, ready: true });
    if (user) void startSync(user.id);
  });

  sb.auth.onAuthStateChange((event, session) => {
    const prev = useAuth.getState().user;
    const user = session?.user ?? null;
    useAuth.setState({ user, ready: true });

    if (event === "PASSWORD_RECOVERY") {
      useAuth.setState({ open: true, view: "new-password" });
      return;
    }
    if (user && user.id !== prev?.id) {
      useAuth.setState({ open: false });
      // Defer: Supabase recommends not awaiting other calls inside this callback.
      setTimeout(() => void startSync(user.id), 0);
    }
    if (!user && prev) void stopSync({ clearLocal: true });
  });

  // Clean ?code=… / #access_token from the address bar after auth redirects.
  const url = new URL(window.location.href);
  if (url.searchParams.has("code") || url.hash.includes("access_token")) {
    setTimeout(() => window.history.replaceState({}, "", url.origin + url.pathname), 1500);
  }
}

export function displayName(user: User | null): string {
  if (!user) return "Guest diver";
  const meta = user.user_metadata ?? {};
  return meta.full_name || meta.name || user.email?.split("@")[0] || "Diver";
}

export function avatarUrl(user: User | null): string | null {
  return (user?.user_metadata?.avatar_url as string) || (user?.user_metadata?.picture as string) || null;
}
