import type { Equipment, Zone } from '@fitcore/shared/catalog';
import type { Goal, Weekday } from '@fitcore/shared/plan';

export type { Equipment, Goal, Weekday, Zone };

/** Dónde entrena: FitCoach cubre solo entrenamiento de gimnasio, en el gimnasio o en casa. */
export type Place = 'gimnasio' | 'casa';

export type Sex = 'hombre' | 'mujer';

export type Intensity = 'suave' | 'moderada' | 'intensa';

/** Un lugar donde el usuario entrena y los días de la semana en que le toca. */
export interface Practice {
  place: Place;
  days: Weekday[];
}

/** Lo que el usuario cuenta en el primer ingreso; se edita en Perfil. */
export interface Profile {
  name: string;
  sex: Sex;
  /** «AAAA-MM-DD». */
  birthDate: string;
  weightKg: number;
  heightCm: number;
  goal: Goal;
  practices: Practice[];
  /** Lo que tiene en casa; vacío si no entrena en casa o solo usa su peso corporal. */
  homeEquipment: Equipment[];
  careZones: Zone[];
  /** Momento en que aceptó el aviso de salud. */
  acceptedHealthNoticeAt: number;
}

/** Actividad hecha en un día: una sesión guiada terminada o registrada a mano. */
export interface Activity {
  id: string;
  place: Place;
  /** «AAAA-MM-DD», en hora de Chile. */
  day: string;
  minutes: number;
  intensity: Intensity;
  /** Estimadas al registrarla, con el peso de ese momento. */
  kcal: number;
  createdAt: number;
}

/** Agua tomada en un día, en ml. */
export type WaterLog = Record<string, number>;
