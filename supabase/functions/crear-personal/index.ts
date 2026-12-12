/** Alta de personal del gimnasio (administrador, recepción o trainer) con correo y clave temporal. Solo admin. */
import { withSupabase } from 'npm:@supabase/server@1';
import { errorResponse, fromPostgres, HttpError, json, readJson, requireText } from '../_shared/http.ts';
import { temporaryPassword } from '../_shared/password.ts';

const STAFF_ROLES = ['admin', 'recepcion', 'trainer'] as const;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface Body {
  nombre?: unknown;
  correo?: unknown;
  rol?: unknown;
}

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    try {
      const callerId = ctx.userClaims?.id;
      if (!callerId) throw new HttpError(401, 'Sesión inválida.');

      const body = await readJson<Body>(req);
      const nombre = requireText(body.nombre, 'el nombre');
      const correo = requireText(body.correo, 'el correo').toLowerCase();
      if (!EMAIL.test(correo)) throw new HttpError(400, 'Correo inválido.');
      if (!STAFF_ROLES.includes(body.rol as (typeof STAFF_ROLES)[number])) throw new HttpError(400, 'Rol inválido.');

      const { data: isAdmin, error: roleError } = await ctx.supabase.rpc('es_admin');
      if (roleError) throw fromPostgres(roleError);
      if (!isAdmin) throw new HttpError(403, 'Solo un administrador puede crear personal.');

      const password = temporaryPassword();
      const { data: created, error: authError } = await ctx.supabaseAdmin.auth.admin.createUser({
        email: correo,
        password,
        email_confirm: true,
      });
      if (authError) {
        if (authError.code === 'email_exists') throw new HttpError(409, 'Ya existe una cuenta con ese correo.');
        throw authError;
      }

      const { error: registerError } = await ctx.supabaseAdmin.rpc('registrar_personal', {
        p_id: created.user.id,
        p_creado_por: callerId,
        p_nombre: nombre,
        p_rol: body.rol,
      });
      if (registerError) {
        await ctx.supabaseAdmin.auth.admin.deleteUser(created.user.id);
        throw fromPostgres(registerError);
      }

      return json({ id: created.user.id, correo, claveTemporal: password }, 201);
    } catch (error) {
      return errorResponse(error);
    }
  }),
};
