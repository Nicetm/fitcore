/**
 * El cliente paga su plan desde la app, con o sin acompañamiento personal: crea la orden con los precios
 * vigentes (y reserva los horarios elegidos) y devuelve la página de pago de Flow. La membresía y el
 * acompañamiento se registran cuando Flow confirma el pago (ver `flow-notificacion`).
 */
import { withSupabase } from 'npm:@supabase/server@1';
import { PLAN_LABELS, type MembershipPlan } from '../../../packages/shared/src/membership.ts';
import { createPayment, flowConfig } from '../_shared/flow.ts';
import { errorResponse, fromPostgres, HttpError, json, readJson } from '../_shared/http.ts';

interface Body {
  plan?: unknown;
  /** `{ trainer, bloques: [{ dia, hora }] }` si contrata acompañamiento; los valida la base de datos. */
  acompanamiento?: { trainer?: unknown; bloques?: unknown } | null;
}

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    try {
      const config = flowConfig();
      if (!config) throw new HttpError(503, 'El pago en línea aún no está habilitado. Elige transferencia o paga en el gimnasio.');

      const { plan, acompanamiento } = await readJson<Body>(req);
      if (typeof plan !== 'string' || !(plan in PLAN_LABELS)) throw new HttpError(400, 'Plan inválido.');
      if (acompanamiento && (typeof acompanamiento.trainer !== 'string' || !Array.isArray(acompanamiento.bloques))) {
        throw new HttpError(400, 'Acompañamiento inválido.');
      }

      const { data: order, error: orderError } = await ctx.supabase
        .rpc('iniciar_pago_en_linea', {
          p_plan: plan,
          p_acompanamiento_trainer: acompanamiento?.trainer ?? null,
          p_bloques: acompanamiento?.bloques ?? null,
        })
        .single<{ pago: string; monto: number; correo: string }>();
      if (orderError) throw fromPostgres(orderError);

      const planLabel = PLAN_LABELS[plan as MembershipPlan].toLowerCase();
      const payment = await createPayment(config, {
        commerceOrder: order.pago,
        subject: `FitCore · Plan ${planLabel}${acompanamiento ? ' + acompañamiento personal' : ''}`,
        amount: order.monto,
        email: order.correo,
      }).catch(async (error: unknown) => {
        // Sin orden en Flow no habrá pago: se anula para liberar los horarios reservados.
        const { error: cancelError } = await ctx.supabaseAdmin.rpc('anular_pago_sin_iniciar', { p_pago: order.pago });
        if (cancelError) console.error(cancelError);
        throw error;
      });

      const { error: tokenError } = await ctx.supabaseAdmin.rpc('asignar_token_pago', {
        p_pago: order.pago,
        p_token: payment.token,
        p_orden_flow: payment.flowOrder,
      });
      if (tokenError) throw fromPostgres(tokenError);

      return json({ url: payment.redirectUrl });
    } catch (error) {
      return errorResponse(error);
    }
  }),
};
