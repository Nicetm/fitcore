/**
 * El cliente paga su plan desde la app: crea la orden con el precio vigente y devuelve la página de pago
 * de Flow. La membresía se registra cuando Flow confirma el pago (ver `flow-notificacion`).
 */
import { withSupabase } from 'npm:@supabase/server@1';
import { PLAN_LABELS, type MembershipPlan } from '../../../packages/shared/src/membership.ts';
import { createPayment, flowConfig } from '../_shared/flow.ts';
import { errorResponse, fromPostgres, HttpError, json, readJson } from '../_shared/http.ts';

interface Body {
  plan?: unknown;
}

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    try {
      const config = flowConfig();
      if (!config) throw new HttpError(503, 'El pago en línea aún no está habilitado. Elige transferencia o paga en el gimnasio.');

      const { plan } = await readJson<Body>(req);
      if (typeof plan !== 'string' || !(plan in PLAN_LABELS)) throw new HttpError(400, 'Plan inválido.');

      const { data: order, error: orderError } = await ctx.supabase
        .rpc('iniciar_pago_en_linea', { p_plan: plan })
        .single<{ pago: string; monto: number; correo: string }>();
      if (orderError) throw fromPostgres(orderError);

      const payment = await createPayment(config, {
        commerceOrder: order.pago,
        subject: `FitCore · Plan ${PLAN_LABELS[plan as MembershipPlan].toLowerCase()}`,
        amount: order.monto,
        email: order.correo,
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
