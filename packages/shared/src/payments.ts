/** Formas de pago de las membresías y cómo avisa el cliente desde la app que va a renovar. */

export type PaymentMethod = 'efectivo' | 'transferencia' | 'debito' | 'credito' | 'en_linea';

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
  debito: 'Débito',
  credito: 'Crédito',
  en_linea: 'Pago en línea',
};

/** Las que registra el personal en el gimnasio; el pago en línea se registra solo al confirmarse. */
export const MANUAL_PAYMENT_METHODS: PaymentMethod[] = ['efectivo', 'transferencia', 'debito', 'credito'];

/** Solicitud de renovación desde la app para pagar fuera de línea. */
export type RenewalChannel = 'transferencia' | 'en_gimnasio';

export const RENEWAL_CHANNEL_LABELS: Record<RenewalChannel, string> = {
  transferencia: 'Transferencia',
  en_gimnasio: 'En el gimnasio',
};

export const money = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 });
