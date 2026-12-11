/**
 * Animaciones de técnica de los ejercicios (Exercise Gym GIFs DB, servida por jsDelivr y fijada a una
 * versión). Prueba con los ejercicios de los planes de ejemplo. Ojo: el repositorio de origen no otorga licencia sobre los
 * GIF; antes de publicar hay que confirmar los derechos de uso.
 */
const MEDIA_BASE_URL = 'https://cdn.jsdelivr.net/gh/JahelCuadrado/ExerciseGymGifsDB@v1.1.0';

/** Ejercicio del catálogo → animación equivalente. Los que no tienen una se muestran con su ícono. */
const EXERCISE_MEDIA: Record<string, string> = {
  'bench-press': 'pectorals/barbell-bench-press',
  'lat-pulldown': 'lats/cable-pulldown',
  'lateral-raise': 'delts/dumbbell-lateral-raise',
  'leg-press': 'glutes/sled-45-leg-press-side-pov',
  'romanian-deadlift': 'glutes/dumbbell-romanian-deadlift',
};

/** URL de la animación del ejercicio, o `undefined` si no tiene una. */
export function exerciseMediaUrl(exerciseId: string): string | undefined {
  const path = EXERCISE_MEDIA[exerciseId];
  return path && `${MEDIA_BASE_URL}/${path}.gif`;
}
