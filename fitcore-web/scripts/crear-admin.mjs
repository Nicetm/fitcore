/**
 * Crea el primer administrador del gimnasio (los demás se crean desde la web).
 * Uso: npm run crear-admin -- <correo> "<nombre>"
 * Lee VITE_SUPABASE_URL y SUPABASE_SECRET_KEY de .env.local. Imprime una clave temporal.
 */
import { randomInt } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const [email, name] = process.argv.slice(2);
if (!email || !name) {
  console.error('Uso: npm run crear-admin -- <correo> "<nombre>"');
  process.exit(1);
}

const url = process.env.VITE_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
if (!url || !secretKey) {
  console.error('Faltan VITE_SUPABASE_URL o SUPABASE_SECRET_KEY en .env.local');
  process.exit(1);
}

const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
const password = `a2${Array.from({ length: 10 }, () => alphabet[randomInt(alphabet.length)]).join('')}`;

const admin = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
const { data, error } = await admin.auth.admin.createUser({ email: email.toLowerCase(), password, email_confirm: true });
if (error) {
  console.error(`No se pudo crear el usuario: ${error.message}`);
  process.exit(1);
}

const { error: profileError } = await admin.from('perfiles').insert({ id: data.user.id, rol: 'admin', nombre: name });
if (profileError) {
  await admin.auth.admin.deleteUser(data.user.id);
  console.error(`No se pudo crear el perfil: ${profileError.message}`);
  process.exit(1);
}

console.log(`Administrador creado: ${email}`);
console.log(`Clave temporal: ${password} (se pide cambiarla al entrar)`);
