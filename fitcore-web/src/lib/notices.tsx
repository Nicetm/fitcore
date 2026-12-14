import { ZONE_LABELS, type Zone } from '@fitcore/shared/catalog';
import { describeSlots } from '@fitcore/shared/companionship';
import { money, type RenewalChannel } from '@fitcore/shared/payments';
import type { Weekday } from '@fitcore/shared/plan';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { supabase } from './supabase';

/** Cada cuánto se revisa si hay avisos nuevos mientras la web está abierta. */
const REFRESH_MS = 60_000;

interface NoticeRow {
  tipo: 'renovacion' | 'zona' | 'acompanamiento' | 'no_llego';
  cliente_id: string;
  cliente: string;
  creado_en: string;
  /** Nombre del plan pedido. */
  plan: string | null;
  medio: RenewalChannel | null;
  acompanamiento_trainer: string | null;
  zona: Zone | null;
  bloques: { dia: Weekday; hora: number }[];
  ver_ficha: boolean;
  /** Lo que pidió renovar, con los precios vigentes. */
  monto: number | null;
  /** «No llegué»: la rutina y los ejercicios en que no llegó. */
  detalle: string | null;
}

/** Aviso que un cliente dejó desde la app y espera que el personal lo atienda. */
export interface Notice {
  key: string;
  clientId: string;
  client: string;
  title: string;
  detail: string;
  createdAt: string;
  /** El trainer no puede abrir la ficha de alguien que aún no es su alumno. */
  canOpen: boolean;
  /** A dónde lleva; si no, a la ficha del cliente. */
  to?: string;
}

function toNotice(row: NoticeRow): Notice {
  const slots = describeSlots(row.bloques.map((block) => ({ day: block.dia, hour: block.hora })));
  const base = { clientId: row.cliente_id, client: row.cliente, createdAt: row.creado_en, canOpen: row.ver_ficha };
  switch (row.tipo) {
    case 'renovacion':
      // Quien transfirió se confirma desde su ficha (revisando el banco); quien viene a pagar, en la caja.
      return {
        ...base,
        key: `renovacion:${row.cliente_id}`,
        to: row.medio === 'transferencia' ? undefined : `/caja?cliente=${row.cliente_id}`,
        title: row.medio === 'transferencia' ? `Dice que transfirió ${money.format(row.monto ?? 0)}` : 'Viene a pagar al gimnasio',
        detail: [
          `Plan ${row.plan}`,
          row.acompanamiento_trainer && slots && `personal trainer con ${row.acompanamiento_trainer} (${slots})`,
          row.medio === 'transferencia' && 'revisa el banco',
        ]
          .filter(Boolean)
          .join(' · '),
      };
    case 'zona':
      return { ...base, key: `zona:${row.cliente_id}:${row.zona}`, title: 'Zona a cuidar', detail: `${ZONE_LABELS[row.zona!]} ya no le molesta` };
    case 'acompanamiento':
      return { ...base, key: `acompanamiento:${row.cliente_id}`, title: 'Reservó acompañamiento contigo', detail: `${slots} · pendiente de pago` };
    case 'no_llego':
      return { ...base, key: `no_llego:${row.cliente_id}:${row.creado_en}`, title: 'No llegó a lo programado', detail: row.detalle ?? '' };
  }
}

interface NoticesState {
  notices: Notice[];
  failed: boolean;
  /** Vuelve a leer los avisos, p. ej. después de atender uno. */
  reload: () => void;
}

const NoticesContext = createContext<NoticesState | null>(null);

/**
 * Avisos pendientes del usuario, compartidos por la campana y las páginas que los atienden.
 * Se actualizan al navegar, al volver a la pestaña, cada minuto y cuando una página atiende uno.
 */
export function NoticesProvider({ children }: { children: ReactNode }) {
  const [notices, setNotices] = useState<Notice[]>([]);
  const [failed, setFailed] = useState(false);
  const location = useLocation();

  // Si falla (p. ej. sin conexión) se mantiene la última lista y el panel lo indica, sin interrumpir con mensajes.
  const reload = useCallback(() => {
    supabase.rpc('mis_avisos').then(({ data, error }) => {
      setFailed(error !== null);
      if (!error) setNotices((data as NoticeRow[]).map(toNotice));
    });
  }, []);

  useEffect(reload, [reload, location.pathname]);

  useEffect(() => {
    const timer = window.setInterval(reload, REFRESH_MS);
    window.addEventListener('focus', reload);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', reload);
    };
  }, [reload]);

  const value = useMemo(() => ({ notices, failed, reload }), [notices, failed, reload]);
  return <NoticesContext.Provider value={value}>{children}</NoticesContext.Provider>;
}

export function useNotices(): NoticesState {
  const state = useContext(NoticesContext);
  if (!state) throw new Error('useNotices requiere NoticesProvider');
  return state;
}
