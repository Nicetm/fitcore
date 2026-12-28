import type { Equipment, Zone } from '@fitcore/shared/catalog';
import type { Goal, PlanPlace, Weekday } from '@fitcore/shared/plan';

export type { Equipment, Goal, Weekday, Zone };

/** Dónde entrena: FitCoach cubre solo entrenamiento de gimnasio, en el gimnasio o en casa. */
export type Place = PlanPlace;

export type Sex = 'hombre' | 'mujer';

/** Qué se trabaja un día: todo el cuerpo, la parte de arriba, la de abajo o cardio. */
export type DayFocus = 'completo' | 'superior' | 'inferior' | 'cardio';
export interface TrainingDay {
  day: Weekday;
  /** Cuerpo completo va solo (ya incluye todo); superior, inferior y cardio se pueden combinar. Nunca vacío. */
  focuses: DayFocus[];
}
/** Un lugar donde el usuario entrena, los días de la semana en que le toca y qué trabaja cada uno. */
export interface Practice {
  place: Place;
  days: TrainingDay[];
}

/** Qué hace en cada sesión: solo pesas, solo cardio o las dos cosas. */
export type TrainingKind = 'pesas' | 'cardio' | 'ambos';

/** Cuánto ha entrenado con pesas: decide el peso de partida, las series y si entran los ejercicios técnicos. */
export type Experience = 'nuevo' | 'retomando' | 'menos-1' | 'mas-1';

/** Con qué hace el cardio. */
export type CardioMachine = 'bici' | 'trotadora' | 'eliptica' | 'sin-maquina';

/** Con cardio y pesas en la misma sesión: si el cardio va antes o después de las pesas. */
export type CardioOrder = 'antes' | 'despues';

/** Cuánto se movió en el día fuera del entrenamiento: decide el gasto del día sobre el de reposo. */
export type ActivityLevel = 'sentado' | 'algo' | 'activo';

/** Lo que el usuario cuenta en el primer ingreso; se edita en Perfil. */
export interface Profile {
  name: string;
  lastName: string;
  /** Cómo quiere que lo llame el coach; vacío si prefiere su nombre. */
  nickname: string;
  sex: Sex;
  /** «AAAA-MM-DD». */
  birthDate: string;
  weightKg: number;
  heightCm: number;
  /** Cómo es su día más común; cada día se puede cambiar en Salud. */
  usualActivity: ActivityLevel;
  goal: Goal;
  training: TrainingKind;
  /** Solo importa si hace pesas. */
  experience: Experience;
  /** Solo importa si hace cardio. */
  cardioMachine: CardioMachine;
  /** Solo importa si hace cardio y pesas. */
  cardioOrder: CardioOrder;
  practices: Practice[];
  /** Lo que tiene en casa; vacío si no entrena en casa o solo usa su peso corporal. */
  homeEquipment: Equipment[];
  careZones: Zone[];
  /** Momento en que aceptó el aviso de salud. */
  acceptedHealthNoticeAt: number;
}

/** Agua tomada en un día, en ml. */
export type WaterLog = Record<string, number>;

/** Cómo fue cada día («AAAA-MM-DD») en que se eligió algo distinto del día más común. */
export type ActivityLog = Record<string, ActivityLevel>;
