/**
 * Alta de cliente desde la caja (solo recepción): es una venta del plan al precio de la lista.
 * Crea el acceso con RUT y clave temporal, y registra en una transacción el perfil, la membresía,
 * la asignación de trainer, el mes de acompañamiento incluido con sus horarios (si lo quiere) y la venta
 * en la caja abierta.
 */
import { withSupabase } from 'npm:@supabase/server@1';
import { normalizeEmail } from '../../../packages/shared/src/email.ts';
import { MANUAL_PAYMENT_METHODS, type PaymentMethod } from '../../../packages/shared/src/payments.ts';
import { INVALID_PHONE_MESSAGE, normalizePhone } from '../../../packages/shared/src/phone.ts';
import { normalizeRut, rutLoginEmail } from '../../../packages/shared/src/rut.ts';
import { errorResponse, fromPostgres, HttpError, json, readJson, requireText } from '../_shared/http.ts';
import { temporaryPassword } from '../_shared/password.ts';

const PLANS = ['mensual', 'semestral', 'anual'] as const;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

interface Body {
  rut?: unknown;
  nombre?: unknown;
  fechaNacimiento?: unknown;
  telefono?: unknown;
  correo?: unknown;
  plan?: unknown;
  inicio?: unknown;
  formaPago?: unknown;
  trainerId?: unknown;
  consentimiento?: unknown;
  /** Trainer del mes de acompañamiento incluido; nulo si el cliente no lo quiere. */
  acompanamientoTrainerId?: unknown;
  /** Horarios elegidos para ese mes: [{ dia, hora }]. Los valida la base de datos. */
  bloques?: unknown;
}

function optionalText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

function optionalDate(value: unknown, field: string): string | null {
  const text = optionalText(value);
  if (text !== null && !ISO_DATE.test(text)) throw new HttpError(400, `${field} inválida.`);
  return text;
}

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    try {
      const callerId = ctx.userClaims?.id;
      if (!callerId) throw new HttpError(401, 'Sesión inválida.');

      const body = await readJson<Body>(req);
      const rut = normalizeRut(requireText(body.rut, 'el RUT'));
      if (!rut) throw new HttpError(400, 'RUT inválido. Revisa el dígito verificador.');
      const nombre = requireText(body.nombre, 'el nombre');
      const correo = normalizeEmail(requireText(body.correo, 'el correo'));
      if (!correo) throw new HttpError(400, 'Correo inválido.');
      const telefonoIngresado = optionalText(body.telefono);
      const telefono = telefonoIngresado === null ? null : normalizePhone(telefonoIngresado);
      if (telefono === undefined) throw new HttpError(400, INVALID_PHONE_MESSAGE);
      if (!PLANS.includes(body.plan as (typeof PLANS)[number])) throw new HttpError(400, 'Plan de membresía inválido.');
      const fechaNacimiento = optionalDate(body.fechaNacimiento, 'Fecha de nacimiento');
      const inicio = optionalDate(body.inicio, 'Fecha de inicio');
      if (!inicio) throw new HttpError(400, 'Falta la fecha de inicio de la membresía.');
      if (!MANUAL_PAYMENT_METHODS.includes(body.formaPago as PaymentMethod)) throw new HttpError(400, 'Forma de pago inválida.');
      if (body.consentimiento !== true) throw new HttpError(400, 'Falta el consentimiento para el uso de datos de salud.');

      const { data: role, error: roleError } = await ctx.supabase.rpc('mi_rol');
      if (roleError) throw fromPostgres(roleError);
      if (role !== 'recepcion') throw new HttpError(403, 'Solo recepción inscribe clientes: el alta se cobra en la caja.');
      const trainerId = requireText(body.trainerId, 'el trainer');
      const companionTrainerId = optionalText(body.acompanamientoTrainerId);
      if (companionTrainerId !== null && !Array.isArray(body.bloques)) throw new HttpError(400, 'Elige los horarios del acompañamiento.');

      const password = temporaryPassword();
      const { data: created, error: authError } = await ctx.supabaseAdmin.auth.admin.createUser({
        email: rutLoginEmail(rut),
        password,
        email_confirm: true,
      });
      if (authError) {
        if (authError.code === 'email_exists') throw new HttpError(409, 'Ya existe un cliente con ese RUT.');
        throw authError;
      }

      const { error: registerError } = await ctx.supabaseAdmin.rpc('registrar_cliente', {
        p_id: created.user.id,
        p_creado_por: callerId,
        p_rut: rut,
        p_nombre: nombre,
        p_fecha_nacimiento: fechaNacimiento,
        p_telefono: telefono,
        p_correo: correo,
        p_plan: body.plan,
        p_inicio: inicio,
        p_forma_pago: body.formaPago,
        p_trainer: trainerId,
        p_consentimiento: true,
        p_trainer_acompanamiento: companionTrainerId,
        p_bloques: companionTrainerId === null ? null : body.bloques,
      });
      if (registerError) {
        // Sin perfil el acceso queda huérfano: se elimina para poder reintentar el alta.
        await ctx.supabaseAdmin.auth.admin.deleteUser(created.user.id);
        throw fromPostgres(registerError);
      }

      return json({ id: created.user.id, rut, claveTemporal: password }, 201);
    } catch (error) {
      return errorResponse(error);
    }
  }),
};
