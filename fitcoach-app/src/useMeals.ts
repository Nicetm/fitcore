import { createId } from '@fitcore/training/ui/useTraining';
import { useState } from 'react';
import type { Food, FoodEntry, Meal, MealLog } from './domain/meals';
import { storage } from './storage';

/** Lo comido por día y los alimentos creados por la persona, guardados en el teléfono. */
export function useMeals() {
  const [meals, setMeals] = useState<MealLog>(storage.loadMeals);
  const [foods, setFoods] = useState<Food[]>(storage.loadFoods);

  const changeMeals = (update: (current: MealLog) => MealLog) =>
    setMeals((current) => {
      const next = update(current);
      storage.saveMeals(next);
      return next;
    });
  /** Agrega el alimento a los guardados; si ya estaba (mismo id), no lo repite. */
  const saveFood = (food: Food) =>
    setFoods((current) => {
      if (current.some(({ id }) => id === food.id)) return current;
      const next = [...current, food];
      storage.saveFoods(next);
      return next;
    });
  const changeDay = (day: string, update: (entries: FoodEntry[]) => FoodEntry[]) =>
    changeMeals((current) => ({ ...current, [day]: update(current[day] ?? []) }));

  return {
    meals,
    foods,
    add: (day: string, meal: Meal, food: Food, amount: number) =>
      changeDay(day, (entries) => [...entries, { id: createId(), meal, at: Date.now(), amount, food }]),
    changeAmount: (day: string, id: string, amount: number) =>
      changeDay(day, (entries) => entries.map((entry) => (entry.id === id ? { ...entry, amount } : entry))),
    remove: (day: string, id: string) => changeDay(day, (entries) => entries.filter((entry) => entry.id !== id)),
    /** Guarda un alimento creado por la persona y lo devuelve con su id, para anotarlo de inmediato. */
    createFood: (food: Omit<Food, 'id'>): Food => {
      const created = { ...food, id: `propio-${createId()}` };
      saveFood(created);
      return created;
    },
    /** Guarda un producto traído de Open Food Facts, para encontrarlo después sin internet. */
    saveFood,
    /** Reemplaza todo (al traer el respaldo de la cuenta o al vaciar el teléfono). */
    replace: (nextMeals: MealLog, nextFoods: Food[]) => {
      storage.saveMeals(nextMeals);
      storage.saveFoods(nextFoods);
      setMeals(nextMeals);
      setFoods(nextFoods);
    },
  };
}

export type Meals = ReturnType<typeof useMeals>;
