import { AuthProps } from "@/overhaul/src/types";
import BrandMark from "./BrandMark";
import GoogleSignInButton from "./GoogleSignInButton";
import Photo from "./Photo";
import ThemeToggle from "./ThemeToggle";

export default function AuthLanding({ onNavigate }: AuthProps) {
  return (
    <main className="relative flex min-h-[100dvh] flex-col overflow-hidden bg-[#0c0e0f] text-white">
      <Photo name="road" at="51% 50%" move="in" />
      <div
        aria-hidden
        className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(8,10,11,.5),transparent_25%,transparent_42%,rgba(8,10,11,.95)_84%)]"
      />

      <header className="relative z-10 mx-auto flex h-20 w-full max-w-xl items-center justify-between px-5">
        <BrandMark />
        <ThemeToggle />
      </header>

      <section className="relative z-10 mx-auto mt-auto w-full max-w-xl px-5 pb-10">
        <h1 aria-label="Every step counts" className="road-type mb-7 font-headline">
          <span className="text-[clamp(56px,17vw,104px)]">Every step</span>
          <span className="text-[clamp(88px,29vw,180px)]">counts</span>
        </h1>
        <p className="mb-5 max-w-[34ch] text-base">
          Your steps count themselves. Bring your team and climb the table.
        </p>
        <div className="grid grid-cols-[1fr_1.4fr] gap-2.5">
          <button type="button" onClick={() => onNavigate("login")} className="btn btn-glass">
            Log in
          </button>
          <button type="button" onClick={() => onNavigate("signup")} className="btn btn-lime">
            Get started
          </button>
        </div>
        <div className="mt-2.5">
          <GoogleSignInButton className="!rounded-full !border-white/15 !bg-black/45 !text-white" />
        </div>
      </section>
    </main>
  );
}
