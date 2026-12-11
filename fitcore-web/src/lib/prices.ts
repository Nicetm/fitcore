import type { MembershipPlan } from '@fitcore/shared/membership';
import { useEffect, useState } from 'react';
import { errorMessage, supabase } from './supabase';
import { useToast } from './toast';

export type PlanPrices = Partial<Record<MembershipPlan, number>>;

export async function loadPlanPrices(): Promise<PlanPrices> {
  const { data, error } = await supabase.from('precios_planes').select('plan, monto').returns<{ plan: MembershipPlan; monto: number }[]>();
  if (error) throw error;
  return Object.fromEntries((data ?? []).map((row) => [row.plan, row.monto]));
}

/** Precio mensual del acompañamiento personal; `undefined` si aún no se publica. */
export async function loadCompanionPrice(): Promise<number | undefined> {
  const { data, error } = await supabase.from('precio_acompanamiento').select('monto').maybeSingle<{ monto: number }>();
  if (error) throw error;
  return data?.monto;
}

/** Precios vigentes para completar el monto al registrar un pago; vacío mientras cargan. */
export function usePlanPrices(): PlanPrices {
  const [prices, setPrices] = useState<PlanPrices>({});
  const toast = useToast();
  useEffect(() => {
    loadPlanPrices().then(setPrices, (caught: unknown) => toast.error(errorMessage(caught)));
  }, [toast]);
  return prices;
}

export function useCompanionPrice(): number | undefined {
  const [price, setPrice] = useState<number>();
  const toast = useToast();
  useEffect(() => {
    loadCompanionPrice().then(setPrice, (caught: unknown) => toast.error(errorMessage(caught)));
  }, [toast]);
  return price;
}
