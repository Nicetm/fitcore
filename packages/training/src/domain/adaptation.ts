import { ALL_EQUIPMENT, CATALOG } from '@fitcore/shared/catalog';
import type { Equipment, Exercise, PlanPlace, TrainingSetup, Zone } from './types';

const MAX_ALTERNATIVES = 5;

/** Límites para reemplazar un ejercicio por molestia: equipo del lugar, zonas a cuidar y molestias fuertes de hoy. */
export interface Constraints {
  equipment: Set<Equipment>;
  careZones: Zone[];
  painZones: Zone[];
}

export function equipmentFor(place: PlanPlace, setup: TrainingSetup): Equipment[] {
  return place === 'gimnasio' ? ALL_EQUIPMENT : setup.homeEquipment;
}

export function constraintsFor(place: PlanPlace, setup: TrainingSetup, painZones: Zone[]): Constraints {
  return { equipment: new Set(equipmentFor(place, setup)), careZones: setup.careZones, painZones };
}

/**
 * Reemplazos automáticos: nunca ejercicios que piden técnica previa (eso lo decide el trainer),
 * ni que exijan una zona a cuidar o que hoy molesta.
 */
function isAllowed(exercise: Exercise, constraints: Constraints): boolean {
  return (
    !exercise.advanced &&
    !exercise.estimated &&
    exercise.requires.every((item) => constraints.equipment.has(item)) &&
    !exercise.stresses.some((zone) => constraints.careZones.includes(zone) || constraints.painZones.includes(zone))
  );
}

/** Alternativas permitidas: primero el mismo patrón de movimiento, luego el mismo músculo. */
export function findAlternatives(exercise: Exercise, constraints: Constraints, usedIds: Set<string>): Exercise[] {
  // El cardio se hace con la máquina que se tiene (que no es parte del equipo registrado): no se cambia por otra.
  if (exercise.pattern === 'cardio') return [];
  const candidates = CATALOG.filter(
    (candidate) => candidate.id !== exercise.id && !usedIds.has(candidate.id) && isAllowed(candidate, constraints),
  );
  const samePattern = candidates.filter((candidate) => candidate.pattern === exercise.pattern);
  const sameMuscle = candidates.filter((candidate) => candidate.pattern !== exercise.pattern && candidate.muscle === exercise.muscle);
  return [...samePattern, ...sameMuscle].slice(0, MAX_ALTERNATIVES);
}
