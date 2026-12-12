import { SALE_PLAN_SELECT, type SalePlan } from '@fitcore/shared/membership';
import { useEffect, useState } from 'react';
import { errorMessage, supabase } from './supabase';
import { useToast } from './toast';

/** Catálogo de planes, del más barato al más caro. */
export async function loadSalePlans(): Promise<SalePlan[]> {
  const { data, error } = await supabase.from('planes_venta').select(SALE_PLAN_SELECT).order('precio').order('nombre').returns<SalePlan[]>();
  if (error) throw error;
  return data ?? [];
}

/** Precio mensual del acompañamiento personal; `undefined` si aún no se publica. */
export async function loadCompanionPrice(): Promise<number | undefined> {
  const { data, error } = await supabase.from('precio_acompanamiento').select('monto').maybeSingle<{ monto: number }>();
  if (error) throw error;
  return data?.monto;
}

/** Planes a la venta, para la caja y la inscripción; `undefined` mientras cargan. */
export function usePlansForSale(): SalePlan[] | undefined {
  const [plans, setPlans] = useState<SalePlan[]>();
  const toast = useToast();
  useEffect(() => {
    loadSalePlans().then(
      (all) => setPlans(all.filter((plan) => plan.a_la_venta)),
      (caught: unknown) => toast.error(errorMessage(caught)),
    );
  }, [toast]);
  return plans;
}

export function useCompanionPrice(): number | undefined {
  const [price, setPrice] = useState<number>();
  const toast = useToast();
  useEffect(() => {
    loadCompanionPrice().then(setPrice, (caught: unknown) => toast.error(errorMessage(caught)));
  }, [toast]);
  return price;
}
