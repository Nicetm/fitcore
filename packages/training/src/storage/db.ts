import { migratePreferences, migrateSession, type StoredSession } from '../domain/migration';
import type { Preferences, Session, WeightUnit } from '../domain/types';

const DB_NAME = 'fitcore';
/** v4: los cambios de esquema se migran al leer; las actualizaciones ya no borran datos. */
const DB_VERSION = 4;
const STATE_STORE = 'state';
const HISTORY_STORE = 'history';
const ACTIVE_SESSION_KEY = 'activeSession';
const WEIGHT_UNIT_KEY = 'weightUnit';
/** Se mantiene la clave histórica para migrar las preferencias de versiones anteriores. */
const PREFERENCES_KEY = 'profile';

let databasePromise: Promise<IDBDatabase> | undefined;

function openDatabase(): Promise<IDBDatabase> {
  databasePromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STATE_STORE)) database.createObjectStore(STATE_STORE);
      if (!database.objectStoreNames.contains(HISTORY_STORE)) database.createObjectStore(HISTORY_STORE, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return databasePromise;
}

async function runTransaction<T>(
  storeNames: string[],
  mode: IDBTransactionMode,
  operation: (transaction: IDBTransaction) => IDBRequest<T>,
): Promise<T> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeNames, mode);
    const request = operation(transaction);
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

export async function loadActiveSession(): Promise<Session | undefined> {
  const stored = await runTransaction<StoredSession | undefined>([STATE_STORE], 'readonly', (tx) =>
    tx.objectStore(STATE_STORE).get(ACTIVE_SESSION_KEY),
  );
  if (!stored) return undefined;
  const session = migrateSession(stored);
  return session.exercises.length > 0 ? session : undefined;
}

export async function saveActiveSession(session: Session): Promise<void> {
  await runTransaction([STATE_STORE], 'readwrite', (tx) => tx.objectStore(STATE_STORE).put(session, ACTIVE_SESSION_KEY));
}

export async function clearActiveSession(): Promise<void> {
  await runTransaction([STATE_STORE], 'readwrite', (tx) => tx.objectStore(STATE_STORE).delete(ACTIVE_SESSION_KEY));
}

/** Historial en orden cronológico (más antigua primero). */
export async function loadHistory(): Promise<Session[]> {
  const sessions = await runTransaction<StoredSession[]>([HISTORY_STORE], 'readonly', (tx) =>
    tx.objectStore(HISTORY_STORE).getAll(),
  );
  return sessions.map(migrateSession).sort((a, b) => a.startedAt - b.startedAt);
}

/** Agrega o reemplaza sesiones terminadas en el historial (por ejemplo, las que vienen de un respaldo). */
export async function saveHistory(sessions: Session[]): Promise<void> {
  if (sessions.length === 0) return;
  await runTransaction([HISTORY_STORE], 'readwrite', (tx) => {
    const store = tx.objectStore(HISTORY_STORE);
    sessions.slice(0, -1).forEach((session) => store.put(session));
    return store.put(sessions[sessions.length - 1]);
  });
}

/** Lo contrario de `archiveSession`: saca la sesión del historial y la vuelve a dejar como la activa. */
export async function unarchiveSession(session: Session): Promise<void> {
  await runTransaction([STATE_STORE, HISTORY_STORE], 'readwrite', (tx) => {
    tx.objectStore(HISTORY_STORE).delete(session.id);
    return tx.objectStore(STATE_STORE).put(session, ACTIVE_SESSION_KEY);
  });
}

/** Mueve la sesión finalizada al historial y libera la sesión activa en una sola transacción. */
export async function archiveSession(session: Session): Promise<void> {
  await runTransaction([STATE_STORE, HISTORY_STORE], 'readwrite', (tx) => {
    tx.objectStore(HISTORY_STORE).put(session);
    return tx.objectStore(STATE_STORE).delete(ACTIVE_SESSION_KEY);
  });
}

export function loadWeightUnit(): Promise<WeightUnit | undefined> {
  return runTransaction([STATE_STORE], 'readonly', (tx) => tx.objectStore(STATE_STORE).get(WEIGHT_UNIT_KEY));
}

export async function saveWeightUnit(unit: WeightUnit): Promise<void> {
  await runTransaction([STATE_STORE], 'readwrite', (tx) => tx.objectStore(STATE_STORE).put(unit, WEIGHT_UNIT_KEY));
}

export async function loadPreferences(): Promise<Preferences | undefined> {
  return migratePreferences(await runTransaction([STATE_STORE], 'readonly', (tx) => tx.objectStore(STATE_STORE).get(PREFERENCES_KEY)));
}

export async function savePreferences(preferences: Preferences): Promise<void> {
  await runTransaction([STATE_STORE], 'readwrite', (tx) => tx.objectStore(STATE_STORE).put(preferences, PREFERENCES_KEY));
}

/** Borra todos los datos de entrenamiento del teléfono (al entrar otra persona con su cuenta). */
export async function clearLocalData(): Promise<void> {
  if (databasePromise) {
    (await databasePromise).close();
    databasePromise = undefined;
  }
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    // Otra conexión abierta impide borrar: se avisa en vez de esperar sin fin.
    request.onblocked = () => reject(new Error('No se pudieron borrar los entrenamientos del teléfono. Cierra la app y vuelve a intentarlo.'));
  });
}
