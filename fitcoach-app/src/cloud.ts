import { ErrorCode, FirebaseAuthentication, type User } from '@capacitor-firebase/authentication';
import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import { Capacitor } from '@capacitor/core';
import type { Preferences, Session, WeightUnit } from '@fitcore/training/domain/types';
import type { BodyCheck } from './domain/bodyChecks';
import { withReminderDefaults, type ReminderSettings } from './domain/reminders';
import type { GuideStep } from './domain/guide';
import type { LegalAcceptance } from './domain/legal';
import type { Food, FoodEntry, MealLog, SavedMeal } from './domain/meals';
import type { VoiceName } from './domain/voice';
import { migrateProfile, type StoredProfile } from './domain/profile';
import type { ActivityLog, Profile, WaterLog } from './domain/types';

/**
 * Cuenta de FitCoach en Firebase (Google o correo y clave). La app sigue guardando todo en el teléfono y
 * además copia los datos a Firestore (`users/{uid}`, `users/{uid}/sessions/{id}` y `users/{uid}/meals/{día}`), que solo puede leer y
 * escribir el mismo usuario según las reglas de seguridad del proyecto.
 */

export interface CloudUser {
  uid: string;
  email: string | null;
  name: string | null;
  /** Foto de la cuenta (la de Google); se usa mientras el usuario no elija otra. */
  photoUrl: string | null;
  /** Entra con Google; si no, con correo y clave. Define cómo se confirma quién es antes de eliminar la cuenta. */
  google: boolean;
}

/** Respaldo tal como puede venir de versiones anteriores de la app. */
type StoredCloudData = Omit<CloudData, 'profile'> & { profile: StoredProfile };

/** Lo que se respalda además de las sesiones. */
export interface CloudData {
  profile: Profile;
  water: WaterLog;
  /** Cómo fue cada día elegido en Salud; falta en los respaldos anteriores a ello. */
  activity?: ActivityLog;
  reminders: ReminderSettings;
  /** Falta en los respaldos anteriores a los controles. */
  checks?: BodyCheck[];
  /** Aceptación de términos y privacidad; falta en los respaldos anteriores a ella. */
  legal?: LegalAcceptance;
  /** Foto de perfil elegida en la app (URL de datos JPEG); falta si no eligió una. */
  avatar?: string;
  /** Pasos de la guía de primer uso hechos; falta en los respaldos anteriores a ella. */
  guide?: GuideStep[];
  /** Nombre del coach y voz elegida para el control por voz; faltan en los respaldos anteriores. */
  voiceName?: VoiceName;
  coachVoice?: string;
  /** Encender el control por voz al abrir la app; falta en los respaldos anteriores. */
  voiceAutoStart?: boolean;
  /** Alimentos creados o traídos por la persona; falta en los respaldos anteriores a las comidas. */
  foods?: Food[];
  /** Comidas guardadas para repetir; falta en los respaldos anteriores a ellas. */
  savedMeals?: SavedMeal[];
  preferences: Preferences;
  unit: WeightUnit;
  updatedAt: number;
}

export class CloudError extends Error {}

/** En el navegador no hay Firebase nativo: la cuenta solo existe en la app instalada. */
export const cloudAvailable = Capacitor.isNativePlatform();

const userReference = (uid: string) => `users/${uid}`;
const sessionsReference = (uid: string) => `users/${uid}/sessions`;
/** Un documento por día con lo comido: así el documento del usuario no crece con los meses. */
const mealsReference = (uid: string) => `users/${uid}/meals`;

/** Firestore no acepta valores `undefined`: se guardan solo los campos con valor. */
function plain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function toCloudUser(user: User | null): CloudUser {
  if (!user) throw new CloudError('No se pudo entrar. Intenta de nuevo.');
  return {
    uid: user.uid,
    email: user.email,
    name: user.displayName,
    photoUrl: user.photoUrl,
    google: user.providerData.some(({ providerId }) => providerId === 'google.com'),
  };
}

