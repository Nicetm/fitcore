import type { WeeklySlot } from '@fitcore/shared/companionship';
import { SALE_PLAN_SELECT, type SalePlan } from '@fitcore/shared/membership';
import type { RenewalChannel } from '@fitcore/shared/payments';
import type { Weekday } from '@fitcore/shared/plan';
import { AccountError, callFunction, supabase } from './account';

export interface TransferData {
  bank: string;
  accountType: string;
  accountNumber: string;
  holder: string;
  holderRut: string;
  email: string;
}

/** Aviso abierto del cliente de que renovará pagando fuera de línea. */
export interface RenewalRequest {
  /** Nombre del plan pedido. */
  planName: string;
  channel: RenewalChannel;
  createdAt: string;
  withCompanion: boolean;
}

export interface CompanionTrainer {
  id: string;
  name: string;
  /** Bloques publicados; `taken` si ya los tomó otro alumno para ese mes. */
  slots: (WeeklySlot & { taken: boolean })[];
}

/** Acompañamiento personal en el gimnasio que se puede contratar al renovar. */
export interface CompanionOptions {
  price: number;
  /** Mes que cubriría: parte hoy o al terminar el acompañamiento actual. */
  start: string;
  end: string;
  trainers: CompanionTrainer[];
}

/** Trainer y bloques semanales elegidos (uno por día como máximo). */
export interface CompanionChoice {
  trainerId: string;
  slots: WeeklySlot[];
}

export interface RenewalOptions {
  /** Planes a la venta, del más barato al más caro. */
  plans: SalePlan[];
  /** `undefined` si el gimnasio aún no registra su cuenta. */
  transfer?: TransferData;
  request?: RenewalRequest;
  /** `undefined` si el gimnasio no publica precio o ningún trainer publica horarios. */
  companion?: CompanionOptions;
}

interface TransferRow {
  banco: string;
  tipo_cuenta: string;
  numero_cuenta: string;
  titular: string;
  rut_titular: string;
  correo: string;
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

function companionOptions(price: number | undefined, rows: ScheduleRow[]): CompanionOptions | undefined {
  const [first] = rows;
  if (price === undefined || !first) return undefined;
  const trainers = new Map<string, CompanionTrainer>();
  for (const row of rows) {
    const trainer = trainers.get(row.trainer_id) ?? { id: row.trainer_id, name: row.trainer, slots: [] };
    trainer.slots.push({ day: row.dia, hour: row.hora, taken: row.tomado });
    trainers.set(row.trainer_id, trainer);
  }
  return { price, start: first.inicio, end: first.termino, trainers: [...trainers.values()] };
}

export async function loadRenewalOptions(clientId: string): Promise<RenewalOptions> {
  const [plans, transfer, request, companionPrice, schedule] = await Promise.all([
    supabase.from('planes_venta').select(SALE_PLAN_SELECT).eq('a_la_venta', true).order('precio').order('nombre').returns<SalePlan[]>(),
    supabase.from('datos_transferencia').select('banco, tipo_cuenta, numero_cuenta, titular, rut_titular, correo').maybeSingle<TransferRow>(),
    supabase
      .from('solicitudes_renovacion')
      .select('planes_venta(nombre), medio, creada_en, acompanamiento_trainer')
      .eq('cliente_id', clientId)
      .is('atendida_en', null)
      .maybeSingle<{ planes_venta: { nombre: string }; medio: RenewalChannel; creada_en: string; acompanamiento_trainer: string | null }>(),
    supabase.from('precio_acompanamiento').select('monto').maybeSingle<{ monto: number }>(),
    // El cliente no tiene tipos generados de la base de datos: se declara la forma de las filas.
    supabase.rpc('horarios_acompanamiento') as PromiseLike<{ data: ScheduleRow[] | null; error: unknown }>,
  ]);
  if (plans.error || transfer.error || request.error || companionPrice.error || schedule.error) {
    throw new AccountError('No se pudieron cargar los planes. Revisa tu conexión.');
  }
  return {
    plans: plans.data ?? [],
    transfer: transfer.data
      ? {
          bank: transfer.data.banco,
          accountType: transfer.data.tipo_cuenta,
          accountNumber: transfer.data.numero_cuenta,
          holder: transfer.data.titular,
          holderRut: transfer.data.rut_titular,
          email: transfer.data.correo,
        }
      : undefined,
    request: request.data
      ? { planName: request.data.planes_venta.nombre, channel: request.data.medio, createdAt: request.data.creada_en, withCompanion: request.data.acompanamiento_trainer !== null }
      : undefined,
    companion: companionOptions(companionPrice.data?.monto, schedule.data ?? []),
  };
}

const toBlocks = (slots: WeeklySlot[]) => slots.map((slot) => ({ dia: slot.day, hora: slot.hour }));

/** Avisa al gimnasio que renovará pagando por transferencia o en recepción, con o sin acompañamiento. */
export async function requestRenewal(planId: number, channel: RenewalChannel, companion?: CompanionChoice): Promise<void> {
  const { error } = await supabase.rpc('solicitar_renovacion', {
    p_plan: planId,
    p_medio: channel,
    p_acompanamiento_trainer: companion?.trainerId ?? null,
    p_bloques: companion ? toBlocks(companion.slots) : null,
  });
  // 22023: regla del gimnasio (p. ej. el horario ya lo tomó otro alumno), con el mensaje para el cliente.
  if (error) throw new AccountError(error.code === '22023' ? error.message : 'No se pudo enviar el aviso. Revisa tu conexión e intenta de nuevo.');
}

/** Crea la orden de pago en línea y devuelve la página de pago de Flow. */
export async function startOnlinePayment(planId: number, companion?: CompanionChoice): Promise<string> {
  const { url } = await callFunction<{ url: string }>('pagar-membresia', {
    planId,
    acompanamiento: companion ? { trainer: companion.trainerId, bloques: toBlocks(companion.slots) } : null,
  });
  return url;
}
