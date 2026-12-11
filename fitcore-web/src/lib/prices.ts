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

/** Precios vigentes para completar el monto al registrar un pago; vacío mientras cargan. */
export function usePlanPrices(): PlanPrices {
  const [prices, setPrices] = useState<PlanPrices>({});
  const toast = useToast();
  useEffect(() => {
    loadPlanPrices().then(setPrices, (caught: unknown) => toast.error(errorMessage(caught)));
  }, [toast]);
  return prices;
}
