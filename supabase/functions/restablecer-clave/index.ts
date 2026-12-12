/**
 * Clave temporal nueva para quien olvidó la suya: el admin se la da a un cliente o a alguien del personal
 * (la web no tiene «olvidé mi clave»); el trainer, a sus alumnos. Al entrar, la persona crea una propia.
 * Para los clientes es la alternativa en el gimnasio a `recuperar-clave`, que usan desde la app con su correo.
 */
import { withSupabase } from 'npm:@supabase/server@1';
import { errorResponse, fromPostgres, HttpError, json, readJson, requireText } from '../_shared/http.ts';
import { temporaryPassword } from '../_shared/password.ts';

interface Body {
  personaId?: unknown;
}

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    try {
      const body = await readJson<Body>(req);
      const personaId = requireText(body.personaId, 'la persona');

      const { data: allowed, error: permissionError } = await ctx.supabase.rpc('puede_restablecer_clave', { p_persona: personaId });
      if (permissionError) throw fromPostgres(permissionError);
      if (!allowed) throw new HttpError(403, 'No puedes restablecer la clave de esta persona.');

      const password = temporaryPassword();
      const { error: authError } = await ctx.supabaseAdmin.auth.admin.updateUserById(personaId, { password });
      if (authError) throw authError;

      const { error: flagError } = await ctx.supabaseAdmin.from('perfiles').update({ debe_cambiar_clave: true }).eq('id', personaId);
      if (flagError) throw fromPostgres(flagError);

      return json({ claveTemporal: password });
    } catch (error) {
      return errorResponse(error);
    }
  }),
};
