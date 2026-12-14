import { motion } from "framer-motion";
import { ArrowRight, Footprints, Trophy, Users } from "lucide-react";
import { AuthProps } from "@/overhaul/src/types";
import BrandMark, { BRAND_NAME } from "./BrandMark";
import HeroBackdrop from "./HeroBackdrop";
import GoogleSignInButton from "./GoogleSignInButton";

const FEATURES = [
  { icon: Footprints, label: "Steps synced from your phone" },
  { icon: Users, label: "Team up with friends" },
  { icon: Trophy, label: "Monthly leaderboards" },
];

export default function AuthLanding({ onNavigate }: AuthProps) {
  return (
    <main className="relative min-h-screen w-full flex flex-col overflow-hidden bg-background text-on-surface">
      <HeroBackdrop />
      <div className="absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent" />

      <header className="relative z-20 w-full px-6 pt-6 md:px-10 md:pt-8 flex justify-between items-center">
        <BrandMark className="text-2xl" />
      </header>

      <section className="relative z-10 mx-auto flex w-full max-w-xl flex-1 flex-col justify-end px-6 pb-12 pt-16 md:pb-20">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <div className="mb-10">
            <span className="mb-5 inline-block rounded-full bg-primary-container/20 px-3 py-1 font-label text-[10px] font-bold uppercase tracking-[0.2em] text-primary">
              Team fitness challenge
            </span>
            <h1 className="mb-6 font-headline text-6xl font-black uppercase leading-[0.9] tracking-tighter text-on-surface md:text-8xl">
              Break <br />
              <span className="text-primary">Limits</span>
            </h1>
            <p className="max-w-sm text-lg leading-relaxed text-on-surface-variant">
              Your steps and calories sync automatically from your phone or wearable. Join a team and climb the monthly leaderboard.
            </p>
            <ul className="mt-6 space-y-2">
              {FEATURES.map(({ icon: Icon, label }) => (
                <li key={label} className="flex items-center gap-3 text-sm text-on-surface-variant">
                  <Icon className="h-4 w-4 text-primary" aria-hidden />
                  {label}
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-4">
            <button
              onClick={() => onNavigate("signup")}
              className="group w-full rounded-xl bg-primary-container px-8 py-5 font-headline text-lg font-extrabold uppercase tracking-widest text-on-primary-container shadow-[0_0_40px_rgba(202,253,0,0.2)] transition-transform duration-200 active:scale-[0.98] flex items-center justify-center gap-3"
            >
              Get started
              <ArrowRight className="h-6 w-6 transition-transform group-hover:translate-x-2" />
            </button>

            <button
              onClick={() => onNavigate("login")}
              className="w-full rounded-xl border border-outline-variant/20 bg-surface-container-highest/60 px-8 py-5 font-headline text-sm font-bold uppercase tracking-widest text-on-surface backdrop-blur-md transition-colors hover:bg-surface-container-highest active:scale-[0.98]"
            >
              I already have an account
            </button>

            <GoogleSignInButton className="bg-transparent border-outline-variant/30" />
          </div>

          <footer className="mt-12 text-[11px] font-label text-on-surface-variant/60">
            © {new Date().getFullYear()} {BRAND_NAME}
          </footer>
        </motion.div>
      </section>
    </main>
  );
}
