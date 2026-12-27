import { createId } from '@fitcore/training/ui/useTraining';
import { useState } from 'react';
import { moveEntry, type Food, type FoodEntry, type Meal, type MealLog, type SavedMeal } from './domain/meals';
import { storage } from './storage';

/** Lo comido por día, los alimentos creados o traídos por la persona y sus comidas guardadas, en el teléfono. */
export function useMeals() {
  const [meals, setMeals] = useState<MealLog>(storage.loadMeals);
  const [foods, setFoods] = useState<Food[]>(storage.loadFoods);
  const [savedMeals, setSavedMeals] = useState<SavedMeal[]>(storage.loadSavedMeals);

  const changeMeals = (update: (current: MealLog) => MealLog) =>
    setMeals((current) => {
      const next = update(current);
      storage.saveMeals(next);
      return next;
    });
  const changeDay = (day: string, update: (entries: FoodEntry[]) => FoodEntry[]) =>
    changeMeals((current) => ({ ...current, [day]: update(current[day] ?? []) }));
  const changeSaved = (update: (current: SavedMeal[]) => SavedMeal[]) =>
    setSavedMeals((current) => {
      const next = update(current);
      storage.saveSavedMeals(next);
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
  /** Anota los alimentos en la comida del día, en ese orden. */
  const addAll = (day: string, meal: Meal, items: { food: Food; amount: number }[]) => {
    const at = Date.now();
    changeDay(day, (entries) => [...entries, ...items.map(({ food, amount }, index) => ({ id: createId(), meal, at: at + index, amount, food }))]);
  };

  return {
    meals,
    foods,
    savedMeals,
    add: (day: string, meal: Meal, food: Food, amount: number) => addAll(day, meal, [{ food, amount }]),
    changeAmount: (day: string, id: string, amount: number) =>
      changeDay(day, (entries) => entries.map((entry) => (entry.id === id ? { ...entry, amount } : entry))),
    remove: (day: string, id: string) => changeDay(day, (entries) => entries.filter((entry) => entry.id !== id)),
    /** Pone el alimento en la posición `target` de su comida. */
    move: (day: string, id: string, target: number) => changeDay(day, (entries) => moveEntry(entries, id, target)),
    /** Guarda un alimento creado por la persona y lo devuelve con su id, para anotarlo de inmediato. */
    createFood: (food: Omit<Food, 'id'>): Food => {
      const created = { ...food, id: `propio-${createId()}` };
      saveFood(created);
      return created;
    },
    /** Guarda un producto traído de Open Food Facts, para encontrarlo después sin internet. */
    saveFood,
    /** Guarda lo anotado en una comida para repetirlo otro día. */
    saveMeal: (name: string, meal: Meal, entries: FoodEntry[]) =>
      changeSaved((current) => [...current, { id: createId(), name, meal, items: entries.map(({ food, amount }) => ({ food, amount })) }]),
    removeSavedMeal: (id: string) => changeSaved((current) => current.filter((saved) => saved.id !== id)),
    /** Anota en la comida del día todos los alimentos de una comida guardada. */
    addSavedMeal: (day: string, meal: Meal, saved: SavedMeal) => addAll(day, meal, saved.items),
    /** Reemplaza todo (al traer el respaldo de la cuenta o al vaciar el teléfono). */
    replace: (nextMeals: MealLog, nextFoods: Food[], nextSaved: SavedMeal[]) => {
      storage.saveMeals(nextMeals);
      storage.saveFoods(nextFoods);
      storage.saveSavedMeals(nextSaved);
      setMeals(nextMeals);
      setFoods(nextFoods);
      setSavedMeals(nextSaved);
    },
  };
}

export type Meals = ReturnType<typeof useMeals>;
