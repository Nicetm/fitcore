import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { RATING_SECONDS, type SessionAction } from '@fitcore/training/domain/session';
import type { Session } from '@fitcore/training/domain/types';
import { useEffect, useRef } from 'react';
import {
  dayResult,
  FOLLOW_UP_SECONDS,
  waterReply,
  type DayInfo,
  notUnderstoodReply,
  parseVoice,
  rateQuestion,
  restCues,
  voiceGreeting,
  type RestCue,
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

const MIC_LOST_MESSAGE = 'El micrófono dejó de funcionar. Vuelve a encender el control por voz.';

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
  /** Sesión en pantalla; sin ella, el coach responde lo del día (`day`). */
  session: Session | undefined;
  /** Lo del día; no hay mientras no hay perfil (y entonces la app no escucha). */
  day: DayInfo | undefined;
  dispatch: (action: SessionAction) => void;
  /** «Empezar entrenamiento» fuera de la sesión: empieza la rutina de hoy o vuelve a la sesión en curso. */
  onStartWorkout: () => void;
  /** El micrófono no se pudo usar: la escucha se apaga. */
  onError: (message: string) => void;
  /** El coach no pudo decir una frase; la escucha sigue. */
  onSpeechError: (message: string) => void;
}

/**
 * Mientras `enabled`, ejecuta las órdenes que empiezan con `name` («coach» u otro) y responde en voz alta: en la sesión,
 * lo de la sesión; fuera de ella, lo del día.
 */