function errorCode(error: unknown): string | undefined {
  return (error as { code?: string } | null)?.code;
}

/** Cerrar la ventana de Google sin elegir cuenta no es un error. */
export function isSignInCanceled(error: unknown): boolean {
  return errorCode(error) === ErrorCode.SignInCanceled;
}

const AUTH_MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'Correo o clave incorrectos.',
  'auth/wrong-password': 'Correo o clave incorrectos.',
  'auth/user-not-found': 'No hay una cuenta con ese correo.',
  'auth/invalid-email': 'El correo no es válido.',
  'auth/email-already-in-use': 'Ya hay una cuenta con ese correo. Entra con tu clave o con Google.',
  'auth/weak-password': 'La clave es muy débil.',
  'auth/network-request-failed': 'Sin conexión. Conéctate a internet para entrar.',
  'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos y vuelve a intentar.',
  'auth/requires-recent-login': 'Por seguridad, sal y vuelve a entrar antes de eliminar tu cuenta.',
};

/** Mensaje para el usuario de un error de la cuenta (los códigos vienen de Firebase Authentication). */
export function cloudErrorMessage(error: unknown): string {
  if (error instanceof CloudError) return error.message;
  const code = errorCode(error);
  return (code && AUTH_MESSAGES[code]) ?? 'Ocurrió un error. Intenta de nuevo.';
}

export async function currentCloudUser(): Promise<CloudUser | null> {
  if (!cloudAvailable) return null;
  const { user } = await FirebaseAuthentication.getCurrentUser();
  return user && toCloudUser(user);
}

export async function signInWithGoogle(): Promise<CloudUser> {
  const { user } = await FirebaseAuthentication.signInWithGoogle();
  return toCloudUser(user);
}

export async function signInWithEmail(email: string, password: string): Promise<CloudUser> {
  const { user } = await FirebaseAuthentication.signInWithEmailAndPassword({ email, password });
  return toCloudUser(user);
}

export async function createEmailAccount(email: string, password: string): Promise<CloudUser> {
  const { user } = await FirebaseAuthentication.createUserWithEmailAndPassword({ email, password });
  return toCloudUser(user);
}

/** Correo de Firebase para elegir una clave nueva, en español. */
export async function sendPasswordReset(email: string): Promise<void> {
  await FirebaseAuthentication.setLanguageCode({ languageCode: 'es' });
  await FirebaseAuthentication.sendPasswordResetEmail({ email });
}

export async function signOutOfCloud(): Promise<void> {
  await FirebaseAuthentication.signOut();
}

/** Lo comido un día, como se guarda en la cuenta. */
interface CloudMealDay {
  entries: FoodEntry[];
}

/**
 * Lo respaldado en la cuenta: los datos (si hay), las sesiones terminadas, la más reciente sin terminar y lo comido
 * por día.
 */
export async function readCloud(uid: string): Promise<{ data: CloudData | null; sessions: Session[]; active?: Session; meals: MealLog }> {
  const [{ snapshot }, { snapshots }, mealDays] = await Promise.all([
    FirebaseFirestore.getDocument<StoredCloudData>({ reference: userReference(uid) }),
    FirebaseFirestore.getCollection<Session>({ reference: sessionsReference(uid) }),
    FirebaseFirestore.getCollection<CloudMealDay>({ reference: mealsReference(uid) }),
  ]);
  const meals: MealLog = Object.fromEntries(mealDays.snapshots.flatMap(({ id, data }) => (data ? [[id, data.entries]] : [])));
  const stored = snapshot.data;
  const all = snapshots.flatMap(({ data }) => (data ? [data] : []));
  const unfinished = all.filter((session) => session.finishedAt === undefined).sort((a, b) => b.startedAt - a.startedAt);
  return {
    data: stored && { ...stored, profile: migrateProfile(stored.profile), reminders: withReminderDefaults(stored.reminders) },
    sessions: all.filter((session) => session.finishedAt !== undefined),
    active: unfinished[0],
    meals,
  };
}

