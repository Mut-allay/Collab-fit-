import React, { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import type { AuthProps } from "@/overhaul/src/types";
import AuthSheet, { fieldCls, fieldLabelCls } from "./AuthSheet";
import GoogleSignInButton, { OrDivider } from "./GoogleSignInButton";

export default function Login({ onNavigate, onSuccess }: AuthProps) {
  const { login, resetPassword } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      await login(email.trim().toLowerCase(), password);
      onSuccess();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sign in failed. Try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgot = async () => {
    const address = email.trim().toLowerCase();
    if (!address) {
      toast.error("Enter your email above, then tap “Forgot password?” again.");
      return;
    }
    try {
      await resetPassword(address);
      toast.success(`If an account exists for ${address}, a reset link is on its way.`);
    } catch {
      toast.error("Could not send the reset email. Check the address and try again.");
    }
  };

  return (
    <AuthSheet photo="team" at="50% 28%" onBack={() => onNavigate("landing")}>
      <h1 className="font-headline text-[42px]">Good to see you</h1>
      <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
        <label className={fieldLabelCls}>
          Email
          <input
            type="email"
            value={email}
            onChange={(ev) => setEmail(ev.target.value)}
            placeholder="you@example.com"
            className={fieldCls}
            required
            autoComplete="email"
            disabled={isLoading}
          />
        </label>
        <div>
          <label className={fieldLabelCls}>
            Password
            <input
              type="password"
              value={password}
              onChange={(ev) => setPassword(ev.target.value)}
              placeholder="Your password"
              className={fieldCls}
              required
              autoComplete="current-password"
              disabled={isLoading}
            />
          </label>
          <button type="button" onClick={handleForgot} className="text-sm font-bold text-primary">
            Forgot password?
          </button>
        </div>
        <button type="submit" disabled={isLoading} className="btn w-full">
          {isLoading ? "Logging in…" : "Log in"}
        </button>
      </form>
      <div className="mt-6 space-y-5">
        <OrDivider />
        <GoogleSignInButton />
      </div>
      <p className="mt-5 text-center text-sm text-on-surface-variant">
        New here?{" "}
        <button type="button" onClick={() => onNavigate("signup")} className="font-bold text-primary">
          Create an account
        </button>
      </p>
    </AuthSheet>
  );
}
