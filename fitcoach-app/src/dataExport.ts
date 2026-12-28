import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { Preferences, Session, WeightUnit } from '@fitcore/training/domain/types';
import type { BodyCheck } from './domain/bodyChecks';
import type { LegalAcceptance } from './domain/legal';
import type { Food, MealLog, SavedMeal } from './domain/meals';
import type { ReminderSettings } from './domain/reminders';
import type { ActivityLog, Profile, WaterLog } from './domain/types';

/** Todo lo que la app guarda de la persona, para entregárselo en un archivo (derecho de acceso y portabilidad). */
export interface ExportedData {
  email: string | null;
  profile: Profile | null;
  water: WaterLog;
  /** Cómo fue cada día elegido en Salud. */
  activity: ActivityLog;
  checks: BodyCheck[];
  reminders: ReminderSettings;
  legal: LegalAcceptance | null;
  avatar: string | null;
  voiceName: string;
  coachVoice: string | null;
  preferences: Preferences;
  unit: WeightUnit;
  /** Sesiones terminadas y la que está en curso, si hay. */
  sessions: Session[];
  /** Lo comido por día, los alimentos creados o traídos por la persona y sus comidas guardadas. */
  meals: MealLog;
  foods: Food[];
  savedMeals: SavedMeal[];
}

/** Lo que responde el plugin al cerrar el menú de compartir sin elegir nada: no es un error. */
const SHARE_CANCELED = 'Share canceled';

/** «fitcoach-datos-2026-12-27.json». */
function fileName(today: string): string {
  return `fitcoach-datos-${today}.json`;
}

/**
 * Arma el archivo JSON con los datos y lo ofrece para guardarlo o enviarlo: en el teléfono con el menú de compartir
 * (Drive, correo, Archivos…), en el navegador como descarga.
 */
export async function exportData(data: ExportedData, today: string): Promise<void> {
  const json = JSON.stringify({ app: 'FitCoach', exportedAt: new Date().toISOString(), ...data }, null, 2);
  const name = fileName(today);
  if (!Capacitor.isNativePlatform()) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    link.download = name;
    link.click();
    URL.revokeObjectURL(link.href);
    return;
  }
  const { uri } = await Filesystem.writeFile({ path: name, data: json, directory: Directory.Cache, encoding: Encoding.UTF8 });
  try {
    await Share.share({ title: 'Mis datos de FitCoach', files: [uri], dialogTitle: 'Guardar o enviar tus datos' });
  } catch (error) {
    if (!(error instanceof Error && error.message === SHARE_CANCELED)) throw error;
  }
}
