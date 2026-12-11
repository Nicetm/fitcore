/**
 * Animaciones de técnica de los ejercicios (Exercise Gym GIFs DB, servida por jsDelivr y fijada a una
 * versión). Ojo: el repositorio de origen no otorga licencia sobre los GIF; antes de publicar hay que
 * confirmar los derechos de uso. La versión debe coincidir con la de `tools/sync-exercise-library.mjs`.
 */
import { getExercise } from './catalog';

const MEDIA_BASE_URL = 'https://cdn.jsdelivr.net/gh/JahelCuadrado/ExerciseGymGifsDB@v1.1.0';

/** URL de la animación del ejercicio, o `undefined` si no tiene una (se muestra su ícono). */
export function exerciseMediaUrl(exerciseId: string): string | undefined {
  const media = getExercise(exerciseId)?.media;
  return media && `${MEDIA_BASE_URL}/${media}.gif`;
}
