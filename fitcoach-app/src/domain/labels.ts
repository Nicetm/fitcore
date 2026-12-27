import type { CardioMachine, CardioOrder, DayFocus, Experience, TrainingKind } from './types';

export const TRAINING_LABELS: Record<TrainingKind, string> = { pesas: 'Pesas', cardio: 'Cardio', ambos: 'Cardio y pesas' };
export const DAY_FOCUS_LABELS: Record<DayFocus, string> = { completo: 'Cuerpo completo', superior: 'Superior', inferior: 'Inferior', cardio: 'Cardio' };

export const EXPERIENCE_LABELS: Record<Experience, string> = {
  nuevo: 'Recién empiezo',
  retomando: 'Estoy retomando',
  'menos-1': 'Menos de 1 año',
  'mas-1': 'Más de 1 año',
};

export const CARDIO_MACHINE_LABELS: Record<CardioMachine, string> = {
  bici: 'Bici de spinning',
  trotadora: 'Trotadora',
  eliptica: 'Elíptica',
  'sin-maquina': 'Trote, sin máquina',
};

export const CARDIO_ORDER_LABELS: Record<CardioOrder, string> = { antes: 'Antes de las pesas', despues: 'Después de las pesas' };
