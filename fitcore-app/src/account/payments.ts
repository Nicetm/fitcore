import type { MembershipPlan } from '@fitcore/shared/membership';
import type { RenewalChannel } from '@fitcore/shared/payments';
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
  plan: MembershipPlan;
  channel: RenewalChannel;
  createdAt: string;
}

export interface RenewalOptions {
  prices: Partial<Record<MembershipPlan, number>>;
  /** `undefined` si el gimnasio aún no registra su cuenta. */
  transfer?: TransferData;
  request?: RenewalRequest;
}

interface TransferRow {
  banco: string;
  tipo_cuenta: string;
  numero_cuenta: string;
  titular: string;
  rut_titular: string;
  correo: string;
}

export async function loadRenewalOptions(clientId: string): Promise<RenewalOptions> {
  const [prices, transfer, request] = await Promise.all([
    supabase.from('precios_planes').select('plan, monto').returns<{ plan: MembershipPlan; monto: number }[]>(),
    supabase.from('datos_transferencia').select('banco, tipo_cuenta, numero_cuenta, titular, rut_titular, correo').maybeSingle<TransferRow>(),
    supabase
      .from('solicitudes_renovacion')
      .select('plan, medio, creada_en')
      .eq('cliente_id', clientId)
      .is('atendida_en', null)
      .maybeSingle<{ plan: MembershipPlan; medio: RenewalChannel; creada_en: string }>(),
  ]);
  if (prices.error || transfer.error || request.error) throw new AccountError('No se pudieron cargar los planes. Revisa tu conexión.');
  return {
    prices: Object.fromEntries((prices.data ?? []).map((row) => [row.plan, row.monto])),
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
    request: request.data ? { plan: request.data.plan, channel: request.data.medio, createdAt: request.data.creada_en } : undefined,
  };
}

/** Avisa al gimnasio que renovará pagando por transferencia o en recepción. */
export async function requestRenewal(plan: MembershipPlan, channel: RenewalChannel): Promise<void> {
  const { error } = await supabase.rpc('solicitar_renovacion', { p_plan: plan, p_medio: channel });
  if (error) throw new AccountError('No se pudo enviar el aviso. Revisa tu conexión e intenta de nuevo.');
}

/** Crea la orden de pago en línea y devuelve la página de pago de Flow. */
export async function startOnlinePayment(plan: MembershipPlan): Promise<string> {
  const { url } = await callFunction<{ url: string }>('pagar-membresia', { plan });
  return url;
}
