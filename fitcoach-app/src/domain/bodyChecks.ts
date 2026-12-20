/** Control de peso y medidas: cada 4 semanas, como quedó en el documento de FitCoach. */
export const CHECK_EVERY_DAYS = 28;
const DAY_MS = 86_400_000;

/** Medidas en cm; solo el peso es obligatorio. */
export type BodyMeasure = 'waistCm' | 'hipCm' | 'armCm' | 'thighCm';

export const BODY_MEASURES: BodyMeasure[] = ['waistCm', 'hipCm', 'armCm', 'thighCm'];

export const BODY_MEASURE_LABELS: Record<BodyMeasure, string> = {
  waistCm: 'Cintura',
  hipCm: 'Cadera',
  armCm: 'Brazo',
  thighCm: 'Muslo',
};

export interface BodyCheck extends Partial<Record<BodyMeasure, number>> {
  at: number;
  weightKg: number;
}

/** Controles de la más antiguo al más reciente. */
export function sortChecks(checks: BodyCheck[]): BodyCheck[] {
  return [...checks].sort((a, b) => a.at - b.at);
}

/** Cuándo toca el próximo control: 4 semanas después del último; sin controles, ya. */
export function nextCheckAt(checks: BodyCheck[], now: number): number {
  const last = sortChecks(checks).at(-1);
  return last ? last.at + CHECK_EVERY_DAYS * DAY_MS : now;
}

/** Junta los controles de dos lados (teléfono y respaldo) sin repetir los del mismo momento. */
export function mergeChecks(a: BodyCheck[], b: BodyCheck[]): BodyCheck[] {
  const byMoment = new Map([...a, ...b].map((check) => [check.at, check]));
  return sortChecks([...byMoment.values()]);
}
