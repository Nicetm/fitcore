import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import type { SessionAction } from '@fitcore/training/domain/session';
import type { Session } from '@fitcore/training/domain/types';
import { useEffect, useRef } from 'react';
import { FOLLOW_UP_SECONDS, parseVoice, voicePhrases, voiceResult, type VoiceName, type VoiceQuestion } from './domain/voice';

/**
 * Reconocimiento de voz nativo (`VoiceCommandsPlugin`, con Vosk): escucha sin cortes ni pitidos y solo entiende
 * `phrases`; cada frase reconocida llega con el evento `result`.
 */
interface VoiceCommandsPlugin {
  start(options: { phrases: string[] }): Promise<void>;
  stop(): Promise<void>;
  knowsWord(options: { word: string }): Promise<{ known: boolean }>;
  setPaused(options: { paused: boolean }): Promise<void>;
  addListener(event: 'result', listener: (result: { text: string }) => void): Promise<PluginListenerHandle>;
  addListener(event: 'error', listener: (error: { message: string }) => void): Promise<PluginListenerHandle>;
}

const VoiceCommands = registerPlugin<VoiceCommandsPlugin>('VoiceCommands');

const LANGUAGE = 'es-CL';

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
  session: Session | undefined;
  dispatch: (action: SessionAction) => void;
  onError: (message: string) => void;
}

/** Mientras `enabled`, ejecuta las órdenes que empiezan con `name` («coach» u otro) y responde en voz alta. */
export function useVoiceControl({ enabled, name, session, dispatch, onError }: VoiceControlOptions): void {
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
        await TextToSpeech.speak({ text, lang: LANGUAGE });
      } finally {
        if (active) await VoiceCommands.setPaused({ paused: false });
      }
    };
    /** Pregunta del coach que espera respuesta, y hasta cuándo. */
    let question: { asks: VoiceQuestion; until: number } | undefined;
    const handle = ({ text }: { text: string }) => {
      const now = Date.now();
      const pending = question && now < question.until ? question.asks : undefined;
      const command = parseVoice(text, name, pending);
      const current = sessionRef.current;
      if (command === undefined || !current) return;
      question = undefined;
      const { action, reply: answer, asks } = voiceResult(current, command, now, name);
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
    VoiceCommands.start({ phrases: voicePhrases(name) }).catch((error: unknown) => {
      const code = error instanceof Error ? error.message : String(error);
      if (active) onErrorRef.current(START_ERRORS[code] ?? 'No se pudo encender el control por voz.');
    });
    return () => {
      active = false;
      void VoiceCommands.stop();
      void TextToSpeech.stop();
      listeners.forEach((listener) => void listener.then((handle) => handle.remove()));
    };
  }, [enabled, name, dispatch]);
}
