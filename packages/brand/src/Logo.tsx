/** Emblema de la marca (mismo dibujo que el ícono de las apps). `size` es el ancho en píxeles; `name`, el texto alternativo. */
export function Logo({ size, name }: { size: number; name: string }) {
  return <img className="logo" src="/logo-fitcore.png" width={size} height={Math.round((size * 2) / 3)} alt={name} />;
}
