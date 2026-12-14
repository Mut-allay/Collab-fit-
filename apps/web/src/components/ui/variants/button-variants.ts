import { cva } from "class-variance-authority";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-label text-xs font-bold uppercase tracking-widest transition-all duration-200 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-kinetic-gradient text-on-primary-fixed font-headline font-black shadow-lg shadow-primary-container/20 hover:brightness-105",
        destructive:
          "border border-error/40 bg-transparent text-error hover:bg-error/10",
        outline:
          "border border-outline-variant/30 bg-surface-container-highest text-on-surface hover:bg-surface-bright",
        secondary:
          "bg-surface-container-highest text-on-surface hover:bg-surface-bright",
        ghost: "text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface",
        link: "text-primary underline-offset-4 hover:underline normal-case tracking-normal",
      },
      size: {
        default: "h-11 px-5",
        sm: "h-9 rounded-lg px-3",
        lg: "h-12 px-8",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);
