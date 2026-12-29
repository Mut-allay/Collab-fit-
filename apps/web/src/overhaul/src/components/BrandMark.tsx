export const BRAND_NAME = "Fit & Lit";

type Props = { className?: string; onClick?: () => void };

/** The "Fit & Lit" wordmark used in page headers. */
export default function BrandMark({ className = "", onClick }: Props) {
  const cls = `font-headline text-3xl whitespace-nowrap ${className}`;
  return onClick ? (
    <button type="button" onClick={onClick} className={cls} aria-label={`${BRAND_NAME} home`}>
      {BRAND_NAME}
    </button>
  ) : (
    <div className={cls}>{BRAND_NAME}</div>
  );
}
