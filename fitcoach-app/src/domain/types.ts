import type { Zone } from '@fitcore/shared/catalog';
import type { Goal, Weekday } from '@fitcore/shared/plan';

export type { Goal, Weekday, Zone };

export type Discipline = 'gimnasio' | 'pilates' | 'crossfit' | 'ciclismo' | 'aerobox' | 'baile';

export type Sex = 'hombre' | 'mujer';

export type Intensity = 'suave' | 'moderada' | 'intensa';

/** Un deporte que el usuario hace y los días de la semana en que le toca. */
export interface Practice {
  discipline: Discipline;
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
  careZones: Zone[];
  /** Momento en que aceptó el aviso de salud. */
  acceptedHealthNoticeAt: number;
}

/** Actividad hecha en un día: una sesión guiada terminada o registrada a mano. */
export interface Activity {
  id: string;
  discipline: Discipline;
  /** «AAAA-MM-DD», en hora de Chile. */
  day: string;
  minutes: number;
  intensity: Intensity;
  /** Solo en ciclismo al aire libre. */
  distanceKm?: number;
  /** Estimadas al registrarla, con el peso de ese momento. */
  kcal: number;
  createdAt: number;
}

/** Agua tomada en un día, en ml. */
export type WaterLog = Record<string, number>;