export async function writeCloudData(uid: string, data: CloudData): Promise<void> {
  await FirebaseFirestore.setDocument({ reference: userReference(uid), data: plain(data) });
}

/** Firestore acepta hasta 500 escrituras por lote. */
const BATCH_LIMIT = 500;

/** Sube sesiones, terminadas o en curso; las que ya estaban se reemplazan por la misma. */
export async function writeCloudSessions(uid: string, sessions: Session[]): Promise<void> {
  for (let start = 0; start < sessions.length; start += BATCH_LIMIT) {
    await FirebaseFirestore.writeBatch({
      operations: sessions
        .slice(start, start + BATCH_LIMIT)
        .map((session) => ({ type: 'set', reference: `${sessionsReference(uid)}/${session.id}`, data: plain(session) })),
    });
  }
}

/** Sube lo comido en cada día de `days`, reemplazando lo que había respaldado de ese día. */
export async function writeCloudMeals(uid: string, days: [day: string, entries: FoodEntry[]][]): Promise<void> {
  for (let start = 0; start < days.length; start += BATCH_LIMIT) {
    await FirebaseFirestore.writeBatch({
      operations: days
        .slice(start, start + BATCH_LIMIT)
        .map(([day, entries]) => ({ type: 'set', reference: `${mealsReference(uid)}/${day}`, data: plain({ entries }) })),
    });
  }
}

/** Saca una sesión del respaldo. */
export async function deleteCloudSession(uid: string, id: string): Promise<void> {
  await FirebaseFirestore.deleteDocument({ reference: `${sessionsReference(uid)}/${id}` });
}

/** No se pudo subir a la cuenta lo del teléfono: cerrar sesión igual lo borraría. */
export class UnsavedDataError extends CloudError {}

/** Al confirmar quién es se eligió otra cuenta: esa quedó iniciada y se cerró, así que el teléfono queda sin cuenta. */
export class OtherAccountError extends CloudError {}

/**
 * Vuelve a entrar con la misma cuenta (Google o correo y `password`): Firebase solo elimina una cuenta con un
 * ingreso reciente y no dice cuánto dura, así que se pide siempre antes de borrar nada.
 */
async function reauthenticate(user: CloudUser, password: string | undefined): Promise<void> {
  if (user.google) return ensureSameAccount(user, await signInWithGoogle());
  if (!user.email || !password) throw new CloudError('Escribe tu clave para confirmar.');
  return ensureSameAccount(user, await signInWithEmail(user.email, password));
}

async function ensureSameAccount(expected: CloudUser, signedIn: CloudUser): Promise<void> {
  if (signedIn.uid === expected.uid) return;
  await signOutOfCloud();
  throw new OtherAccountError('Elegiste otra cuenta. Entra con la que quieres eliminar y vuelve a intentarlo.');
}

/** Confirma quién es, borra todo lo respaldado y luego la cuenta misma. */
export async function deleteCloudAccount(user: CloudUser, password?: string): Promise<void> {
  await reauthenticate(user, password);
  const { uid } = user;
  const [sessions, meals] = await Promise.all([
    FirebaseFirestore.getCollection({ reference: sessionsReference(uid) }),
    FirebaseFirestore.getCollection({ reference: mealsReference(uid) }),
  ]);
  const references = [...sessions.snapshots.map(({ path }) => path), ...meals.snapshots.map(({ path }) => path), userReference(uid)];
  for (let start = 0; start < references.length; start += BATCH_LIMIT) {
    await FirebaseFirestore.writeBatch({
      operations: references.slice(start, start + BATCH_LIMIT).map((reference) => ({ type: 'delete', reference })),
    });
  }
  await FirebaseAuthentication.deleteUser();
}
