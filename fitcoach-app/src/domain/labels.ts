import type { CardioMachine, CardioOrder, DayFocus, Experience, TrainingKind } from './types';

export const TRAINING_LABELS: Record<TrainingKind, string> = { pesas: 'Pesas', cardio: 'Cardio', ambos: 'Cardio y pesas' };
export const DAY_FOCUS_LABELS: Record<DayFocus, string> = { completo: 'Cuerpo completo', superior: 'Superior', inferior: 'Inferior', cardio: 'Cardio' };
export const DAY_FOCUSES = Object.keys(DAY_FOCUS_LABELS) as DayFocus[];
/** Qué se trabaja con cada foco del día, para explicarlo al elegir. */
export const DAY_FOCUS_DETAILS: Record<DayFocus, string> = {
  completo:
    'Un ejercicio para cada zona grande: piernas, pecho, espalda, hombros y abdominales. Ya incluye todo, así que no se combina con las otras opciones. Es lo mejor si entrenas pocos días a la semana.',
  superior:
    'Pecho, espalda, hombros, bíceps, tríceps y abdominales. Además del press y del remo, incluye flexiones y, si tienes barra, dominadas. Se puede combinar con Inferior y con Cardio.',
  inferior: 'Cuádriceps, femorales, glúteos, pantorrillas y abdominales. Se puede combinar con Superior y con Cardio.',
  cardio:
    'Tu cardio a ritmo moderado, en la máquina que elijas (bici, trotadora o elíptica) o trotando. Solo, es una sesión más larga; junto a Superior o Inferior, un bloque más corto antes o después de las pesas.',
};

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
