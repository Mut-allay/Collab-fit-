import React, { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import type { AuthProps } from "@/overhaul/src/types";
import AuthSheet, { fieldCls, fieldLabelCls } from "./AuthSheet";
import { BRAND_NAME } from "./BrandMark";
import GoogleSignInButton, { OrDivider } from "./GoogleSignInButton";

function validatePassword(pw: string): string | null {
  if (pw.length < 8) return "Password must be at least 8 characters.";
  if (!/[a-z]/.test(pw)) return "Include a lowercase letter.";
  if (!/[A-Z]/.test(pw)) return "Include an letter.";
  if (!/\d/.test(pw)) return "Include a number.";
  return null;
}

export default function SignUp({ onNavigate, onSuccess }: AuthProps) {
  const { signup } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const pwErr = validatePassword(password);
    if (pwErr) {
      toast.error(pwErr);
      return;
    }
    setIsLoading(true);
    try {
      await signup(email.trim().toLowerCase(), password, displayName.trim());
      toast.success("Welcome! Your account is ready.");
      onSuccess();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not create account."
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthSheet photo="backs" at="50% 10%" onBack={() => onNavigate("landing")}>
      <h1 className="font-headline text-[42px]">Join the pack</h1>
      <div className="mt-5 space-y-5">
        <GoogleSignInButton label="Sign up with Google" />
        <OrDivider />
      </div>
      <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
        <label className={fieldLabelCls}>
          Name
          <input
            className={fieldCls}
            placeholder="Your name"
            autoComplete="name"
            required
            type="text"
            value={displayName}
            onChange={(ev) => setDisplayName(ev.target.value)}
            disabled={isLoading}
          />
        </label>
        <label className={fieldLabelCls}>
          Email
          <input
            className={fieldCls}
            placeholder="you@example.com"
            autoComplete="email"
            required
            type="email"
            value={email}
            onChange={(ev) => setEmail(ev.target.value)}
            disabled={isLoading}
          />
        </label>
        <div>
          <label className={fieldLabelCls}>
            Password
            <input
              className={fieldCls}
              placeholder="Choose a password"
              autoComplete="new-password"
              aria-describedby="password-hint"
              required
              type="password"
              value={password}
              onChange={(ev) => setPassword(ev.target.value)}
              disabled={isLoading}
            />
          </label>
          <p id="password-hint" className="mt-1.5 text-[13px] text-on-surface-variant">
            At least 8 characters, with an uppercase letter, a lowercase letter and a number.
          </p>
        </div>
        <label className="flex cursor-pointer items-start gap-3 py-1 text-sm text-on-surface-variant">
          <input id="terms" required type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[rgb(var(--btn))]" />
          <span>
            I agree to the {BRAND_NAME} terms and understand that my step and calorie totals are shared with my
            team, and that my first name and rank show on the global table.
          </span>
        </label>
        <button className="btn w-full" type="submit" disabled={isLoading}>
          {isLoading ? "Creating…" : "Create account"}
        </button>
      </form>
      <p className="mt-5 text-center text-sm text-on-surface-variant">
        Already have an account?{" "}
        <button type="button" onClick={() => onNavigate("login")} className="font-bold text-primary">
          Log in
        </button>
      </p>
    </AuthSheet>
  );
}
