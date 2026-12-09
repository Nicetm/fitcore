/** Respuestas JSON y traducción de errores de Postgres a mensajes para el personal del gimnasio. */

export class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export function json(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

export function errorResponse(error: unknown): Response {
  if (error instanceof HttpError) return json({ error: error.message }, error.status);
  console.error(error);
  return json({ error: 'Error interno. Intenta de nuevo.' }, 500);
}

interface PostgresError {
  code?: string;
  message: string;
}

/** Las funciones SQL lanzan 42501 (sin permiso) y 22023 (dato inválido) con mensajes en español. */
export function fromPostgres(error: PostgresError): HttpError {
  if (error.code === '42501') return new HttpError(403, error.message);
  if (error.code === '22023') return new HttpError(400, error.message);
  if (error.code === '23505') return new HttpError(409, 'Ya existe un registro con esos datos.');
  console.error(error);
  return new HttpError(500, 'No se pudo guardar. Intenta de nuevo.');
}

export async function readJson<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, 'Solicitud inválida.');
  }
}

export function requireText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') throw new HttpError(400, `Falta ${field}.`);
  return value.trim();
}
