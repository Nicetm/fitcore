/** Mensaje de la página entera (cargando, no se pudo cargar) en una tarjeta, para que no quede suelto sobre el fondo. */
export function StatusMessage({ text }: { text: string }) {
  return (
    <p className="card status-message" role="status">
      {text}
    </p>
  );
}
