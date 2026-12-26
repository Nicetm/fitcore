import { countSets, findNextExerciseIndex, nextPendingSetIndex, upcomingExercise, type SessionAction } from '@fitcore/training/domain/session';
import type { Session } from '@fitcore/training/domain/types';

/**
 * Nombre con que se llama al coach: cada orden empieza con él y sin él la app no hace nada, para no reaccionar a
 * conversaciones o música. Se puede cambiar para no manejar la app de quien entrena al lado. Es una palabra, en
 * minúsculas, que el modelo de voz conoce (si no, no se reconocería).
 */
export type VoiceName = string;

export const DEFAULT_VOICE_NAME: VoiceName = 'coach';

/** Lo escrito como nombre, listo para el modelo: una sola palabra, en minúsculas; `undefined` si no sirve. */
export function toVoiceName(text: string): VoiceName | undefined {
  const word = text.trim().toLowerCase();
  return /^\p{Letter}{2,}$/u.test(word) ? word : undefined;
}

/** Formas que entiende el modelo para cada nombre: «couch» es como suena «coach» dicho en Chile. */
function wakeWords(name: VoiceName): string[] {
  return name === DEFAULT_VOICE_NAME ? ['coach', 'couch'] : [name];
}

export type VoiceCommand =
  | 'start'
  | 'finish-set'
  | 'finish-exercise'
  | 'finish-which'
  | 'pause'
  | 'resume'
  | 'skip-rest'
  | 'next-set'
  | 'next'
  | 'finish-session'
  /** «Sí» después de preguntar si termina con series pendientes. */
  | 'finish-session-confirmed';

/**
 * Frases de cada orden, sin tildes ni mayúsculas. Se revisan en este orden, de la más específica a la más general:
 * «terminar» solo va al final, después de «terminar sesión», «terminar ejercicio» y «terminar serie». «Siguiente» va
 * siempre con «serie» o «ejercicio», para no confundirlos.
 */
const PHRASES: [VoiceCommand, string[]][] = [
  ['finish-session', ['terminar sesion', 'terminar la sesion', 'terminar entrenamiento', 'terminar el entrenamiento']],
  ['finish-exercise', ['terminar ejercicio', 'terminar el ejercicio', 'completar todas', 'completa todas', 'completar todas las series', 'completa todas las series']],
  ['skip-rest', ['saltar descanso', 'salta el descanso', 'saltar el descanso', 'sin descanso']],
  ['next-set', ['siguiente serie', 'otra serie']],
  ['next', ['siguiente ejercicio', 'otro ejercicio']],
  ['finish-set', ['terminar serie', 'terminar la serie', 'termine la serie', 'termine', 'serie lista', 'listo', 'lista']],
  ['start', ['comenzar', 'comienza', 'empezar', 'empieza']],
  ['pause', ['pausa', 'pausar']],
  ['resume', ['continuar', 'continua', 'seguir', 'sigue', 'reanudar']],
  ['finish-which', ['terminar']],
];

/** Preguntas del coach que se responden sin decir el nombre. */
export type VoiceQuestion = 'finish-which' | 'finish-confirm';

/** Respuestas a cada pregunta. */
const ANSWERS: Record<VoiceQuestion, [VoiceCommand, string[]][]> = {
  'finish-which': [
    ['finish-set', ['la serie', 'serie']],
    ['finish-exercise', ['el ejercicio', 'ejercicio']],
    ['finish-session', ['la sesion', 'sesion', 'el entrenamiento', 'entrenamiento']],
  ],
  'finish-confirm': [['finish-session-confirmed', ['si', 'confirmo']]],
};

/** Segundos para responder una pregunta del coach; después hay que volver a decir el nombre. */
export const FOLLOW_UP_SECONDS = 10;

/** Respuestas que el modelo de voz tiene con y sin tilde («sí» y «si»): se le dan las dos. */
const ACCENTED_FORMS: Record<string, string> = { si: 'sí' };

const ANSWER_PHRASES = Object.values(ANSWERS).flatMap((table) =>
  table.flatMap(([, phrases]) => phrases.flatMap((phrase) => (ACCENTED_FORMS[phrase] ? [phrase, ACCENTED_FORMS[phrase]] : [phrase]))),
);

/** Todo lo que el reconocimiento de voz puede entender: cada orden con el nombre y las respuestas. */
export function voicePhrases(name: VoiceName): string[] {
  const wakes = wakeWords(name);
  // El nombre solo también se reconoce: así, si después viene algo que no es una orden, el coach avisa que no entendió.
  return [...wakes, ...wakes.flatMap((wake) => PHRASES.flatMap(([, phrases]) => phrases.map((phrase) => `${wake} ${phrase}`))), ...ANSWER_PHRASES];
}

/** Palabras de las órdenes y respuestas: un nombre igual a una de ellas confundiría las órdenes. */
const COMMAND_WORDS = new Set([...PHRASES, ...Object.values(ANSWERS).flat()].flatMap(([, phrases]) => phrases.flatMap((phrase) => phrase.split(' '))));

