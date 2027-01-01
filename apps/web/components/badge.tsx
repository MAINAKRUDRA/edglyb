/** Edglyb product branding, without third-party promotional badges. */
export function BrandLinks({ className }: { className?: string }) {
  return <span className={['brand', className].filter(Boolean).join(' ')}>
    <a className="edglyb-brand" href="/" aria-label="Edglyb Browser, home">
      <img src="/brand/edglyb-icon.png" alt="" width={32} height={32} />
      <span>Edglyb Browser</span>
    </a>
  </span>;
}
