/**
 * Decorative background drawn with CSS only (no remote images), so it loads
 * instantly and never breaks.
 */
export default function HeroBackdrop({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden className={`absolute inset-0 overflow-hidden ${className}`}>
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_20%_10%,rgba(202,253,0,0.22),transparent_45%),radial-gradient(ellipse_at_85%_35%,rgba(0,227,253,0.14),transparent_45%),radial-gradient(ellipse_at_50%_100%,rgba(202,253,0,0.08),transparent_55%)]" />
      <div className="absolute inset-0 opacity-[0.07] bg-[linear-gradient(rgba(255,255,255,0.6)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.6)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />
      <div className="absolute -right-24 top-24 h-72 w-72 rounded-full border border-primary/20" />
      <div className="absolute -right-10 top-40 h-40 w-40 rounded-full border border-primary/30" />
    </div>
  );
}
