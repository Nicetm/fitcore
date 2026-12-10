/**
 * Clave temporal nueva para un cliente que olvidó la suya (admin o su trainer vigente).
 * Es la alternativa en el gimnasio a `recuperar-clave`, que el cliente usa solo desde la app con su correo.
 */
import { withSupabase } from 'npm:@supabase/server@1';
import { errorResponse, fromPostgres, HttpError, json, readJson, requireText } from '../_shared/http.ts';
import { temporaryPassword } from '../_shared/password.ts';

interface Body {
  clienteId?: unknown;
}

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    try {
      const body = await readJson<Body>(req);
      const clienteId = requireText(body.clienteId, 'el cliente');

      const { data: allowed, error: permissionError } = await ctx.supabase.rpc('puede_gestionar', { cliente: clienteId });
      if (permissionError) throw fromPostgres(permissionError);
      if (!allowed) throw new HttpError(403, 'Solo el administrador o el trainer del cliente pueden restablecer su clave.');

      const { data: client, error: clientError } = await ctx.supabaseAdmin.from('clientes').select('id').eq('id', clienteId).maybeSingle();
      if (clientError) throw fromPostgres(clientError);
      if (!client) throw new HttpError(404, 'Cliente no encontrado.');

      const password = temporaryPassword();
      const { error: authError } = await ctx.supabaseAdmin.auth.admin.updateUserById(clienteId, { password });
      if (authError) throw authError;

      const { error: flagError } = await ctx.supabaseAdmin.from('perfiles').update({ debe_cambiar_clave: true }).eq('id', clienteId);
      if (flagError) throw fromPostgres(flagError);

      return json({ claveTemporal: password });
    } catch (error) {
      return errorResponse(error);
    }
  }),
};
