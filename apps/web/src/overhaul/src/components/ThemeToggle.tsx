import { Moon, Sun } from "lucide-react";
import { setTheme, useTheme } from "@/lib/theme";

/** Glass switch that slides between sun and moon. */
export default function ThemeToggle() {
  const dark = useTheme() === "dark";
  const Icon = dark ? Moon : Sun;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Dark mode"
      onClick={() => setTheme(dark ? "light" : "dark")}
      className={`relative h-11 w-[74px] shrink-0 rounded-full transition-colors duration-300 ${
        dark ? "bg-gradient-to-r from-[#26315f] to-[#5566c9]" : "bg-gradient-to-r from-[#ffd76a] to-[#ff9d5c]"
      }`}
    >
      <span
        className={`absolute left-0 top-0 grid h-11 w-11 place-items-center rounded-full border transition-transform duration-300 ${
          dark
            ? "translate-x-[30px] border-white/40 bg-white/20 text-white"
            : "border-white/80 bg-white/50 text-[#40230a]"
        }`}
      >
        <Icon className="h-5 w-5" aria-hidden />
      </span>
    </button>
  );
}
