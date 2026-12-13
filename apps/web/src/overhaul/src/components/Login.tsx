import React, { useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import type { AuthProps } from "@/overhaul/src/types";
import BrandMark from "./BrandMark";
import HeroBackdrop from "./HeroBackdrop";
import GoogleSignInButton, { OrDivider } from "./GoogleSignInButton";

const inputCls =
  "w-full bg-surface-container border-none rounded-lg px-5 py-4 text-on-surface placeholder-on-surface-variant/40 focus:ring-2 focus:ring-primary-container transition-all outline-none";
const labelCls =
  "block font-label text-xs uppercase tracking-[0.15em] font-bold text-on-surface-variant";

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
    <main className="min-h-screen flex flex-col md:flex-row relative bg-background">
      {/* Visual side (desktop only) */}
      <div className="hidden md:flex md:w-1/2 lg:w-3/5 bg-surface-container-low relative overflow-hidden items-end p-16">
        <HeroBackdrop />
        <div className="relative z-10 space-y-4 max-w-lg">
          <span className="inline-block px-3 py-1 rounded-full bg-primary text-on-primary-fixed font-label font-bold text-[10px] uppercase tracking-widest">
            Welcome back
          </span>
          <h2 className="font-headline text-7xl font-black uppercase tracking-tight leading-none text-on-surface">
            Keep the <br />
            <span className="text-primary-container">streak lit.</span>
          </h2>
          <p className="text-on-surface-variant font-body text-lg max-w-sm">
            Your team is counting on today's steps.
          </p>
        </div>
      </div>

      {/* Form side */}
      <div className="flex-1 flex flex-col px-6 md:px-12 lg:px-24 py-6 md:py-8 z-10 bg-background min-h-screen">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate("landing")}
            className="group flex items-center gap-2 text-on-surface-variant hover:text-primary transition-colors"
          >
            <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
            <span className="font-label font-semibold text-xs uppercase tracking-widest">Back</span>
          </button>
          <BrandMark onClick={() => onNavigate("landing")} />
        </div>

        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          className="w-full max-w-md mx-auto my-auto py-10 space-y-8"
        >
          <div className="space-y-2">
            <h1 className="font-headline text-4xl font-extrabold tracking-tight">Log in</h1>
            <p className="text-on-surface-variant font-body">Welcome back. Sign in to see your progress.</p>
          </div>

          <div className="space-y-6">
            <GoogleSignInButton />
            <OrDivider />
          </div>

          <form className="space-y-6" onSubmit={handleSubmit}>
            <div className="space-y-2">
              <label htmlFor="login-email" className={`${labelCls} ml-1`}>
                Email
              </label>
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(ev) => setEmail(ev.target.value)}
                placeholder="you@example.com"
                className={inputCls}
                required
                autoComplete="email"
                disabled={isLoading}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-baseline justify-between gap-4 ml-1">
                <label htmlFor="login-password" className={labelCls}>
                  Password
                </label>
                <button
                  type="button"
                  onClick={handleForgot}
                  className="font-label text-xs font-bold text-primary hover:text-primary-container transition-colors"
                >
                  Forgot password?
                </button>
              </div>
              <input
                id="login-password"
                type="password"
                value={password}
                onChange={(ev) => setPassword(ev.target.value)}
                placeholder="Your password"
                className={inputCls}
                required
                autoComplete="current-password"
                disabled={isLoading}
              />
            </div>

            <div className="pt-4">
              <button
                type="submit"
                disabled={isLoading}
                className="bg-kinetic-gradient w-full py-5 rounded-xl text-on-primary-fixed font-headline font-black text-sm uppercase tracking-[0.2em] shadow-2xl active:scale-95 transition-all disabled:opacity-60"
              >
                {isLoading ? "Signing in…" : "Log in"}
              </button>
            </div>
          </form>

          <p className="text-center text-on-surface-variant font-label text-sm">
            New here?
            <button
              type="button"
              onClick={() => onNavigate("signup")}
              className="text-primary font-bold hover:underline ml-1"
            >
              Create an account
            </button>
          </p>
        </motion.div>
      </div>
    </main>
  );
}
