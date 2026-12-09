import type { MembershipPlan } from '@fitcore/shared/membership';

export type Role = 'admin' | 'trainer' | 'cliente';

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
  plan: MembershipPlan | null;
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
  plan: MembershipPlan;
  inicio: string;
  vence: string;
  monto: number;
  registrado_en: string;
}

export interface Assignment {
  id: number;
  trainer_id: string;
  desde: string;
  hasta: string | null;
}

export interface Companionship {
  id: number;
  tipo: 'incluido' | 'pagado';
  inicio: string;
  termino: string;
  monto: number | null;
}

export interface StaffMember {
  id: string;
  nombre: string;
  rol: Role;
  activo: boolean;
}
