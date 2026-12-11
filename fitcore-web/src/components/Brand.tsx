/** Emblema y nombre de FitCore. `compact`: versión para la barra lateral. */
export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? 'brand-block is-compact' : 'brand-block'}>
      <img className="brand-logo" src="/logo-fitcore.png" alt="" width={compact ? 150 : 180} height={compact ? 100 : 120} />
      <p className="brand">
        FIT<span className="accent">CORE</span>
      </p>
    </div>
  );
}