export function isCommandWord(name: VoiceName): boolean {
  return COMMAND_WORDS.has(normalize(name));
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^\p{Letter}\p{Number}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Lo que se dijo después del nombre, o `undefined` si no se dijo. */
function afterWakeWord(text: string, name: VoiceName): string | undefined {
  const wake = wakeWords(name).map(normalize);
  const words = normalize(text).split(' ');
  const index = words.findIndex((word) => wake.includes(word));
  return index === -1 ? undefined : words.slice(index + 1).join(' ');
}

function commandIn(text: string, table: [VoiceCommand, string[]][]): VoiceCommand | undefined {
  const padded = ` ${text} `;
  return table.find(([, phrases]) => phrases.some((phrase) => padded.includes(` ${phrase} `)))?.[0];
}

/**
 * Orden reconocida en lo que se escuchó. Normalmente tiene que empezar con el nombre: sin él se ignora (`undefined`),
 * y con él pero sin una orden conocida es `unknown`, para que el coach avise. Justo después de una pregunta del coach
 * (`question`) también vale la respuesta sola («la serie», «sí»).
 */
export function parseVoice(text: string, name: VoiceName, question?: VoiceQuestion, wakeConfidence = 1): VoiceCommand | 'unknown' | undefined {
  const spoken = afterWakeWord(text, name);
  if (spoken !== undefined) {
    const command = commandIn(spoken, PHRASES);
    if (command) return command;
    return startsWithWakeWord(text, name) && wakeConfidence >= MIN_WAKE_CONFIDENCE ? 'unknown' : undefined;
  }
  return question ? commandIn(normalize(text), ANSWERS[question]) : undefined;
}

/**
 * Confianza mínima en el nombre para responder «no te entendí». Como el reconocimiento solo conoce las órdenes, a
 * veces convierte una conversación en el nombre suelto («la coach»): eso se ignora. En las pruebas, el nombre dicho
 * de verdad seguido de otra cosa llegó con 0,84; las órdenes completas, con 1.
 */
const MIN_WAKE_CONFIDENCE = 0.75;

function startsWithWakeWord(text: string, name: VoiceName): boolean {
  const first = normalize(text).split(' ')[0];
  return wakeWords(name).map(normalize).includes(first);
}

/** Respuesta cuando se dijo el nombre pero no una orden conocida. */
export function notUnderstoodReply(name: VoiceName): string {
  return `No te entendí. Puedes decir, por ejemplo, ${name} terminar serie o ${name} pausa. Todas las órdenes están en Ajustes.`;
}

/** Órdenes principales para mostrarlas en la app: lo que se dice después del nombre y lo que hace. */
export const VOICE_COMMAND_HELP: { say: string; does: string }[] = [
  { say: 'comenzar', does: 'Empieza la serie que toca.' },
  { say: 'terminar serie', does: 'Marca la serie y parte el descanso. También: «listo», «terminé».' },
  { say: 'siguiente serie', does: 'Corta el descanso y parte la serie siguiente.' },
  { say: 'saltar descanso', does: 'Corta el descanso.' },
  { say: 'completa todas las series', does: 'Marca todas las series que faltan del ejercicio.' },
  { say: 'siguiente ejercicio', does: 'Pasa al siguiente ejercicio pendiente.' },
  { say: 'pausa', does: 'Pausa la sesión.' },
  { say: 'continuar', does: 'Reanuda la sesión.' },
  { say: 'terminar', does: 'Te pregunta si terminar la serie, el ejercicio o la sesión; respondes sin decir el nombre.' },
  { say: 'terminar sesión', does: 'Termina el entrenamiento. Si quedan series, pide que digas «sí».' },
];

export interface VoiceResult {
  action?: SessionAction;
  /** Lo que el coach responde en voz alta. */
  reply: string;
  /** El coach hizo una pregunta: la respuesta puede venir sin el nombre. */
  asks?: VoiceQuestion;
}

/** Lo que dice el coach al encender el micrófono, con palabras que valen para cualquier voz (masculina o femenina). */
export function voiceGreeting(userName: string, name: VoiceName): string {
  const who = name === DEFAULT_VOICE_NAME ? 'tu coach' : `${name}, tu coach`;
  return `Hola ${userName}, soy ${who}. Te escucho: di ${name} y lo que necesitas.`;
}

/** Qué hace cada orden con la sesión en su estado actual: lo mismo que los botones de la pantalla de entrenamiento. */
export function voiceResult(session: Session, command: VoiceCommand, now: number, name: VoiceName): VoiceResult {
  const say = (order: string) => `Di ${name} ${order}.`;
  const pausedReply = `La sesión está en pausa. ${say('continuar')}`;
  const exerciseDoneReply = `Este ejercicio ya está listo. ${say('siguiente ejercicio')}`;
  const exerciseIndex = session.currentExerciseIndex;
  const item = session.exercises[exerciseIndex];
  const setIndex = nextPendingSetIndex(item);
  const paused = session.pausedAt !== undefined;
  const timer = session.setTimer;
  const setRunning = session.startedSet?.exerciseIndex === exerciseIndex && session.startedSet.setIndex === setIndex;
  const exerciseDone = session.completedExerciseIndex === exerciseIndex || setIndex === -1;

  switch (command) {
    case 'pause':
      return paused ? { reply: 'La sesión ya está en pausa.' } : { action: { type: 'pause', now }, reply: 'Sesión en pausa.' };
    case 'resume':
      return paused ? { action: { type: 'resume', now }, reply: 'Seguimos.' } : { reply: 'La sesión no está en pausa.' };
    // Con series pendientes se pide confirmar, para no cerrar la sesión por un error de reconocimiento.
    case 'finish-session': {
      const { done, total } = countSets(session);
      if (done < total) {
        const left = total - done;
        return { reply: `Te ${left === 1 ? 'queda 1 serie' : `quedan ${left} series`}. ¿Terminar igual? Di sí.`, asks: 'finish-confirm' };
      }
      return voiceResult(session, 'finish-session-confirmed', now, name);
    }
    case 'finish-session-confirmed':
      return { action: { type: 'finish', now }, reply: 'Sesión terminada. Buen trabajo.' };
    case 'finish-which':
      return { reply: '¿Qué quieres terminar: la serie, el ejercicio o la sesión?', asks: 'finish-which' };
    case 'finish-exercise':
      if (paused) return { reply: pausedReply };
      if (exerciseDone) return { reply: exerciseDoneReply };
      return { action: { type: 'complete-all', exerciseIndex, now }, reply: `Marqué todas las series de ${item.exercise.name}.` };
    case 'start': {
      if (paused) return { reply: pausedReply };
      if (session.rest) return { reply: `Estás descansando. ${say('saltar descanso')}` };
      if (exerciseDone) return { reply: exerciseDoneReply };
      if (setRunning || timer) return { reply: `Ya estás en la serie ${setIndex + 1}.` };
      const type = item.exercise.measurement === 'time' ? 'start-set-timer' : 'start-set';
      return { action: { type, exerciseIndex, setIndex, now }, reply: `Serie ${setIndex + 1} de ${item.exercise.name}. Vamos.` };
    }
    case 'finish-set': {
      if (paused) return { reply: pausedReply };
      if (session.rest) return { reply: 'Estás descansando. La siguiente serie parte sola al terminar el descanso.' };
      if (timer) {
        return {
          action: { type: 'toggle-set', exerciseIndex: timer.exerciseIndex, setIndex: timer.setIndex, now },
          reply: setDoneReply(session, timer.exerciseIndex, timer.setIndex, say),
        };
      }
      if (exerciseDone) return { reply: exerciseDoneReply };
      return { action: { type: 'toggle-set', exerciseIndex, setIndex, now }, reply: setDoneReply(session, exerciseIndex, setIndex, say) };
    }
    case 'skip-rest':
      if (paused) return { reply: pausedReply };
      if (!session.rest) return { reply: 'No estás descansando.' };
      return { action: { type: 'end-rest', now }, reply: `Vamos con la serie ${setIndex + 1}.` };
    // Durante el descanso lo corta y parte la serie; si no, es lo mismo que «comenzar».
    case 'next-set':
      return voiceResult(session, session.rest ? 'skip-rest' : 'start', now, name);
    case 'next': {
      if (session.completedExerciseIndex !== undefined) {
        const upcoming = upcomingExercise(session);
        return upcoming ? { action: { type: 'advance' }, reply: `Vamos con ${upcoming.exercise.name}.` } : { reply: `No quedan ejercicios. ${say('terminar sesión')}` };
      }
      const nextIndex = findNextExerciseIndex(session, exerciseIndex);
      if (nextIndex === undefined) return { reply: 'No quedan otros ejercicios pendientes.' };
      return { action: { type: 'select-exercise', exerciseIndex: nextIndex }, reply: `Vamos con ${session.exercises[nextIndex].exercise.name}.` };
    }
  }
}

/** Respuesta al terminar una serie: el descanso que sigue o que el ejercicio quedó listo. */
function setDoneReply(session: Session, exerciseIndex: number, setIndex: number, say: (order: string) => string): string {
  const item = session.exercises[exerciseIndex];
  const isLastSet = item.sets.every((set, index) => set.done || index === setIndex);
  if (!isLastSet) return `Serie ${setIndex + 1} lista. Descansa ${item.exercise.restSeconds} segundos.`;
  const hasNext = findNextExerciseIndex(session, exerciseIndex) !== undefined;
  return hasNext ? `Terminaste ${item.exercise.name}.` : `Terminaste ${item.exercise.name} y todas tus series. ${say('terminar sesión')}`;
}
