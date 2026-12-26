import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { SessionAction } from '@fitcore/training/domain/session';
import type { Session } from '@fitcore/training/domain/types';
import { useEffect, useRef } from 'react';
import {
  FOLLOW_UP_SECONDS,
  notUnderstoodReply,
  parseVoice,
  voiceGreeting,
  voicePhrases,
  voiceResult,
  type VoiceName,
  type VoiceQuestion,
} from './domain/voice';
import { speak, stopSpeaking } from './voiceOutput';

/**
 * Reconocimiento de voz nativo (`VoiceCommandsPlugin`, con Vosk): escucha sin cortes ni pitidos y solo entiende
 * `phrases`; cada frase reconocida llega con el evento `result`.
 */
/** Frase reconocida y la confianza (0 a 1) de su primera palabra. */
interface VoiceResultEvent {
  text: string;
  firstConfidence: number;
}

interface VoiceCommandsPlugin {
  start(options: { phrases: string[] }): Promise<void>;
  stop(): Promise<void>;
  knowsWord(options: { word: string }): Promise<{ known: boolean }>;
  setPaused(options: { paused: boolean }): Promise<void>;
  addListener(event: 'result', listener: (result: VoiceResultEvent) => void): Promise<PluginListenerHandle>;
  addListener(event: 'error', listener: (error: { message: string }) => void): Promise<PluginListenerHandle>;
}

const VoiceCommands = registerPlugin<VoiceCommandsPlugin>('VoiceCommands');

/** Motivos de rechazo de `start`, en palabras del usuario. */
const START_ERRORS: Record<string, string> = {
  'microphone-denied': 'Para el control por voz, permite el uso del micrófono.',
  'microphone-error': 'No se pudo usar el micrófono.',
  'model-error': 'No se pudo cargar el reconocimiento de voz.',
};

/** Si el reconocimiento de voz entiende la palabra (solo así sirve como nombre del coach). */
export async function voiceKnowsWord(word: string): Promise<boolean> {
  return (await VoiceCommands.knowsWord({ word })).known;
}

interface VoiceControlOptions {
  enabled: boolean;
  name: VoiceName;
  /** Voz con que habla el coach (`CoachVoice.uri`); sin elegir, la del teléfono. */
  voice: string | null;
  /** Nombre del usuario, para el saludo. */
  userName: string;
  /** Saludo pendiente: se marca al prender el micrófono y la escucha lo apaga al saludar. */
  greetRef: { current: boolean };
  session: Session | undefined;
  dispatch: (action: SessionAction) => void;
  onError: (message: string) => void;
}

/** Mientras `enabled`, ejecuta las órdenes que empiezan con `name` («coach» u otro) y responde en voz alta. */
export function useVoiceControl({ enabled, name, voice, userName, greetRef, session, dispatch, onError }: VoiceControlOptions): void {
  /** La sesión al momento de cada orden, no la de cuando empezó la escucha. */
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    /** Mientras el coach habla no se escucha, para que no se oiga a sí mismo. */
    const reply = async (text: string) => {
      await VoiceCommands.setPaused({ paused: true });
      try {
        await speak(text, voice);
      } finally {
        if (active) await VoiceCommands.setPaused({ paused: false });
      }
    };
    /** Pregunta del coach que espera respuesta, y hasta cuándo. */
    let question: { asks: VoiceQuestion; until: number } | undefined;
    const handle = ({ text, firstConfidence }: VoiceResultEvent) => {
      const now = Date.now();
      const pending = question && now < question.until ? question.asks : undefined;
      const command = parseVoice(text, name, pending, firstConfidence);
      const current = sessionRef.current;
      if (command === undefined || !current) return;
      question = undefined;
      if (command === 'unknown') {
        void reply(notUnderstoodReply(name));
        return;
      }
      const { action, reply: answer, asks } = voiceResult(current, command, now, name, userName);
      if (action) dispatch(action);
      void reply(answer).then(() => {
        // El plazo para responder corre desde que termina la pregunta.
        if (asks) question = { asks, until: Date.now() + FOLLOW_UP_SECONDS * 1000 };
      });
    };
    const listeners = [
      VoiceCommands.addListener('result', handle),
      VoiceCommands.addListener('error', () => onErrorRef.current('El micrófono dejó de funcionar. Vuelve a encender el control por voz.')),
    ];
    VoiceCommands.start({ phrases: voicePhrases(name) }).then(
      () => {
        // El coach saluda solo cuando el usuario prende el micrófono, no cada vez que la escucha se retoma (al volver
        // a la sesión desde el inicio, por ejemplo).
        if (active && greetRef.current) {
          greetRef.current = false;
          void reply(voiceGreeting(userName, name));
        }
      },
      (error: unknown) => {
        const code = error instanceof Error ? error.message : String(error);
        if (active) onErrorRef.current(START_ERRORS[code] ?? 'No se pudo encender el control por voz.');
      },
    );
    return () => {
      active = false;
      void VoiceCommands.stop();
      void stopSpeaking();
      listeners.forEach((listener) => void listener.then((handle) => handle.remove()));
    };
    // El saludo usa el nombre del usuario al encender: si cambia después, no hace falta reiniciar la escucha.
  }, [enabled, name, voice, dispatch]);
}
