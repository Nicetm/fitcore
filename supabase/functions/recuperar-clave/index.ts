/**
 * El cliente que olvidó su clave la recupera desde la app, sin pasar por el gimnasio:
 * 1. `solicitar`: con su RUT se le envía un código de 6 dígitos a su correo registrado.
 * 2. `confirmar`: con el RUT, el código y la clave nueva se reemplaza la clave.
 * Se llama sin sesión (solo con la clave publicable de la app).
 */
import { type SupabaseContext, withSupabase } from 'npm:@supabase/server@1';
import { maskEmail } from '../../../packages/shared/src/email.ts';
import { passwordProblem } from '../../../packages/shared/src/password.ts';
import { normalizeRut } from '../../../packages/shared/src/rut.ts';
import { errorResponse, fromPostgres, HttpError, json, readJson, requireText } from '../_shared/http.ts';
import { sendMail } from '../_shared/mail.ts';

const CODE_LENGTH = 6;
const CODE_MINUTES = 15;
const MAX_ATTEMPTS = 5;
/** Espera mínima entre dos envíos al mismo cliente, para no usar la función como spam. */
const RESEND_SECONDS = 60;

interface Body {
  accion?: unknown;
  rut?: unknown;
  codigo?: unknown;
  clave?: unknown;
}

interface Client {
  id: string;
  correo: string | null;
}

type Admin = SupabaseContext['supabaseAdmin'];

const INVALID_CODE = 'El código no es válido o venció. Pide uno nuevo.';

function generateCode(): string {
  const [random] = crypto.getRandomValues(new Uint32Array(1));
  return String(random % 10 ** CODE_LENGTH).padStart(CODE_LENGTH, '0');
}

/** El código se guarda como hash: quien lea la tabla no puede usarlo. */
async function hashCode(clientId: string, code: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${clientId}:${code}`));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function findClient(admin: Admin, rutInput: unknown): Promise<Client | null> {
  const rut = normalizeRut(requireText(rutInput, 'el RUT'));
  if (!rut) throw new HttpError(400, 'RUT inválido. Revisa el dígito verificador.');
  const { data, error } = await admin.from('clientes').select('id, correo').eq('rut', rut).maybeSingle<Client>();
  if (error) throw fromPostgres(error);
  return data;
}

function recoveryMail(code: string) {
  const text = `Tu código para crear una clave nueva en FitCore es ${code}. Vence en ${CODE_MINUTES} minutos. Si no lo pediste, ignora este correo.`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:16px;color:#171717">
<p>Tu código para crear una clave nueva en <strong>FitCore</strong> es:</p>
<p style="font-size:32px;font-weight:800;letter-spacing:6px;margin:16px 0">${code}</p>
<p>Vence en ${CODE_MINUTES} minutos. Si no lo pediste, ignora este correo.</p>
</div>`;
  return { subject: `${code} es tu código de FitCore`, text, html };
}

async function request(admin: Admin, body: Body): Promise<Response> {
  const client = await findClient(admin, body.rut);
  if (!client?.correo) throw new HttpError(404, 'No tenemos un correo registrado para ese RUT. Pídele a tu trainer que lo agregue.');

  const { data: current, error: currentError } = await admin
    .from('recuperaciones_clave')
    .select('enviado_en')
    .eq('cliente_id', client.id)
    .maybeSingle<{ enviado_en: string }>();
  if (currentError) throw fromPostgres(currentError);
  if (current && Date.now() - Date.parse(current.enviado_en) < RESEND_SECONDS * 1000) {
    throw new HttpError(429, 'Ya te enviamos un código. Espera un minuto para pedir otro.');
  }

  const code = generateCode();
  const now = new Date();
  const { error: saveError } = await admin.from('recuperaciones_clave').upsert({
    cliente_id: client.id,
    codigo_hash: await hashCode(client.id, code),
    expira_en: new Date(now.getTime() + CODE_MINUTES * 60_000).toISOString(),
    intentos: 0,
    enviado_en: now.toISOString(),
  });
  if (saveError) throw fromPostgres(saveError);

  try {
    await sendMail({ to: client.correo, ...recoveryMail(code) });
  } catch (mailError) {
    // Un código que no llegó no debe bloquear el siguiente intento.
    await admin.from('recuperaciones_clave').delete().eq('cliente_id', client.id);
    console.error(mailError);
    throw new HttpError(502, 'No pudimos enviar el correo. Intenta de nuevo en unos minutos.');
  }
  return json({ destino: maskEmail(client.correo) });
}

async function confirm(admin: Admin, body: Body): Promise<Response> {
  const code = requireText(body.codigo, 'el código');
  const password = typeof body.clave === 'string' ? body.clave : '';
  const problem = passwordProblem(password);
  if (problem) throw new HttpError(400, problem);

  const client = await findClient(admin, body.rut);
  if (!client) throw new HttpError(400, INVALID_CODE);

  const { data: recovery, error: recoveryError } = await admin
    .from('recuperaciones_clave')
    .select('codigo_hash, expira_en, intentos')
    .eq('cliente_id', client.id)
    .maybeSingle<{ codigo_hash: string; expira_en: string; intentos: number }>();
  if (recoveryError) throw fromPostgres(recoveryError);
  if (!recovery || Date.parse(recovery.expira_en) < Date.now() || recovery.intentos >= MAX_ATTEMPTS) {
    throw new HttpError(400, INVALID_CODE);
  }

  if ((await hashCode(client.id, code)) !== recovery.codigo_hash) {
    const { error } = await admin.from('recuperaciones_clave').update({ intentos: recovery.intentos + 1 }).eq('cliente_id', client.id);
    if (error) throw fromPostgres(error);
    throw new HttpError(400, 'Código incorrecto. Revisa el correo e intenta de nuevo.');
  }

  const { error: authError } = await admin.auth.admin.updateUserById(client.id, { password });
  if (authError) {
    if (authError.code === 'weak_password') throw new HttpError(400, 'La clave es muy débil. Usa letras y números.');
    throw authError;
  }
  const { error: flagError } = await admin.from('perfiles').update({ debe_cambiar_clave: false }).eq('id', client.id);
  if (flagError) throw fromPostgres(flagError);
  const { error: deleteError } = await admin.from('recuperaciones_clave').delete().eq('cliente_id', client.id);
  if (deleteError) throw fromPostgres(deleteError);

  return json({ listo: true });
}

export default {
  fetch: withSupabase({ auth: 'publishable' }, async (req, ctx) => {
    try {
      const body = await readJson<Body>(req);
      if (body.accion === 'solicitar') return await request(ctx.supabaseAdmin, body);
      if (body.accion === 'confirmar') return await confirm(ctx.supabaseAdmin, body);
      throw new HttpError(400, 'Acción inválida.');
    } catch (error) {
      return errorResponse(error);
    }
  }),
};
