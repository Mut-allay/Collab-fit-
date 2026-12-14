import { Zap } from "lucide-react";

export const BRAND_NAME = "Fit & Lit";

type Props = { className?: string; onClick?: () => void };

/** The "FIT & LIT" wordmark used in page headers. */
export default function BrandMark({ className = "", onClick }: Props) {
  const content = (
    <>
      <Zap className="w-5 h-5 shrink-0" aria-hidden />
      <span className="whitespace-nowrap">FIT &amp; LIT</span>
    </>
  );
  const cls = `flex items-center gap-2 font-headline text-xl font-black italic tracking-widest text-primary ${className}`;
  return onClick ? (
    <button type="button" onClick={onClick} className={cls} aria-label={`${BRAND_NAME} home`}>
      {content}
    </button>
  ) : (
    <div className={cls}>{content}</div>
  );
}
