import { TextToSpeech } from '@capacitor-community/text-to-speech';

const LANGUAGE = 'es-CL';

/**
 * Voces latinas del teléfono que hablan español sin internet. Android las nombra por código
 * («es-us-x-esd-local») y no dice si suenan masculinas o femeninas: el usuario las prueba y elige.
 */
export interface CoachVoice {
  uri: string;
  label: string;
}

/** Prefijo de las voces latinas: las de España pronuncian «coach» como «chouch». */
const LATIN_PREFIX = 'es-us';

let voicesPromise: Promise<{ uri: string; index: number }[]> | undefined;

/** Voces del motor de voz con su posición en la lista (lo que pide `speak`), cargadas una vez. Si falla, se reintenta la próxima vez. */
function deviceVoices(): Promise<{ uri: string; index: number }[]> {
  voicesPromise ??= TextToSpeech.getSupportedVoices().then(
    ({ voices }) => voices.map((voice, index) => ({ uri: voice.voiceURI, index })),
    (error: unknown) => {
      voicesPromise = undefined;
      throw error;
    },
  );
  return voicesPromise;
}

export async function coachVoices(): Promise<CoachVoice[]> {
  const latin = (await deviceVoices()).filter(({ uri }) => uri.startsWith(LATIN_PREFIX) && uri.endsWith('-local'));
  return latin.map(({ uri }, index) => ({ uri, label: `Voz ${index + 1}` }));
}

/** Habla con la voz elegida (si el teléfono todavía la tiene) o con la voz en español por defecto. */
export async function speak(text: string, voiceUri: string | null): Promise<void> {
  // Solo una voz latina: una de España elegida antes de que se quitaran ya no se usa.
  const voice = voiceUri?.startsWith(LATIN_PREFIX) ? (await deviceVoices()).find(({ uri }) => uri === voiceUri)?.index : undefined;
  await TextToSpeech.speak({ text, lang: LANGUAGE, voice });
}

export function stopSpeaking(): Promise<void> {
  return TextToSpeech.stop();
}
