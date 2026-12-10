/**
 * Avisa al cliente en su teléfono que el trainer actualizó su plan.
 * Lo llama la web después de «Guardar y avisar al cliente»; solo el admin o el trainer vigente.
 */
import { withSupabase } from 'npm:@supabase/server@1';
import { sendPush } from '../_shared/fcm.ts';
import { errorResponse, fromPostgres, HttpError, json, readJson, requireText } from '../_shared/http.ts';

const PLACES = { gimnasio: 'gimnasio', casa: 'casa' } as const;
const MAX_BODY_LENGTH = 180;

interface Body {
  clienteId?: unknown;
  lugar?: unknown;
  resumen?: unknown;
}

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    try {
      const body = await readJson<Body>(req);
      const clienteId = requireText(body.clienteId, 'el cliente');
      const lugar = PLACES[body.lugar as keyof typeof PLACES];
      if (!lugar) throw new HttpError(400, 'Lugar inválido.');
      const resumen = requireText(body.resumen, 'el resumen').slice(0, MAX_BODY_LENGTH);

      const { data: allowed, error: permissionError } = await ctx.supabase.rpc('puede_gestionar', { cliente: clienteId });
      if (permissionError) throw fromPostgres(permissionError);
      if (!allowed) throw new HttpError(403, 'Solo el administrador o el trainer del cliente pueden avisarle.');

      const { data: devices, error: devicesError } = await ctx.supabaseAdmin.from('dispositivos').select('token').eq('cliente_id', clienteId);
      if (devicesError) throw fromPostgres(devicesError);

      const result = await sendPush(
        devices.map((device) => device.token),
        { title: `Tu trainer actualizó tu plan de ${lugar}`, body: resumen, data: { tipo: 'plan', lugar } },
      );
      if (result.invalidTokens.length > 0) await ctx.supabaseAdmin.from('dispositivos').delete().in('token', result.invalidTokens);

      return json({ enviados: result.sent, dispositivos: devices.length });
    } catch (error) {
      return errorResponse(error);
    }
  }),
};
