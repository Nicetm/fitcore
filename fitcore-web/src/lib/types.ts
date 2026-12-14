import type { Zone } from '@fitcore/shared/catalog';
import type { PaymentMethod, RenewalChannel } from '@fitcore/shared/payments';
import type { Goal, PlanPlace, Weekday } from '@fitcore/shared/plan';

export type Role = 'admin' | 'recepcion' | 'trainer' | 'cliente';

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Administrador',
  recepcion: 'Recepción',
  trainer: 'Personal trainer',
  cliente: 'Cliente',
};

export type SaleItemKind = 'plan' | 'acompanamiento' | 'producto';

/** Producto del mesón. `stock` nulo: no se controla (p. ej. pase diario). */
export interface Product {
  id: number;
  nombre: string;
  /** Código de barras, para venderlo con el lector. */
  codigo: string | null;
  precio: number;
  stock: number | null;
  activo: boolean;
}

/** Venta con sus ítems y pagos (`ventas`, `venta_items`, `venta_pagos`). */
export interface Sale {
  id: number;
  cliente_id: string | null;
  canal: 'caja' | 'en_linea';
  cajero: string | null;
  turno_id: number | null;
  total: number;
  boleta: string | null;
  creada_en: string;
  anulada_en: string | null;
  motivo_anulacion: string | null;
  venta_items: { tipo: SaleItemKind; descripcion: string; cantidad: number; monto: number }[];
  venta_pagos: { forma: PaymentMethod; monto: number; recibido: number | null; voucher: string | null }[];
}

export interface Profile {
  id: string;
  rol: Role;
  nombre: string;
  activo: boolean;
  debe_cambiar_clave: boolean;
}

/** Fila de `vista_clientes`. */
export interface ClientRow {
  id: string;
  nombre: string;
  rut: string;
  activo: boolean;
  trainer_id: string | null;
  trainer_nombre: string | null;
  /** Nombre del plan de la última membresía, como se vendió. */
  plan_nombre: string | null;
  vence: string | null;
}

export interface ClientDetail {
  id: string;
  rut: string;
  fecha_nacimiento: string | null;
  telefono: string | null;
  correo: string | null;
  consentimiento_en: string;
}

export interface Membership {
  id: number;
  /** Nombre del plan como se vendió. */
  plan_nombre: string;
  inicio: string;
  vence: string;
  monto: number;
  /** `null` en las membresías registradas antes de guardar la forma de pago. */
  forma_pago: PaymentMethod | null;
  registrado_en: string;
}

/** Aviso del cliente desde la app de que renovará pagando fuera de línea. */
export interface RenewalRequest {
  id: number;
  cliente_id: string;
  planes_venta: { nombre: string };
  medio: RenewalChannel;
  creada_en: string;
  /** Trainer elegido si pidió acompañamiento personal; sus horarios quedan en `bloques_acompanamiento`. */
  acompanamiento_trainer: string | null;
}

/** Bloque semanal de acompañamiento: de un acompañamiento pagado o reservado por una solicitud. */
export interface CompanionBlock {
  cliente_id: string;
  trainer_id: string;
  dia: Weekday;
  hora: number;
  inicio: string;
  termino: string;
  acompanamiento_id: number | null;
  solicitud_id: number | null;
}

export interface Assignment {
  id: number;
  trainer_id: string;
  desde: string;
  hasta: string | null;
}

export interface Companionship {
  id: number;
  trainer_id: string;
  tipo: 'incluido' | 'pagado';
  inicio: string;
  termino: string;
  monto: number | null;
}

export interface Evaluation {
  id: number;
  fecha: string;
  peso_kg: number | null;
  grasa_pct: number | null;
  masa_muscular_kg: number | null;
  cintura_cm: number | null;
  cadera_cm: number | null;
  pecho_cm: number | null;
  brazo_cm: number | null;
  muslo_cm: number | null;
  objetivo: Goal;
  zonas_cuidar: Zone[];
  dias_semana: number;
  horarios: string | null;
  horas_reevaluacion: number;
  notas: string | null;
  evaluado_por: string;
}

/** Sesión terminada que subió la app del cliente (`sesiones_entrenamiento`). */
export interface TrainingSession {
  id: string;
  rutina: string;
  lugar: PlanPlace;
  iniciada_en: string;
  duracion_seg: number;
  series_hechas: number;
  series_totales: number;
  volumen_kg: number;
  energia_baja: boolean;
  molestias: { zona: Zone; intensidad: 'mild' | 'strong' }[];
  ejercicios: {
    nombre: string;
    medida: 'load' | 'reps' | 'time';
    series: { kg: number; valor: number }[];
    esfuerzo: 'very-easy' | 'easy' | 'moderate' | 'failure' | 'missed' | null;
    molestia_leve: Zone | null;
    reemplazo_de: string | null;
    /** Lo programado para esa sesión; falta en sesiones de versiones anteriores de la app. */
    programado?: { kg: number; valor: number } | null;
    /** Lo que la app le propone la próxima vez; falta en sesiones de versiones anteriores de la app. */
    proxima?: { kg: number; valor: number } | null;
  }[];
}

/** Fila de `vista_actividad`. */
export interface Activity {
  cliente_id: string;
  ultima_sesion: string | null;
  sesiones_30_dias: number;
  horas_reevaluacion: number | null;
  horas_desde_evaluacion: number;
}

export interface PlanExerciseRow {
  id?: number;
  ejercicio_id: string;
  series: number;
  reps_min: number;
  reps_max: number;
  descanso_seg: number;
  carga_kg: number | null;
}

export interface PlanRoutineRow {
  id?: number;
  nombre: string;
  /** Días de la semana en que el cliente hace la rutina. */
  dias: Weekday[];
  ejercicios: PlanExerciseRow[];
}

export interface PlanSummary {
  lugar: PlanPlace;
  actualizado_en: string;
  rutinas: { id: number }[];
}

export interface StaffMember {
  id: string;
  nombre: string;
  rol: Role;
  activo: boolean;
}