export function useVoiceControl(options: VoiceControlOptions): void {
  const { enabled, name, voice, userName, greetRef, session, day, dispatch, onStartWorkout, onError, onSpeechError } = options;
  /** La sesión al momento de cada orden, no la de cuando empezó la escucha. */
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const onSpeechErrorRef = useRef(onSpeechError);
  onSpeechErrorRef.current = onSpeechError;
  const dayRef = useRef(day);
  dayRef.current = day;
  const onStartWorkoutRef = useRef(onStartWorkout);
  onStartWorkoutRef.current = onStartWorkout;
  /** Cómo habla el coach mientras escucha; no hay mientras el control por voz está apagado. */
  const replyRef = useRef<((text: string) => Promise<void>) | undefined>(undefined);
  /** Avisos del descanso ya dichos («inicio del descanso:segundos que quedaban»), para no repetirlos. */
  const spokenCues = useRef(new Set<string>());
  /** Pregunta del coach que espera respuesta sin el nombre, y hasta cuándo. */
  const questionRef = useRef<{ asks: VoiceQuestion; until: number } | undefined>(undefined);
  /** Ejercicios cuya valoración ya preguntó («sesión:ejercicio»): volver a mirarlos no la repite. */
  const askedRatings = useRef(new Set<string>());

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    /** Lo que ya se va a decir: cada frase espera a la anterior para no cortarla. */
    let speaking = Promise.resolve();
    /**
     * Mientras el coach habla no se escucha, para que no se oiga a sí mismo. Si una frase no se puede decir se avisa y se
     * sigue: las siguientes frases no deben quedar esperando una que falló.
     */
    const say = async (text: string) => {
      try {
        await VoiceCommands.setPaused({ paused: true });
        await speak(text, voice);
      } catch {
        onSpeechErrorRef.current('El coach no pudo hablar. Revisa la voz elegida en Ajustes.');
      } finally {
        if (active) await VoiceCommands.setPaused({ paused: false }).catch(() => onErrorRef.current(MIC_LOST_MESSAGE));
      }
    };
    const reply = (text: string) => {
      speaking = speaking.then(() => (active ? say(text) : undefined));
      return speaking;
    };
    replyRef.current = reply;
    const handle = ({ text, firstConfidence }: VoiceResultEvent) => {
      const now = Date.now();
      const question = questionRef.current;
      const pending = question && now < question.until ? question.asks : undefined;
      const command = parseVoice(text, name, pending, firstConfidence);
      const current = sessionRef.current;
      if (command === undefined) return;
      questionRef.current = undefined;
      if (command === 'unknown') {
        void reply(notUnderstoodReply(name));
        return;
      }
      const dayInfo = dayRef.current;
      if (!dayInfo) return;
      if (command === 'water') {
        void reply(waterReply(dayInfo.water));
        return;
      }
      // Fuera de la sesión el coach cuenta lo del día y puede empezar el entrenamiento.
      if (!current) {
        const result = dayResult(command, dayInfo, name, userName);
        if (result.start) onStartWorkoutRef.current();
        void reply(result.reply);
        return;
      }
      const { action, reply: answer, asks } = voiceResult(current, command, now, name, userName);
      if (action) dispatch(action);
      void reply(answer).then(() => {
        // El plazo para responder corre desde que termina la pregunta.
        if (asks) questionRef.current = { asks, until: Date.now() + FOLLOW_UP_SECONDS * 1000 };
      });
    };
    const listeners = [
      VoiceCommands.addListener('result', handle),
      VoiceCommands.addListener('error', () => onErrorRef.current(MIC_LOST_MESSAGE)),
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
      replyRef.current = undefined;
      void VoiceCommands.stop();
      void stopSpeaking();
      listeners.forEach((listener) => void listener.then((handle) => handle.remove()));
    };
    // El saludo usa el nombre del usuario al encender: si cambia después, no hace falta reiniciar la escucha.
  }, [enabled, name, voice, dispatch]);

  // Avisos del descanso en su momento. Se reprograman si cambia el fin (±15 s) o al reanudar (los tiempos se corren);
  // un aviso cuyo momento ya pasó no se dice.
  const rest = session?.rest;
  const paused = session?.pausedAt !== undefined;
  useEffect(() => {
    if (!enabled || !rest || paused || !sessionRef.current) return;
    const cues = restCues(sessionRef.current);
    const sayOnce = ({ secondsLeft, text }: RestCue) => {
      const key = `${rest.startedAt}:${secondsLeft}`;
      if (spokenCues.current.has(key)) return;
      spokenCues.current.add(key);
      void replyRef.current?.(text);
    };
    const timers = cues.flatMap((cue) => {
      const delay = rest.endsAt - cue.secondsLeft * 1000 - Date.now();
      return delay < -LATE_CUE_MS ? [] : [window.setTimeout(() => sayOnce(cue), Math.max(0, delay))];
    });
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      // El descanso que termina a su hora se cierra justo cuando toca «comienza»: se dice igual. Si se saltó antes, no.
      const last = cues[cues.length - 1];
      if (Date.now() >= rest.endsAt - LATE_CUE_MS) sayOnce(last);
    };
  }, [enabled, rest?.startedAt, rest?.endsAt, paused]);

  // Al terminar un ejercicio el coach pregunta cómo le fue. La cuenta para pasar al siguiente parte de nuevo cuando
  // termina de preguntar, y la respuesta (sin el nombre) vale mientras dura.
  const completedIndex = session?.completedExerciseIndex;
  const sessionId = session?.id;
  useEffect(() => {
    const current = sessionRef.current;
    if (!enabled || completedIndex === undefined || !current || current.pausedAt !== undefined) return;
    const key = `${current.id}:${completedIndex}`;
    if (askedRatings.current.has(key)) return;
    askedRatings.current.add(key);
    void replyRef.current?.(rateQuestion(current.exercises[completedIndex].exercise.name)).then(() => {
      const now = Date.now();
      dispatch({ type: 'restart-rating', now });
      questionRef.current = { asks: 'rate', until: now + RATING_SECONDS * 1000 };
    });
  }, [enabled, sessionId, completedIndex]);
}

/** Margen para decir un aviso que llega un poco tarde (el descanso recién empezado, por ejemplo). */
const LATE_CUE_MS = 1500;
