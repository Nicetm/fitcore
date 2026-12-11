import { ZONE_LABELS, type Zone } from '@fitcore/shared/catalog';
import { describeSlots } from '@fitcore/shared/companionship';
import { PLAN_LABELS, type MembershipPlan } from '@fitcore/shared/membership';
import { RENEWAL_CHANNEL_LABELS, type RenewalChannel } from '@fitcore/shared/payments';
import type { Weekday } from '@fitcore/shared/plan';
import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { supabase } from './supabase';

/** Cada cuánto se revisa si hay avisos nuevos mientras la web está abierta. */
const REFRESH_MS = 60_000;

interface NoticeRow {
  tipo: 'renovacion' | 'zona' | 'acompanamiento';
  cliente_id: string;
  cliente: string;
  creado_en: string;
  plan: MembershipPlan | null;
  medio: RenewalChannel | null;
  acompanamiento_trainer: string | null;
  zona: Zone | null;
  bloques: { dia: Weekday; hora: number }[];
  ver_ficha: boolean;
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
}

function toNotice(row: NoticeRow): Notice {
  const slots = describeSlots(row.bloques.map((block) => ({ day: block.dia, hour: block.hora })));
  const base = { clientId: row.cliente_id, client: row.cliente, createdAt: row.creado_en, canOpen: row.ver_ficha };
  switch (row.tipo) {
    case 'renovacion':
      return {
        ...base,
        key: `renovacion:${row.cliente_id}`,
        title: 'Quiere renovar',
        detail: [
          `Plan ${PLAN_LABELS[row.plan!].toLowerCase()} · ${RENEWAL_CHANNEL_LABELS[row.medio!].toLowerCase()}`,
          row.acompanamiento_trainer && `con acompañamiento de ${row.acompanamiento_trainer}${slots ? ` (${slots})` : ''}`,
        ]
          .filter(Boolean)
          .join(', '),
      };
    case 'zona':
      return { ...base, key: `zona:${row.cliente_id}:${row.zona}`, title: 'Zona a cuidar', detail: `${ZONE_LABELS[row.zona!]} ya no le molesta` };
    case 'acompanamiento':
      return { ...base, key: `acompanamiento:${row.cliente_id}`, title: 'Reservó acompañamiento contigo', detail: `${slots} · pendiente de pago` };
  }
}

/** Avisos pendientes del usuario: se actualizan al navegar, al volver a la pestaña y cada minuto. */
export function useNotices(): { notices: Notice[]; failed: boolean; reload: () => void } {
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

  return { notices, failed, reload };
}
