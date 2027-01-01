import type { VoiceName } from '../domain/voice';
import type { TourStop } from './GuideTour';

/** Recorrido por el inicio, al terminar de configurar la app. */
export const HOME_TOUR: TourStop[] = [
  {
    selector: '.week',
    title: 'Tu semana',
    text: 'Los días con punto tienen rutina. Toca un día para ver lo que hiciste o lo que te toca, o para cambiarlo a otro día.',
  },
  {
    selector: '.routine-picker',
    title: 'La rutina de hoy',
    text: 'Toca el nombre si hoy quieres hacer otra rutina de tu plan.',
  },
  {
    selector: '.hero-actions',
    title: 'Empezar a entrenar',
    text: 'Con este botón empiezas. Te guío ejercicio por ejercicio, con las series, el peso y los descansos.',
  },
  {
    selector: '.bottom-nav .nav-item:nth-child(2)',
    title: 'Estadísticas',
    text: 'Tu semana, tu peso y medidas con un gráfico de cada una y cómo avanzas en cada sesión.',
  },
  {
    selector: '.bottom-nav .nav-item:nth-child(3)',
    title: 'Comidas',
    text: 'Anota lo que comes en cada comida: buscas el alimento, ajustas los gramos y calculo las calorías y la proteína. Puedes guardar una comida para repetirla con un toque.',
  },
  {
    selector: '.bottom-nav .nav-item:nth-child(4)',
    title: 'Salud',
    text: 'Lo que gastas según cómo fue tu día y lo que entrenaste, tu meta de calorías y proteína para tu objetivo, y tu agua. Si en la semana comes en contra de tu objetivo, aquí te aviso.',
  },
  {
    selector: '.bottom-nav .nav-item:nth-child(5)',
    title: 'Perfil',
    text: 'Aquí cambias tus datos o tu plan. Con los tres puntos de arriba entras a Ajustes: avisos, control por voz y tu cuenta.',
  },
];

/** Recorrido por la pantalla de entrenamiento, la primera vez que se entra a una sesión. */
export const workoutTour = (voiceName: VoiceName): TourStop[] => [
  {
    selector: '.workout .segments',
    title: 'Tus ejercicios',
    text: 'Cada barra es un ejercicio de hoy y se llena con las series que haces. Toca una para ir a ese ejercicio.',
  },
  {
    selector: '.demo-button',
    title: 'Cómo se hace',
    text: 'Toca la imagen para ver el ejercicio en movimiento.',
  },
  {
    selector: '.set-section',
    title: 'Series',
    text: 'Ajusta el peso y las repeticiones con − y + o escribiéndolos.',
  },
  {
    selector: '.workout-footer',
    title: 'Comenzar y terminar',
    text: 'Toca «Comenzar» al empezar y «Terminar serie» al acabar cada serie. El descanso parte solo.',
  },
  {
    selector: '.menu-button',
    title: 'Opciones del ejercicio',
    text: 'Si algo te molesta, aquí lo indicas y ajusto la carga o cambio el ejercicio. También puedes saltarlo hoy.',
  },
  {
    selector: '.voice-button',
    title: 'Control por voz',
    text: `Actívalo y maneja la sesión sin tocar el teléfono: di «${voiceName}» y lo que quieres, por ejemplo «${voiceName}, terminar serie» o «${voiceName}, pausa». En Ajustes puedes cambiarle el nombre.`,
  },
  {
    selector: '.pause-button',
    title: 'Pausa',
    text: 'Detiene el tiempo y el descanso hasta que sigas.',
  },
];
