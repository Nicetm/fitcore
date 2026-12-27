import { Icon } from '@fitcore/brand/Icons';
import type { Session } from '@fitcore/training/domain/types';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { capitalize, formatLongDate } from '@fitcore/training/ui/format';
import { Stat } from '@fitcore/training/ui/Stat';
import { useState } from 'react';
import { trainingKcalOn } from '../domain/calories';
import { FOOD_CATALOG } from '../domain/foodCatalog';
import { restingKcal } from '../domain/health';
import {
  describeNutrition,
  frequentFoods,
  MEAL_LABELS,
  MEALS,
  nutritionOf,
  savedMealsFor,
  shiftDay,
  totalOf,
  type FoodEntry,
  type Meal,
} from '../domain/meals';
import type { Profile } from '../domain/types';
import type { Meals } from '../useMeals';
import { AddFoodSheet, AmountSheet, SaveMealSheet } from './FoodSheets';

/** Alimentos que se ofrecen sin escribir al agregar. */
const FREQUENT_SHOWN = 8;

interface MealsScreenProps {
  meals: Meals;
  profile: Profile;
  /** «AAAA-MM-DD» de hoy en Chile. */
  today: string;
  now: number;
  history: Session[];
  /** Sesión empezada y aún sin terminar, si hay. */
  activeSession?: Session;
}

/** Qué se está editando: agregar a una comida, cambiar un alimento ya anotado o guardar una comida para repetirla. */
type Editing = { kind: 'add'; meal: Meal } | { kind: 'entry'; entry: FoodEntry } | { kind: 'save'; meal: Meal; entries: FoodEntry[] };

/** «Hoy», «Ayer» o la fecha. */
function dayLabel(day: string, today: string): string {
  if (day === today) return 'Hoy';
  if (day === shiftDay(today, -1)) return 'Ayer';
  return capitalize(formatLongDate(Date.parse(`${day}T12:00:00`)));
}

/**
 * Comidas del día y su balance: lo consumido frente a lo gastado (el cuerpo en reposo más lo entrenado ese día).
 * Se puede volver a días anteriores para completarlos.
 */
export function MealsScreen({ meals, profile, today, now, history, activeSession }: MealsScreenProps) {
  const [day, setDay] = useState(today);
  const [editing, setEditing] = useState<Editing>();
  const entries = meals.meals[day] ?? [];
  const foods = [...FOOD_CATALOG, ...meals.foods];
  const consumed = totalOf(entries);
  const resting = restingKcal(profile, day);
  // Un día anterior se mide a su mediodía: solo cuentan sus sesiones, ya terminadas.
  const training = trainingKcalOn(history, activeSession, day === today ? now : Date.parse(`${day}T12:00:00`), profile.weightKg);
  const spent = resting + training;
  const balance = Math.round(consumed.kcal - spent);

  return (
    <div className="screen home">
      <h1 className="title">Comidas</h1>
      <div className="day-switch">
        <button type="button" className="icon-button" aria-label="Día anterior" onClick={() => setDay(shiftDay(day, -1))}>
          <Icon name="back" size="md" />
        </button>
        <span className="item-text">{dayLabel(day, today)}</span>
        <button type="button" className="icon-button" aria-label="Día siguiente" disabled={day === today} onClick={() => setDay(shiftDay(day, 1))}>
          <Icon name="chevron" size="md" />
        </button>
      </div>

      <section className="exercise-section">
        <h2 className="section-title">Balance del día</h2>
        <p className="banner">
          Lo que comes frente a lo que gastas: tu cuerpo en reposo ({resting.toLocaleString('es-CL')} kcal) más lo que entrenaste. Son estimaciones con
          valores de la base del USDA, no consejo médico ni nutricional.
        </p>
        <div className="stats health-stats">
          <Stat icon="meal" value={Math.round(consumed.kcal).toLocaleString('es-CL')} label="kcal consumidas" />
          <Stat icon="flame" value={spent.toLocaleString('es-CL')} label="kcal gastadas" />
        </div>
        <div className="card meal-balance">
          <span className="item-text">
            Balance: {balance > 0 ? '+' : ''}
            {balance.toLocaleString('es-CL')} kcal
          </span>
          <span className="muted small">
            {balance > 0 ? 'Comiste más de lo que gastaste.' : balance < 0 ? 'Gastaste más de lo que comiste.' : 'Comiste lo mismo que gastaste.'} Gastadas:{' '}
            {resting.toLocaleString('es-CL')} en reposo + {training.toLocaleString('es-CL')} entrenando. Proteína:{' '}
            {consumed.protein.toLocaleString('es-CL', { maximumFractionDigits: 1 })} g.
          </span>
        </div>
      </section>

      {MEALS.map((meal) => {
        const mealEntries = entries.filter((entry) => entry.meal === meal);
        return (
          <section key={meal} className="exercise-section">
            <div className="meal-head">
              <h2 className="section-title">{MEAL_LABELS[meal]}</h2>
              {mealEntries.length > 0 && <span className="muted small">{Math.round(totalOf(mealEntries).kcal).toLocaleString('es-CL')} kcal</span>}
            </div>
            {mealEntries.length > 0 && (
              <ul className="card session-history">
                {mealEntries.map((entry) => (
                  <li key={entry.id} className="session-history-row">
                    <span className="row-main row-stack">
                      <span className="item-text">{entry.food.name}</span>
                      <span className="muted small">
                        {entry.amount.toLocaleString('es-CL')} {entry.food.unit} · {describeNutrition(nutritionOf(entry.food, entry.amount))}
                      </span>
                    </span>
                    <button type="button" className="text-button" aria-label={`Cambiar ${entry.food.name}`} onClick={() => setEditing({ kind: 'entry', entry })}>
                      Cambiar
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {mealEntries.length > 0 ? (
              <div className="meal-actions">
                <ActionButton variant="ghost" icon="plus" label="Agregar" width="grow" onClick={() => setEditing({ kind: 'add', meal })} />
                <ActionButton variant="ghost" icon="star" label="Guardar" width="grow" onClick={() => setEditing({ kind: 'save', meal, entries: mealEntries })} />
              </div>
            ) : (
              <ActionButton variant="ghost" icon="plus" label="Agregar alimento" onClick={() => setEditing({ kind: 'add', meal })} />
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
