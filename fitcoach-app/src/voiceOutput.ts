import { TextToSpeech } from '@capacitor-community/text-to-speech';

const LANGUAGE = 'es-CL';

/**
 * Voces del teléfono que hablan español sin internet, primero las latinas. Android las nombra por código
 * («es-us-x-esd-local») y no dice si suenan masculinas o femeninas: el usuario las prueba y elige.
 */
export interface CoachVoice {
  uri: string;
  label: string;
}

const REGION_LABELS: Record<string, string> = { 'es-us': 'Latina', 'es-es': 'España' };

let voicesPromise: Promise<{ uri: string; index: number }[]> | undefined;

/** Voces del motor de voz con su posición en la lista (lo que pide `speak`), cargadas una vez. */
function deviceVoices(): Promise<{ uri: string; index: number }[]> {
  voicesPromise ??= TextToSpeech.getSupportedVoices().then(({ voices }) => voices.map((voice, index) => ({ uri: voice.voiceURI, index })));
  return voicesPromise;
}

export async function coachVoices(): Promise<CoachVoice[]> {
  const local = (await deviceVoices()).filter(({ uri }) => uri.endsWith('-local') && REGION_LABELS[uri.slice(0, 5)] !== undefined);
  const ordered = [...local.filter(({ uri }) => uri.startsWith('es-us')), ...local.filter(({ uri }) => uri.startsWith('es-es'))];
  const counts: Record<string, number> = {};
  return ordered.map(({ uri }) => {
    const region = REGION_LABELS[uri.slice(0, 5)];
    counts[region] = (counts[region] ?? 0) + 1;
    return { uri, label: `${region} ${counts[region]}` };
  });
}

/** Habla con la voz elegida (si el teléfono todavía la tiene) o con la voz en español por defecto. */
export async function speak(text: string, voiceUri: string | null): Promise<void> {
  const voice = voiceUri ? (await deviceVoices()).find(({ uri }) => uri === voiceUri)?.index : undefined;
  await TextToSpeech.speak({ text, lang: LANGUAGE, voice });
}

export function stopSpeaking(): Promise<void> {
  return TextToSpeech.stop();
}
