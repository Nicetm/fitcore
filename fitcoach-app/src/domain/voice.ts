import { activeDuration, countSets, findNextExerciseIndex, nextPendingSetIndex, upcomingExercise, type SessionAction } from '@fitcore/training/domain/session';
import type { Feedback, Session } from '@fitcore/training/domain/types';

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
  | 'finish-session-confirmed'
  /** El agua del día. */
  | 'water'
  | RateCommand
  | SocialCommand;

/** Respuesta a «¿cómo te fue?» al terminar un ejercicio: una por valoración. */
type RateCommand = `rate-${Feedback}`;
const RATE_FEEDBACK: Record<RateCommand, Feedback> = {
  'rate-very-easy': 'very-easy',
  'rate-easy': 'easy',
  'rate-moderate': 'moderate',
  'rate-failure': 'failure',
  'rate-missed': 'missed',
};
const FEEDBACK_SPOKEN: Record<Feedback, string> = { 'very-easy': 'muy fácil', easy: 'fácil', moderate: 'justo', failure: 'al fallo', missed: 'no llegué' };

function isRate(command: VoiceCommand): command is RateCommand {
  return command in RATE_FEEDBACK;
}

/** Conversación: no cambia la sesión, el coach solo responde. */
type SocialCommand = 'greet' | 'thanks' | 'progress' | 'whats-next' | 'motivate' | 'joke';
const SOCIAL_COMMANDS: SocialCommand[] = ['greet', 'thanks', 'progress', 'whats-next', 'motivate', 'joke'];

function isSocial(command: VoiceCommand): command is SocialCommand {
  return (SOCIAL_COMMANDS as VoiceCommand[]).includes(command);
}

/** Conversación después del nombre («coach, ¿cómo voy?»). Va antes que las órdenes: «qué sigue» no es «sigue». */
const SOCIAL: [VoiceCommand, string[]][] = [
  ['progress', ['cómo voy', 'cuánto me falta', 'cuánto falta']],
  ['whats-next', ['qué me toca hoy', 'qué toca hoy', 'qué sigue', 'qué me toca', 'qué toca']],
  ['motivate', ['dame ánimo', 'ánimo']],
  ['joke', ['cuéntame un chiste', 'un chiste']],
  ['thanks', ['gracias']],
  ['greet', ['hola', 'buenas', 'buenos días', 'cómo estás', 'qué tal']],
];

/** Saludos y gracias que también se dicen antes del nombre («hola coach»), solos o seguidos de «¿cómo estás?». */
const SOCIAL_BEFORE: [VoiceCommand, string[]][] = [
  ['thanks', ['gracias']],
  ['greet', ['hola', 'buenas', 'buenos días', 'qué tal']],
];
const GREETING_FOLLOW_UPS = ['cómo estás', 'qué tal'];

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
  ['water', ['cuánta agua llevo', 'cuánta agua', 'agua']],
  ['finish-set', ['terminar serie', 'terminar la serie', 'termine la serie', 'termine', 'serie lista', 'listo', 'lista']],
  ['start', ['empezar entrenamiento', 'comenzar entrenamiento', 'comenzar', 'comienza', 'empezar', 'empieza']],
  ['pause', ['pausa', 'pausar']],
  ['resume', ['continuar', 'continua', 'seguir', 'sigue', 'reanudar']],
  ['finish-which', ['terminar']],
];

/** Preguntas del coach que se responden sin decir el nombre. */
export type VoiceQuestion = 'finish-which' | 'finish-confirm' | 'rate';

/** Respuestas a cada pregunta. */
const ANSWERS: Record<VoiceQuestion, [VoiceCommand, string[]][]> = {
  'finish-which': [
    ['finish-set', ['la serie', 'serie']],
    ['finish-exercise', ['el ejercicio', 'ejercicio']],
    ['finish-session', ['la sesion', 'sesion', 'el entrenamiento', 'entrenamiento']],
  ],
  'finish-confirm': [['finish-session-confirmed', ['si', 'confirmo']]],
  // «Muy fácil» antes que «fácil», que está dentro.
  rate: [
    ['rate-very-easy', ['muy facil']],
    ['rate-easy', ['facil']],
    ['rate-moderate', ['justo']],
    ['rate-failure', ['al fallo', 'fallo']],
    ['rate-missed', ['no llegue']],
  ],
};

