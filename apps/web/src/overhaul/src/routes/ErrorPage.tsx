import { useEffect } from "react";
import { useRouteError } from "react-router-dom";
import BrandMark from "@/overhaul/src/components/BrandMark";

/** Shown instead of the router's raw error text. */
export default function ErrorPage() {
  const error = useRouteError();
  useEffect(() => console.error("Page failed:", error), [error]);
  return (
    <main className="mx-auto flex min-h-[100dvh] max-w-xl flex-col justify-center gap-4 bg-background px-5 text-on-surface">
      <BrandMark />
      <h1 className="font-headline text-[42px]">This page didn't load</h1>
      <p className="text-on-surface-variant">Check your internet, then try again.</p>
      <button type="button" onClick={() => window.location.reload()} className="btn">
        Try again
      </button>
      <a href="/dashboard" className="btn btn-soft">
        Go to Home
      </a>
    </main>
  );
}
