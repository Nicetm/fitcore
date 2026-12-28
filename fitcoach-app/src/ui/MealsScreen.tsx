import { Icon } from '@fitcore/brand/Icons';
import { capitalize, formatLongDate } from '@fitcore/training/ui/format';
import { useState } from 'react';
import { FOOD_CATALOG } from '../domain/foodCatalog';
import {
  frequentFoods,
  MEAL_LABELS,
  MEALS,
  savedMealPlaces,
  savedMealsFor,
  shiftDay,
  totalOf,
  type FoodEntry,
  type Meal,
} from '../domain/meals';
import type { Meals } from '../useMeals';
import { AddFoodSheet, AmountSheet, SaveMealSheet } from './FoodSheets';
import { HeaderMenu } from './HeaderMenu';
import { Heading } from './Heading';
import { MealEntryList } from './MealEntryList';

/** Alimentos que se ofrecen sin escribir al agregar. */
const FREQUENT_SHOWN = 8;

interface MealsScreenProps {
  meals: Meals;
  /** «AAAA-MM-DD» de hoy en Chile. */
  today: string;
}

/** Qué se está editando: agregar a una comida, cambiar un alimento ya anotado o guardar una comida para repetirla. */
type Editing = { kind: 'add'; meal: Meal } | { kind: 'entry'; entry: FoodEntry } | { kind: 'save'; meal: Meal; entries: FoodEntry[] };

/** «Hoy», «Ayer» o la fecha. */
function dayLabel(day: string, today: string): string {
  if (day === today) return 'Hoy';
  if (day === shiftDay(today, -1)) return 'Ayer';
  return capitalize(formatLongDate(Date.parse(`${day}T12:00:00`)));
}

/** Registro de las comidas del día. Se puede volver a días anteriores para completarlos; el balance está en Estadísticas. */
export function MealsScreen({ meals, today }: MealsScreenProps) {
  const [day, setDay] = useState(today);
  const [editing, setEditing] = useState<Editing>();
  const entries = meals.meals[day] ?? [];
  const foods = [...FOOD_CATALOG, ...meals.foods];

  return (
    <div className="screen home">
      <Heading title="Comidas">Anota lo que comes en cada comida con el +. Tu balance del día lo ves en Estadísticas.</Heading>
      <div className="day-switch">
        <button type="button" className="icon-button" aria-label="Día anterior" onClick={() => setDay(shiftDay(day, -1))}>
          <Icon name="back" size="md" />
        </button>
        <span className="meal-title">
          <span className="item-text">{dayLabel(day, today)}</span>
          <span className="meal-kcal">{Math.round(totalOf(entries).kcal).toLocaleString('es-CL')} kcal</span>
        </span>
        <button type="button" className="icon-button" aria-label="Día siguiente" disabled={day === today} onClick={() => setDay(shiftDay(day, 1))}>
          <Icon name="chevron" size="md" />
        </button>
      </div>

      {MEALS.map((meal) => {
        const mealEntries = entries.filter((entry) => entry.meal === meal);
        return (
          <section key={meal} className="exercise-section">
            <div className="meal-head">
              <span className="meal-title">
                <h2 className="section-title">{MEAL_LABELS[meal]}</h2>
                {mealEntries.length > 0 && <span className="meal-kcal">{Math.round(totalOf(mealEntries).kcal).toLocaleString('es-CL')} kcal</span>}
              </span>
              <span className="meal-head-actions">
                <button type="button" className="icon-button" aria-label={`Agregar a ${MEAL_LABELS[meal].toLowerCase()}`} onClick={() => setEditing({ kind: 'add', meal })}>
                  <Icon name="plus" size="md" />
                </button>
                {mealEntries.length > 0 && (
                  <HeaderMenu
                    title={MEAL_LABELS[meal]}
                    subtitle={`Guarda estos alimentos con sus cantidades y un nombre. La próxima vez los agregas todos con un toque al tocar + ${savedMealPlaces(meal)}.`}
                    options={[{ icon: 'star', label: 'Guardar comida', onSelect: () => setEditing({ kind: 'save', meal, entries: mealEntries }) }]}
                  />
                )}
              </span>
            </div>
            {mealEntries.length > 0 && (
              <MealEntryList entries={mealEntries} onChange={(entry) => setEditing({ kind: 'entry', entry })} onMove={(id, target) => meals.move(day, id, target)} />
            )}
          </section>
        );
      })}

      {editing?.kind === 'add' && (
        <AddFoodSheet
          meal={editing.meal}
          foods={foods}
          frequent={frequentFoods(meals.meals, foods, FREQUENT_SHOWN)}
          onAdd={(food, amount) => {
            // Un producto traído de Open Food Facts queda guardado para encontrarlo después sin internet.
            if (!FOOD_CATALOG.includes(food)) meals.saveFood(food);
            meals.add(day, editing.meal, food, amount);
            setEditing(undefined);
          }}
          onCreate={(food, amount) => {
            meals.add(day, editing.meal, meals.createFood(food), amount);
            setEditing(undefined);
          }}
          saved={savedMealsFor(meals.savedMeals, editing.meal)}
          onAddSaved={(saved) => {
            meals.addSavedMeal(day, editing.meal, saved);
            setEditing(undefined);
          }}
          onRemoveSaved={meals.removeSavedMeal}
          onClose={() => setEditing(undefined)}
        />
      )}
      {editing?.kind === 'save' && (
        <SaveMealSheet
          meal={editing.meal}
          entries={editing.entries}
          onSave={(name) => {
            meals.saveMeal(name, editing.meal, editing.entries);
            setEditing(undefined);
          }}
          onClose={() => setEditing(undefined)}
        />
      )}
      {editing?.kind === 'entry' && (
        <AmountSheet
          food={editing.entry.food}
          amount={editing.entry.amount}
          eyebrow={MEAL_LABELS[editing.entry.meal]}
          actionLabel="Guardar"
          onSave={(amount) => {
            meals.changeAmount(day, editing.entry.id, amount);
            setEditing(undefined);
          }}
          onRemove={() => {
            meals.remove(day, editing.entry.id);
            setEditing(undefined);
          }}
          onClose={() => setEditing(undefined)}
        />
      )}
    </div>
  );
}
