import type { WeeklySlot } from '@fitcore/shared/companionship';
import { formatShortDate, todayInChile } from '@fitcore/shared/membership';
import type { PaymentMethod, RenewalChannel } from '@fitcore/shared/payments';
import type { Weekday } from '@fitcore/shared/plan';
import { supabase } from './supabase';
import type { ClientRow, Product, Sale } from './types';

const clock = new Intl.DateTimeFormat('es-CL', { hour: '2-digit', minute: '2-digit' });

/** Hora de un momento visto desde el día `day` («AAAA-MM-DD»); si fue otro día antepone la fecha, como en una caja que quedó abierta desde ayer. */
export function timeOnDay(timestamp: string, day: string = todayInChile()): string {
  const date = new Date(timestamp);
  const dateInChile = todayInChile(date);
  return dateInChile === day ? clock.format(date) : `${formatShortDate(dateInChile)}, ${clock.format(date)}`;
}

/** La caja abierta (hay un solo cajón): quién la abrió y con cuánto. El efectivo esperado no llega a recepción. */
export interface Shift {
  id: number;
  abierto_por: string;
  abierto_en: string;
  fondo_inicial: number;
}

export interface CashMovement {
  id: number;
  tipo: 'ingreso' | 'retiro';
  monto: number;
  motivo: string;
  creado_en: string;
}

export interface TrainerSchedule {
  id: string;
  name: string;
  slots: (WeeklySlot & { taken: boolean })[];
}

/** Un mes de acompañamiento: desde/hasta y los horarios publicados de cada trainer, con los ya tomados marcados. */
export interface CompanionSchedule {
  start: string;
  end: string;
  trainers: TrainerSchedule[];
}

/** Lo que ve la caja de un cliente: su aviso desde la app y los horarios para el próximo mes de acompañamiento. */
export interface ClientContext {
  request?: { planId: number; planName: string; medio: RenewalChannel; trainerId: string | null; slots: WeeklySlot[]; creadaEn: string };
  companion: CompanionSchedule | undefined;
  /** Acompañamiento vigente o por empezar: para repetir el mismo trainer y horario el mes siguiente. */
  current?: { trainerId: string; slots: WeeklySlot[]; end: string };
}

/** Línea de la venta. Los precios los pone la base de datos (lista vigente); aquí solo se muestran. */
export type SaleLine =
  | { kind: 'plan'; planId: number }
  | { kind: 'acompanamiento'; trainerId: string; slots: WeeklySlot[] }
  | { kind: 'producto'; productId: number; quantity: number };

export interface SalePayment {
  forma: PaymentMethod;
  monto: number;
  /** Efectivo: lo que entregó el cliente. */
  recibido?: number;
  /** Débito o crédito: número del voucher. */
  voucher?: string;
}

export interface TransferAccount {
  banco: string;
  tipo_cuenta: string;
  numero_cuenta: string;
  titular: string;
  rut_titular: string;
  correo: string;
}

export const SALE_SELECT =
  'id, cliente_id, canal, cajero, turno_id, total, boleta, creada_en, anulada_en, motivo_anulacion, venta_items(tipo, descripcion, cantidad, monto), venta_pagos(forma, monto, recibido, voucher)';

export async function loadShift(): Promise<{ shift?: Shift; sales: Sale[]; movements: CashMovement[] }> {
  const { data, error } = await supabase.rpc('caja_abierta').maybeSingle<Shift>();
  if (error) throw error;
  if (!data) return { sales: [], movements: [] };
  const [sales, movements] = await Promise.all([
    supabase.from('ventas').select(SALE_SELECT).eq('turno_id', data.id).order('creada_en', { ascending: false }).returns<Sale[]>(),
    supabase.from('movimientos_caja').select('id, tipo, monto, motivo, creado_en').eq('turno_id', data.id).order('creado_en').returns<CashMovement[]>(),
  ]);
  const failed = sales.error ?? movements.error;
  if (failed) throw failed;
  return { shift: data, sales: sales.data ?? [], movements: movements.data ?? [] };
}

export async function loadCatalog(): Promise<{ clients: ClientRow[]; products: Product[]; transfer?: TransferAccount }> {
  const [clients, products, transfer] = await Promise.all([
    supabase.from('vista_clientes').select('*').eq('activo', true).order('nombre').returns<ClientRow[]>(),
    supabase.from('productos').select('id, nombre, codigo, precio, stock, activo').eq('activo', true).order('nombre').returns<Product[]>(),
    supabase.from('datos_transferencia').select('banco, tipo_cuenta, numero_cuenta, titular, rut_titular, correo').maybeSingle<TransferAccount>(),
  ]);
  const failed = clients.error ?? products.error ?? transfer.error;
  if (failed) throw failed;
  return { clients: clients.data ?? [], products: products.data ?? [], transfer: transfer.data ?? undefined };
}

