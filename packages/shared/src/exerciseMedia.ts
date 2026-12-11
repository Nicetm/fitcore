/**
 * Animaciones de técnica de los ejercicios (Exercise Gym GIFs DB, servida por jsDelivr y fijada a una
 * versión). Prueba con un solo ejercicio. Ojo: el repositorio de origen no otorga licencia sobre los
 * GIF; antes de publicar hay que confirmar los derechos de uso.
 */
const MEDIA_BASE_URL = 'https://cdn.jsdelivr.net/gh/JahelCuadrado/ExerciseGymGifsDB@v1.1.0';

/** Ejercicio del catálogo → animación equivalente. Los que no tienen una se muestran con su ícono. */
const EXERCISE_MEDIA: Record<string, string> = {
  'lateral-raise': 'delts/dumbbell-lateral-raise',
};

/** URL de la animación del ejercicio, o `undefined` si no tiene una. */
export function exerciseMediaUrl(exerciseId: string): string | undefined {
  const path = EXERCISE_MEDIA[exerciseId];
  return path && `${MEDIA_BASE_URL}/${path}.gif`;
}
