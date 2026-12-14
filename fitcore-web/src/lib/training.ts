import type { TrainingSession } from './types';

const number = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 1 });

type Measure = TrainingSession['ejercicios'][number]['medida'];

/** «10 reps con 14 kg», «12 reps» o «30 s», para leerlo como frase. */
export function describeLoad(measure: Measure, { kg, valor }: { kg: number; valor: number }): string {
  if (measure === 'time') return `${valor} s`;
  return measure === 'load' ? `${valor} reps con ${number.format(kg)} kg` : `${valor} reps`;
}

/** «14 kg × 10», «12 reps» o «30 s», según cómo se mide el ejercicio. */
export function describeSet(measure: Measure, { kg, valor }: { kg: number; valor: number }): string {
  if (measure === 'time') return `${valor} s`;
  return measure === 'load' ? `${number.format(kg)} kg × ${valor}` : `${valor} reps`;
}