/** Lo que pregunta el coach al terminar un ejercicio; la respuesta se espera mientras dura la cuenta de valoración. */
export function rateQuestion(exerciseName: string): string {
  return `¿Cómo te fue en ${exerciseName}? Muy fácil, fácil, justo, al fallo o no llegué.`;
}

/** Segundos para responder una pregunta del coach; después hay que volver a decir el nombre. */
export const FOLLOW_UP_SECONDS = 10;

/** Respuestas que el modelo de voz tiene con y sin tilde («sí» y «si»): se le dan las dos. */
const ACCENTED_FORMS: Record<string, string> = { si: 'sí', 'muy facil': 'muy fácil', facil: 'fácil', 'no llegue': 'no llegué' };

const ANSWER_PHRASES = Object.values(ANSWERS).flatMap((table) =>
  table.flatMap(([, phrases]) => phrases.flatMap((phrase) => (ACCENTED_FORMS[phrase] ? [phrase, ACCENTED_FORMS[phrase]] : [phrase]))),
);

/** Todo lo que el reconocimiento de voz puede entender: cada orden con el nombre y las respuestas. */
export function voicePhrases(name: VoiceName): string[] {
  const wakes = wakeWords(name);
  const after = [...SOCIAL, ...PHRASES].flatMap(([, phrases]) => phrases);
  const before = SOCIAL_BEFORE.flatMap(([, phrases]) => phrases);
  return [
    // El nombre solo también se reconoce: así, si después viene algo que no es una orden, el coach avisa que no entendió.
    ...wakes,
    ...wakes.flatMap((wake) => after.map((phrase) => `${wake} ${phrase}`)),
    ...wakes.flatMap((wake) => before.flatMap((phrase) => [`${phrase} ${wake}`, ...GREETING_FOLLOW_UPS.map((follow) => `${phrase} ${wake} ${follow}`)])),
    ...ANSWER_PHRASES,
  ];
}

/** Palabras de las órdenes y respuestas: un nombre igual a una de ellas confundiría las órdenes. */
const COMMAND_WORDS = new Set(
  [...PHRASES, ...SOCIAL, ...Object.values(ANSWERS).flat()].flatMap(([, phrases]) => phrases.flatMap((phrase) => normalize(phrase).split(' '))),
);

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

/** Lo dicho antes y después del nombre, o `undefined` si no se dijo el nombre. */
function aroundWakeWord(text: string, name: VoiceName): { before: string; after: string } | undefined {
  const wake = wakeWords(name).map(normalize);
  const words = normalize(text).split(' ');
  const index = words.findIndex((word) => wake.includes(word));
  return index === -1 ? undefined : { before: words.slice(0, index).join(' '), after: words.slice(index + 1).join(' ') };
}

/** Las frases de las tablas pueden llevar tildes: se comparan sin ellas, igual que lo escuchado. */
function commandIn(text: string, table: [VoiceCommand, string[]][]): VoiceCommand | undefined {
  const padded = ` ${text} `;
  return table.find(([, phrases]) => phrases.some((phrase) => padded.includes(` ${normalize(phrase)} `)))?.[0];
}

/**
 * Orden reconocida en lo que se escuchó. Normalmente tiene que empezar con el nombre: sin él se ignora (`undefined`),
 * y con él pero sin una orden conocida es `unknown`, para que el coach avise. Justo después de una pregunta del coach
 * (`question`) también vale la respuesta sola («la serie», «sí»).
 */
