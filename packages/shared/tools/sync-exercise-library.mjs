/**
 * Descarga el índice en español de Exercise Gym GIFs DB (versión fija) y escribe
 * `src/exerciseLibrary.data.ts`, la lista de ejercicios con animación que se suma al catálogo.
 *
 * Uso: node packages/shared/tools/sync-exercise-library.mjs
 * Al cambiar `VERSION`, actualizar también `MEDIA_BASE_URL` en `src/exerciseMedia.ts`.
 */
import { writeFile } from 'node:fs/promises';

const VERSION = 'v1.1.0';
const INDEX_URL = `https://cdn.jsdelivr.net/gh/JahelCuadrado/ExerciseGymGifsDB@${VERSION}/api/es/exercises.json`;
const OUTPUT = new URL('../src/exerciseLibrary.data.ts', import.meta.url);
const SLUG = /^[a-z0-9-]+$/;

const response = await fetch(INDEX_URL);
if (!response.ok) throw new Error(`No se pudo descargar el índice (${response.status})`);
const { exercises } = await response.json();

const entries = exercises.map((item) => {
  if (!SLUG.test(item.slug) || item.id !== `${item.muscle}/${item.slug}`) throw new Error(`Ejercicio con identificador inesperado: ${item.id}`);
  return {
    path: item.id,
    name: item.name,
    muscle: item.muscle,
    equipment: item.equipment,
    category: item.category,
    secondary: item.secondaryMuscles,
  };
});

const slugs = new Set(entries.map((entry) => entry.path.split('/')[1]));
if (slugs.size !== entries.length) throw new Error('Hay ejercicios con el mismo identificador');

const lines = entries.map((entry) => `  ${JSON.stringify(entry)},`);
const source = `/* Generado por tools/sync-exercise-library.mjs desde Exercise Gym GIFs DB ${VERSION}. No editar a mano. */
import type { RawLibraryEntry } from './exerciseLibrary';

export const LIBRARY_ENTRIES: RawLibraryEntry[] = [
${lines.join('\n')}
];
`;

await writeFile(OUTPUT, source);
console.log(`${entries.length} ejercicios escritos en ${OUTPUT.pathname}`);
