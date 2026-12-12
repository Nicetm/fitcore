/**
 * Cambio de RUT: lo pide el propio cliente (app), recepción o su trainer (web).
 * El RUT es el usuario de acceso, así que se cambian juntos el registro del cliente y el acceso.
 * Los permisos, el formato y que no esté repetido los valida `cambiar_rut` en la base de datos.
 */
import { withSupabase } from 'npm:@supabase/server@1';
import { normalizeRut, rutLoginEmail } from '../../../packages/shared/src/rut.ts';
import { errorResponse, fromPostgres, HttpError, json, readJson, requireText } from '../_shared/http.ts';

interface Body {
  clienteId?: unknown;
  rut?: unknown;
}

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    try {
      const callerId = ctx.userClaims?.id;
      if (!callerId) throw new HttpError(401, 'Sesión inválida.');

      const body = await readJson<Body>(req);
      const clienteId = requireText(body.clienteId, 'el cliente');
      const rut = normalizeRut(requireText(body.rut, 'el RUT'));
      if (!rut) throw new HttpError(400, 'RUT inválido. Revisa el dígito verificador.');

      const { data: current, error: currentError } = await ctx.supabaseAdmin.from('clientes').select('rut').eq('id', clienteId).maybeSingle<{ rut: string }>();
      if (currentError) throw fromPostgres(currentError);
      if (!current) throw new HttpError(404, 'Cliente no encontrado.');
      if (current.rut === rut) return json({ rut });

      const { error: changeError } = await ctx.supabaseAdmin.rpc('cambiar_rut', { p_cliente: clienteId, p_solicitante: callerId, p_rut: rut });
      if (changeError) throw fromPostgres(changeError);

      const { error: authError } = await ctx.supabaseAdmin.auth.admin.updateUserById(clienteId, { email: rutLoginEmail(rut), email_confirm: true });
      if (authError) {
        // Sin el acceso actualizado el cliente no podría entrar con ninguno de los dos RUT: se deshace.
        await ctx.supabaseAdmin.rpc('cambiar_rut', { p_cliente: clienteId, p_solicitante: callerId, p_rut: current.rut });
        if (authError.code === 'email_exists') throw new HttpError(409, 'Ya existe un cliente con ese RUT.');
        throw authError;
      }

      return json({ rut });
    } catch (error) {
      return errorResponse(error);
    }
  }),
};
