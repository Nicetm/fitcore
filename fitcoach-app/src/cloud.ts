import { ErrorCode, FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import { Capacitor } from '@capacitor/core';
import type { Preferences, Session, WeightUnit } from '@fitcore/training/domain/types';
import type { ReminderSettings } from './domain/reminders';
import type { Profile, WaterLog } from './domain/types';

/**
 * Respaldo opcional en Firebase con la cuenta de Google. La app sigue guardando todo en el teléfono; con la
 * sesión de Google iniciada, además copia los datos a Firestore (`users/{uid}` y `users/{uid}/sessions/{id}`),
 * que solo puede leer y escribir el mismo usuario según las reglas de seguridad del proyecto.
 */

export interface CloudUser {
  uid: string;
  email: string | null;
  name: string | null;
}

/** Lo que se respalda además de las sesiones. */
export interface CloudData {
  profile: Profile;
  water: WaterLog;
  reminders: ReminderSettings;
  preferences: Preferences;
  unit: WeightUnit;
  updatedAt: number;
}

export class CloudError extends Error {}

/** En el navegador no hay Firebase nativo: el respaldo solo existe en la app instalada. */
export const cloudAvailable = Capacitor.isNativePlatform();

const userReference = (uid: string) => `users/${uid}`;
const sessionsReference = (uid: string) => `users/${uid}/sessions`;

/** Firestore no acepta valores `undefined`: se guardan solo los campos con valor. */
function plain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function toCloudUser(user: { uid: string; email: string | null; displayName: string | null } | null): CloudUser | null {
  return user && { uid: user.uid, email: user.email, name: user.displayName };
}

export async function currentCloudUser(): Promise<CloudUser | null> {
  if (!cloudAvailable) return null;
  const { user } = await FirebaseAuthentication.getCurrentUser();
  return toCloudUser(user);
}

export async function signInToCloud(): Promise<CloudUser> {
  const { user } = await FirebaseAuthentication.signInWithGoogle();
  const signedIn = toCloudUser(user);
  if (!signedIn) throw new CloudError('No se pudo entrar con Google.');
  return signedIn;
}

export function isSignInCanceled(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === ErrorCode.SignInCanceled;
}

export async function signOutOfCloud(): Promise<void> {
  await FirebaseAuthentication.signOut();
}

/** Lo respaldado en la cuenta: los datos (si hay) y todas las sesiones. */
export async function readCloud(uid: string): Promise<{ data: CloudData | null; sessions: Session[] }> {
  const [{ snapshot }, { snapshots }] = await Promise.all([
    FirebaseFirestore.getDocument<CloudData>({ reference: userReference(uid) }),
    FirebaseFirestore.getCollection<Session>({ reference: sessionsReference(uid) }),
  ]);
  return { data: snapshot.data, sessions: snapshots.flatMap(({ data }) => (data ? [data] : [])) };
}

export async function writeCloudData(uid: string, data: CloudData): Promise<void> {
  await FirebaseFirestore.setDocument({ reference: userReference(uid), data: plain(data) });
}

/** Firestore acepta hasta 500 escrituras por lote. */
const BATCH_LIMIT = 500;

/** Sube sesiones terminadas; las que ya estaban se reemplazan por la misma. */
export async function writeCloudSessions(uid: string, sessions: Session[]): Promise<void> {
  for (let start = 0; start < sessions.length; start += BATCH_LIMIT) {
    await FirebaseFirestore.writeBatch({
      operations: sessions
        .slice(start, start + BATCH_LIMIT)
        .map((session) => ({ type: 'set', reference: `${sessionsReference(uid)}/${session.id}`, data: plain(session) })),
    });
  }
}
