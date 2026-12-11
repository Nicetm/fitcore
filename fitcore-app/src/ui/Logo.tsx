/** Emblema de FitCore (mismo dibujo que el ícono de la app). `size` es el ancho en píxeles. */
export function Logo({ size }: { size: number }) {
  return <img className="logo" src="/logo-fitcore.png" width={size} height={Math.round((size * 2) / 3)} alt="FitCore" />;
}

export function LoadingScreen() {
  return (
    <div className="screen loading" role="status">
      <Logo size={200} />
      <p className="brand">
        FIT<span className="accent">CORE</span>
      </p>
      <p className="muted small">Cargando información…</p>
    </div>
  );
}
