import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import Photo, { type PhotoName } from "./Photo";
import ThemeToggle from "./ThemeToggle";

type Props = { photo: PhotoName; at?: string; onBack: () => void; children: ReactNode };

/** Photo with a form sheet rising over it, for signing up and logging in. */
export default function AuthSheet({ photo, at, onBack, children }: Props) {
  return (
    <main className="relative min-h-[100dvh] bg-surface-container-low text-on-surface">
      <div className="absolute inset-x-0 top-0 h-[340px]">
        <Photo name={photo} at={at} move="in" className="shade-top" />
      </div>
      <header className="relative z-10 mx-auto flex h-20 max-w-xl items-center justify-between px-5">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="glass grid h-11 w-11 place-items-center rounded-full"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <ThemeToggle />
      </header>
      <div className="sheet mx-auto mt-[150px] max-w-xl">{children}</div>
    </main>
  );
}

export const fieldCls =
  "mt-1.5 block w-full rounded-[14px] border-[1.5px] border-input bg-surface-container-lowest px-4 py-3.5 text-base font-medium text-on-surface outline-none placeholder:text-on-surface-variant focus:border-on-surface";
export const fieldLabelCls = "block text-sm font-bold";