export function parseVoice(text: string, name: VoiceName, question?: VoiceQuestion, wakeConfidence = 1): VoiceCommand | 'unknown' | undefined {
  const spoken = aroundWakeWord(text, name);
  if (spoken !== undefined) {
    const command = commandIn(spoken.after, SOCIAL) ?? commandIn(spoken.after, PHRASES) ?? (spoken.before ? commandIn(spoken.before, SOCIAL_BEFORE) : undefined);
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
  { say: '¿cómo voy?', does: 'En la sesión, las series que llevas y el tiempo. Fuera de ella, tus días de la semana, calorías y agua.' },
  { say: '¿qué sigue?', does: 'Te dice qué serie o ejercicio viene y con qué carga. Fuera de la sesión: «¿qué me toca hoy?».' },
  { say: 'empezar entrenamiento', does: 'Desde Entrenamiento, empieza la rutina de hoy o vuelve a la sesión en curso.' },
  { say: '¿cuánta agua llevo?', does: 'Los vasos de agua que llevas hoy y los que te faltan.' },
  { say: 'dame ánimo', does: 'Una frase para motivarte.' },
  { say: 'cuéntame un chiste', does: 'Para relajarte entre series.' },
  { say: 'hola', does: 'También «hola coach», «buenas» o «¿cómo estás?»: te saluda.' },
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
export function voiceResult(session: Session, command: Exclude<VoiceCommand, 'water'>, now: number, name: VoiceName, userName = ''): VoiceResult {
  if (isSocial(command)) return { reply: socialReply(session, command, now, userName) };
  const say = (order: string) => `Di ${name} ${order}.`;
  if (isRate(command)) return rateResult(session, RATE_FEEDBACK[command], say);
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
          reply: setDoneReply(session, timer.exerciseIndex, timer.setIndex),
        };
      }
      if (exerciseDone) return { reply: exerciseDoneReply };
      return { action: { type: 'toggle-set', exerciseIndex, setIndex, now }, reply: setDoneReply(session, exerciseIndex, setIndex) };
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

const GREETINGS = [
  (user: string) => `¡Hola, ${user}! Aquí estoy para entrenar contigo.`,
  (user: string) => `¡Hola, ${user}! Muy bien, con ganas de entrenar. ¿Seguimos?`,
  (user: string) => `¡Buenas, ${user}! Vamos con todo hoy.`,
];
const THANKS = ['De nada. Lo estás haciendo muy bien.', '¡Para eso estoy! Sigue así.', 'A ti, por entrenar con ganas.'];
const MOTIVATION = [
  'Cada serie cuenta. Una más y estás más cerca.',
  'El cansancio pasa, el progreso queda. ¡Vamos!',
  'Lo difícil de hoy es lo fácil de mañana.',
  'Respira, concéntrate y dale con buena técnica.',
  'Ya llegaste hasta aquí. No aflojes ahora.',
];
const JOKES = [
  '¿Sabes por qué las pesas son buenas amigas? Porque siempre te levantan el ánimo.',
  'Mi ejercicio favorito es el levantamiento de tenedor. Pero hoy toca el de verdad.',
  '¿Qué le dijo la mancuerna al banco? Contigo me siento apoyada.',
  'Dicen que el músculo no se hace en un día. Por eso vinimos hoy también.',
];

function pick<T>(options: T[]): T {
  return options[Math.floor(Math.random() * options.length)];
}

type ChatCommand = Exclude<SocialCommand, 'progress' | 'whats-next'>;

/** Saludos, gracias, ánimo y chistes: lo mismo en la sesión y fuera de ella. */
function chatReply(command: ChatCommand, userName: string): string {
  const user = userName || 'campeón';
  switch (command) {
    case 'greet':
      return pick(GREETINGS)(user);
    case 'thanks':
      return pick(THANKS);
    case 'motivate':
      return pick(MOTIVATION);
    case 'joke':
      return pick(JOKES);
  }
}

/** Respuesta a la conversación en la sesión: saludos, cómo voy, qué sigue, ánimo y chistes. */
function socialReply(session: Session, command: SocialCommand, now: number, userName: string): string {
  switch (command) {
    case 'progress': {
      const { done, total } = countSets(session);
      const minutes = Math.floor(activeDuration(session, now) / 60_000);
      if (done === total) return `Completaste las ${total} series en ${minutes} minutos. ¡Gran trabajo!`;
      return `Llevas ${done} de ${total} series, en ${minutes} minutos. Te ${total - done === 1 ? 'queda 1 serie' : `quedan ${total - done} series`}.`;
    }
    case 'whats-next':
      return whatsNext(session, now);
    default:
      return chatReply(command, userName);
  }
}

/** Lo que el coach sabe del día para responder fuera de la sesión (en Inicio, Estadísticas o Perfil). */
export interface DayInfo {
  /** Lo que toca hoy: la rutina con sus ejercicios y minutos, o que ya entrenó o descansa, y cuándo vuelve. */
  today:
    | { kind: 'routine'; name: string; exercises: number; minutes: number }
    | { kind: 'done' | 'rest'; next?: { when: string; names: string } };
  /** Rutina de la sesión empezada que sigue abierta, si hay. */
  inProgress?: string;
  /** Al empezar, la app pregunta cómo llega hoy (se responde en la pantalla). */
  asksDayCheck: boolean;
  week: { days: number; target: number | null };
  kcal: number;
  water: { glasses: number; goal: number };
}

/** «Llevas 4 de 11 vasos de agua. Te faltan 7.» */
export function waterReply({ glasses, goal }: DayInfo['water']): string {
  if (glasses >= goal) return `Llevas ${glasses} vasos de agua: cumpliste tu meta de hoy.`;
  const left = goal - glasses;
  return `Llevas ${glasses} de ${goal} vasos de agua. Te ${left === 1 ? 'falta 1' : `faltan ${left}`}.`;
}

function todayReply({ today }: DayInfo): string {
  if (today.kind === 'routine') return `Hoy te toca ${today.name}: ${today.exercises} ejercicios, unos ${today.minutes} minutos.`;
  const now = today.kind === 'done' ? 'Ya entrenaste hoy.' : 'Hoy descansas.';
  return today.next ? `${now} Nos vemos ${today.next.when} para ${today.next.names}.` : now;
}

function weekReply({ week, kcal, water }: DayInfo): string {
  const days = week.target === null ? `Llevas ${week.days} días entrenados esta semana` : `Llevas ${week.days} de ${week.target} días esta semana`;
  return `${days}. Hoy gastas unas ${kcal} calorías. ${waterReply(water)}`;
}

/** Qué hace cada orden fuera de la sesión: conversar, contar lo de hoy y la semana, o empezar el entrenamiento. */
export function dayResult(command: VoiceCommand, info: DayInfo, name: VoiceName, userName = ''): { reply: string; start?: boolean } {
  switch (command) {
    case 'greet':
    case 'thanks':
    case 'motivate':
    case 'joke':
      return { reply: chatReply(command, userName) };
    case 'whats-next':
      return { reply: todayReply(info) };
    case 'progress':
      return { reply: weekReply(info) };
    case 'water':
      return { reply: waterReply(info.water) };
    case 'start': {
      if (info.inProgress) return { reply: `Volvemos a ${info.inProgress}.`, start: true };
      if (info.today.kind !== 'routine') return { reply: todayReply(info) };
      const check = info.asksDayCheck ? ' Antes, cuéntame en la pantalla cómo llegas hoy.' : '';
      return { reply: `Vamos con ${info.today.name}.${check}`, start: true };
    }
    default:
      return { reply: `Eso lo puedes pedir durante la sesión. Di ${name} empezar entrenamiento.` };
  }
}

/** Lo que toca ahora: el descanso en curso, la serie en curso o la siguiente con su carga. */
function whatsNext(session: Session, now: number): string {
  const item = session.exercises[session.currentExerciseIndex];
  const setIndex = nextPendingSetIndex(item);
  if (session.completedExerciseIndex !== undefined || setIndex === -1) {
    const upcoming = upcomingExercise(session);
    return upcoming ? `Sigue ${upcoming.exercise.name}.` : 'Terminaste todas las series. Ya puedes terminar la sesión.';
  }
  const set = item.sets[setIndex];
  const setText = `la serie ${setIndex + 1} de ${item.exercise.name}`;
  if (session.rest) return `Estás descansando, te quedan ${Math.max(0, Math.ceil((session.rest.endsAt - now) / 1000))} segundos. Luego viene ${setText}.`;
  if (session.startedSet || session.setTimer) return `Estás en ${setText}.`;
  return `Ahora toca ${setText}: ${spokenTarget(item.exercise.measurement, item.exercise.pattern, set.weightKg, set.value)}.`;
}

/** Aviso del coach durante el descanso, cuando le quedan `secondsLeft` segundos (al empezar, todo el descanso). */
export interface RestCue {
  secondsLeft: number;
  text: string;
}

/**
 * Avisos de la cuenta regresiva: prepararse con tiempo para alcanzar a tomar el peso y la posición, y los últimos
 * segundos. Solo si el descanso es más largo que ellos, para que no se pisen.
 */
const PREPARE_SECONDS = 30;
const LAST_SECONDS = 10;

/**
 * Lo que dice el coach en el descanso para no tener que mirar el teléfono: cuánto descansa, cuánto le queda,
 * que se prepare y que empiece (la serie siguiente parte sola al terminar el descanso).
 */
export function restCues(session: Session): RestCue[] {
  if (!session.rest) return [];
  const total = Math.round((session.rest.endsAt - session.rest.startedAt) / 1000);
  const item = session.exercises[session.currentExerciseIndex];
  const setIndex = nextPendingSetIndex(item);
  const start = setIndex === -1 ? 'Comienza ahora.' : `Comienza ahora la serie ${setIndex + 1}.`;
  return [
    { secondsLeft: total, text: `Descansa ${total} segundos. Recuerda hidratarte.` },
    ...(total > PREPARE_SECONDS + LAST_SECONDS ? [{ secondsLeft: PREPARE_SECONDS, text: `Prepárate, te quedan ${PREPARE_SECONDS} segundos.` }] : []),
    ...(total > LAST_SECONDS * 2 ? [{ secondsLeft: LAST_SECONDS, text: `${LAST_SECONDS} segundos.` }] : []),
    { secondsLeft: 0, text: start },
  ];
}

/** La meta de una serie dicha en voz alta: «10 repeticiones con 20 kilos», «45 segundos», «10 minutos». */
function spokenTarget(measurement: string, pattern: string, weightKg: number, value: number): string {
  if (measurement === 'time') return pattern === 'cardio' ? `${Math.round(value / 60)} minutos` : `${value} segundos`;
  return measurement === 'load' ? `${value} repeticiones con ${weightKg} kilos` : `${value} repeticiones`;
}

/** Respuesta al terminar una serie: que la serie o el ejercicio quedó listo. */
function setDoneReply(session: Session, exerciseIndex: number, setIndex: number): string {
  const item = session.exercises[exerciseIndex];
  const isLastSet = item.sets.every((set, index) => set.done || index === setIndex);
  // El descanso lo anuncia `restCues` al empezar.
  if (!isLastSet) return `Serie ${setIndex + 1} lista.`;
  // Lo que sigue lo dice la respuesta a «¿cómo te fue?», que el coach pregunta a continuación.
  return `Terminaste ${item.exercise.name}.`;
}

/**
 * Valoración respondida por voz: se guarda y se pasa al siguiente ejercicio. «No llegué» pide corregir en pantalla lo
 * que hizo en cada serie, así que ahí se queda.
 */
function rateResult(session: Session, feedback: Feedback, say: (order: string) => string): VoiceResult {
  const exerciseIndex = session.completedExerciseIndex;
  if (exerciseIndex === undefined) return { reply: 'No hay un ejercicio terminado para valorar.' };
  const action: SessionAction = { type: 'rate-exercise', exerciseIndex, feedback, advance: true };
  const saved = `Anotado: ${FEEDBACK_SPOKEN[feedback]}.`;
  if (feedback === 'missed') return { action, reply: `${saved} Corrige en la pantalla las repeticiones que hiciste y toca Siguiente.` };
  const upcoming = upcomingExercise(session);
  return { action, reply: upcoming ? `${saved} Sigue ${upcoming.exercise.name}.` : `${saved} Terminaste todas tus series. ${say('terminar sesión')}` };
}
