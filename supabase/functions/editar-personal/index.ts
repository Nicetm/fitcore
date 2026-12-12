/**
 * El administrador edita a una persona del personal: nombre, rol, WhatsApp y correo (su usuario para entrar).
 * Las reglas del rol las aplica `editar_personal` en la base de datos. El correo vive en la autenticación:
 * se cambia primero y, si la base rechaza el resto, se deja como estaba.
 */
import { withSupabase } from 'npm:@supabase/server@1';
import { normalizeEmail } from '../../../packages/shared/src/email.ts';
import { INVALID_PHONE_MESSAGE, normalizePhone } from '../../../packages/shared/src/phone.ts';
import { errorResponse, fromPostgres, HttpError, json, readJson, requireText } from '../_shared/http.ts';

const STAFF_ROLES = ['admin', 'recepcion', 'trainer'] as const;

interface Body {
  personaId?: unknown;
  nombre?: unknown;
  correo?: unknown;
  rol?: unknown;
  telefono?: unknown;
}

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    try {
      const body = await readJson<Body>(req);
      const personaId = requireText(body.personaId, 'la persona');
      const nombre = requireText(body.nombre, 'el nombre');
      const correo = normalizeEmail(requireText(body.correo, 'el correo'));
      if (!correo) throw new HttpError(400, 'Correo inválido.');
      if (!STAFF_ROLES.includes(body.rol as (typeof STAFF_ROLES)[number])) throw new HttpError(400, 'Rol inválido.');
      const typedPhone = typeof body.telefono === 'string' && body.telefono.trim() !== '' ? body.telefono.trim() : null;
      const telefono = typedPhone === null ? null : normalizePhone(typedPhone);
      if (telefono === undefined) throw new HttpError(400, INVALID_PHONE_MESSAGE);

      const { data: isAdmin, error: roleError } = await ctx.supabase.rpc('es_admin');
      if (roleError) throw fromPostgres(roleError);
      if (!isAdmin) throw new HttpError(403, 'Solo un administrador edita al personal.');

      const { data: found, error: findError } = await ctx.supabaseAdmin.auth.admin.getUserById(personaId);
      if (findError) throw new HttpError(404, 'La persona no existe.');
      const previousEmail = found.user.email ?? null;

      const emailChanged = previousEmail?.toLowerCase() !== correo;
      if (emailChanged) {
        const { error: emailError } = await ctx.supabaseAdmin.auth.admin.updateUserById(personaId, { email: correo, email_confirm: true });
        if (emailError) {
          if (emailError.code === 'email_exists') throw new HttpError(409, 'Ya existe una cuenta con ese correo.');
          throw emailError;
        }
      }

      const { error: editError } = await ctx.supabase.rpc('editar_personal', { p_persona: personaId, p_nombre: nombre, p_rol: body.rol, p_telefono: telefono });
      if (editError) {
        if (emailChanged && previousEmail) await ctx.supabaseAdmin.auth.admin.updateUserById(personaId, { email: previousEmail, email_confirm: true });
        throw fromPostgres(editError);
      }

      return json({ id: personaId, correo });
    } catch (error) {
      return errorResponse(error);
    }
  }),
};
