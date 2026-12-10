/**
 * Envío de correos. El transporte se elige por configuración explícita:
 * - Producción: `RESEND_API_KEY` (API de Resend).
 * - Desarrollo local: `MAILPIT_URL` (buzón de prueba de Supabase; los correos se ven en su web).
 * `MAIL_FROM` es el remitente, p. ej. «FitCore <no-responder@tu-dominio.cl>».
 */

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

function requireEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Falta la variable ${name} para enviar correos.`);
  return value;
}

/** «FitCore <no-responder@x.cl>» → nombre y dirección. */
function parseSender(sender: string): { name: string; email: string } {
  const match = /^(.*)<([^>]+)>$/.exec(sender.trim());
  return match ? { name: match[1].trim(), email: match[2].trim() } : { name: '', email: sender.trim() };
}

async function ensureOk(response: Response, provider: string): Promise<void> {
  if (response.ok) return;
  throw new Error(`${provider} rechazó el correo (${response.status}): ${await response.text()}`);
}

export async function sendMail(mail: Mail): Promise<void> {
  const from = requireEnv('MAIL_FROM');
  const resendKey = Deno.env.get('RESEND_API_KEY');
  const mailpitUrl = Deno.env.get('MAILPIT_URL');

  if (resendKey) {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html }),
    });
    return ensureOk(response, 'Resend');
  }

  if (mailpitUrl) {
    const sender = parseSender(from);
    const response = await fetch(`${mailpitUrl.replace(/\/$/, '')}/api/v1/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        From: { Email: sender.email, Name: sender.name },
        To: [{ Email: mail.to }],
        Subject: mail.subject,
        Text: mail.text,
        HTML: mail.html,
      }),
    });
    return ensureOk(response, 'Mailpit');
  }

  throw new Error('Correo no configurado: define RESEND_API_KEY (producción) o MAILPIT_URL (desarrollo local).');
}
