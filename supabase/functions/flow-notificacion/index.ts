/**
 * Flow avisa aquí el resultado de un pago, por dos vías (POST con `token`):
 * - Confirmación servidor a servidor (`urlConfirmation`): se responde 200.
 * - Retorno del navegador del cliente (`urlReturn`, con `?retorno=1`): se le lleva a la página de resultado.
 * Solo se confía en el token: el estado se consulta a Flow con una llamada firmada.
 * Se llama sin sesión, así que se despliega con verify_jwt = false.
 */
import { withSupabase } from 'npm:@supabase/server@1';
import { flowConfig, getPaymentStatus } from '../_shared/flow.ts';
import { errorResponse, fromPostgres, HttpError } from '../_shared/http.ts';

async function readToken(req: Request): Promise<string> {
  const form = await req.formData().catch(() => null);
  const token = form?.get('token');
  if (typeof token !== 'string' || token === '') throw new HttpError(400, 'Falta el token.');
  return token;
}

export default {
  fetch: withSupabase({ auth: 'none' }, async (req, ctx) => {
    const isReturn = new URL(req.url).searchParams.has('retorno');
    const config = flowConfig();
    try {
      if (!config) throw new HttpError(503, 'Pago en línea no habilitado.');
      if (req.method !== 'POST') throw new HttpError(405, 'Método no permitido.');

      const token = await readToken(req);
      const status = await getPaymentStatus(config, token);
      const { data: state, error } = await ctx.supabaseAdmin.rpc('confirmar_pago_en_linea', {
        p_token: token,
        p_estado_flow: status.status,
        p_monto: status.amount,
      });
      if (error) throw fromPostgres(error);

      if (isReturn) return Response.redirect(`${config.webUrl}/pago?estado=${state as string}`, 303);
      return new Response('ok');
    } catch (error) {
      if (isReturn && config) return Response.redirect(`${config.webUrl}/pago?estado=error`, 303);
      return errorResponse(error);
    }
  }),
};