interface ScheduleRow {
  trainer_id: string;
  trainer: string;
  dia: Weekday;
  hora: number;
  tomado: boolean;
  inicio: string;
  termino: string;
}

export async function loadClientContext(clientId: string): Promise<ClientContext> {
  const [request, schedule, booked] = await Promise.all([
    supabase
      .from('solicitudes_renovacion')
      .select('plan_id, planes_venta(nombre), medio, creada_en, acompanamiento_trainer, bloques_acompanamiento(dia, hora)')
      .eq('cliente_id', clientId)
      .is('atendida_en', null)
      .maybeSingle<{
        plan_id: number;
        planes_venta: { nombre: string };
        medio: RenewalChannel;
        creada_en: string;
        acompanamiento_trainer: string | null;
        bloques_acompanamiento: { dia: Weekday; hora: number }[];
      }>(),
    // Sin tipos generados de la base de datos: se declara la forma de las filas.
    supabase.rpc('horarios_acompanamiento_de', { p_cliente: clientId }) as PromiseLike<{ data: ScheduleRow[] | null; error: Error | null }>,
    supabase
      .from('bloques_acompanamiento')
      .select('trainer_id, dia, hora, termino, acompanamiento_id')
      .eq('cliente_id', clientId)
      .not('acompanamiento_id', 'is', null)
      .gte('termino', todayInChile())
      .order('termino', { ascending: false })
      .returns<{ trainer_id: string; dia: Weekday; hora: number; termino: string; acompanamiento_id: number }[]>(),
  ]);
  const failed = request.error ?? schedule.error ?? booked.error;
  if (failed) throw failed;

  // El acompañamiento que termina último es el que se repite el mes siguiente.
  const [latest] = booked.data ?? [];
  const latestBlocks = (booked.data ?? []).filter((block) => block.acompanamiento_id === latest?.acompanamiento_id);

  return {
    current: latest && { trainerId: latest.trainer_id, end: latest.termino, slots: latestBlocks.map((block) => ({ day: block.dia, hour: block.hora })) },
    request: request.data
      ? {
          planId: request.data.plan_id,
          planName: request.data.planes_venta.nombre,
          medio: request.data.medio,
          trainerId: request.data.acompanamiento_trainer,
          slots: request.data.bloques_acompanamiento.map((block) => ({ day: block.dia, hour: block.hora })),
          creadaEn: request.data.creada_en,
        }
      : undefined,
    companion: toSchedule(schedule.data ?? []),
  };
}

/** Agrupa por trainer las filas de `horarios_acompanamiento_de` y `horarios_alta`. Sin filas, nadie publicó horarios. */
function toSchedule(rows: ScheduleRow[]): CompanionSchedule | undefined {
  const trainers = new Map<string, TrainerSchedule>();
  for (const row of rows) {
    const trainer = trainers.get(row.trainer_id) ?? { id: row.trainer_id, name: row.trainer, slots: [] };
    trainer.slots.push({ day: row.dia, hour: row.hora, taken: row.tomado });
    trainers.set(row.trainer_id, trainer);
  }
  return rows[0] ? { start: rows[0].inicio, end: rows[0].termino, trainers: [...trainers.values()] } : undefined;
}

/** Horarios para el mes de acompañamiento incluido en una inscripción, que parte con el plan. */
export async function loadSignupSchedule(start: string): Promise<CompanionSchedule | undefined> {
  // Sin tipos generados de la base de datos: se declara la forma de las filas.
  const { data, error } = await (supabase.rpc('horarios_alta', { p_inicio: start }) as PromiseLike<{ data: ScheduleRow[] | null; error: Error | null }>);
  if (error) throw error;
  return toSchedule(data ?? []);
}

function toItem(line: SaleLine): object {
  switch (line.kind) {
    case 'plan':
      return { tipo: 'plan', plan: line.planId };
    case 'acompanamiento':
      return { tipo: 'acompanamiento', trainer: line.trainerId, bloques: line.slots.map((slot) => ({ dia: slot.day, hora: slot.hour })) };
    case 'producto':
      return { tipo: 'producto', producto: line.productId, cantidad: line.quantity };
  }
}

export async function registerSale(clientId: string | null, lines: SaleLine[], payments: SalePayment[], receipt: string): Promise<{ venta: number; vence: string | null }> {
  const { data, error } = await supabase
    .rpc('registrar_venta', { p_cliente: clientId, p_items: lines.map(toItem), p_pagos: payments, p_boleta: receipt })
    .single<{ venta: number; vence: string | null }>();
  if (error) throw error;
  return data;
}
