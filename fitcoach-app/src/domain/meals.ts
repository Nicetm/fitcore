/**
 * Comidas del día: lo que se comió en cada comida, con sus calorías y proteína. Cada alimento trae sus valores por
 * 100 g (de la lista incluida o de la etiqueta, si lo creó la persona) y la cantidad se ajusta en gramos o ml.
 */

export type Meal = 'desayuno' | 'almuerzo' | 'once' | 'cena' | 'colaciones';

export const MEALS: Meal[] = ['desayuno', 'almuerzo', 'once', 'cena', 'colaciones'];

export const MEAL_LABELS: Record<Meal, string> = {
  desayuno: 'Desayuno',
  almuerzo: 'Almuerzo',
  once: 'Once',
  cena: 'Cena',
  colaciones: 'Colaciones',
};

export type FoodUnit = 'g' | 'ml';

export interface Food {
  id: string;
  name: string;
  /** kcal por 100 g. */
  kcal: number;
  /** Gramos de proteína por 100 g. */
  protein: number;
  /** En qué se anota la cantidad: gramos, o ml en los líquidos. */
  unit: FoodUnit;
  /**
   * Gramos de cada ml en los líquidos de la lista, para usar sus valores por 100 g. Falta en los sólidos y en los
   * líquidos creados por la persona o traídos de Open Food Facts, que tienen los valores por 100 ml de la etiqueta: ahí
   * 1 ml cuenta como 1 g.
   */
  gramsPerMl?: number;
  /** Cantidad por defecto, en `unit`. */
  amount: number;
  /** Cómo se dice la cantidad por defecto: «1 taza», «1 plátano mediano». */
  portion: string;
}

/** Un alimento anotado: guarda el alimento tal como era, para que el registro no cambie si después se edita la lista. */
export interface FoodEntry {
  id: string;
  meal: Meal;
  /** Cuándo se anotó. */
  at: number;
  /** Cantidad en la unidad del alimento. */
  amount: number;
  food: Food;
}

/** Lo anotado por día («AAAA-MM-DD» en Chile). */
export type MealLog = Record<string, FoodEntry[]>;

export interface Nutrition {
  kcal: number;
  protein: number;
}

/** Cantidad máxima que se acepta al anotar un alimento (g o ml). */
export const MAX_AMOUNT = 5000;
/** Lo que suben o bajan los botones − y + de la cantidad. */
export const AMOUNT_STEP = 10;

/** kcal y proteína de `amount` (g o ml) del alimento. */
export function nutritionOf(food: Food, amount: number): Nutrition {
  const grams = food.unit === 'ml' ? amount * (food.gramsPerMl ?? 1) : amount;
  return { kcal: (food.kcal * grams) / 100, protein: (food.protein * grams) / 100 };
}

/** Suma de lo anotado; se redondea solo al mostrar. */
export function totalOf(entries: FoodEntry[]): Nutrition {
  return entries.reduce(
    (total, entry) => {
      const { kcal, protein } = nutritionOf(entry.food, entry.amount);
      return { kcal: total.kcal + kcal, protein: total.protein + protein };
    },
    { kcal: 0, protein: 0 },
  );
}

const DAY_MS = 86_400_000;

/** El día («AAAA-MM-DD») `days` días después, o antes si es negativo. */
export function shiftDay(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** «140 kcal · 18,6 g de proteína». */
export function describeNutrition({ kcal, protein }: Nutrition): string {
  return `${Math.round(kcal).toLocaleString('es-CL')} kcal · ${protein.toLocaleString('es-CL', { maximumFractionDigits: 1 })} g de proteína`;
}

/** Sin tildes ni mayúsculas, para buscar «platano» y encontrar «Plátano». */
function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

/**
 * Alimentos cuyo nombre tiene todas las palabras buscadas; primero los que empiezan con lo buscado y después por orden
 * alfabético.
 */
export function searchFoods(foods: Food[], query: string): Food[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const first = words.join(' ');
  return foods
    .map((food) => ({ food, name: normalize(food.name) }))
    .filter(({ name }) => words.every((word) => name.includes(word)))
    .sort((a, b) => Number(b.name.startsWith(first)) - Number(a.name.startsWith(first)) || a.name.localeCompare(b.name))
    .map(({ food }) => food);
}

/** Los alimentos que más veces se anotaron, de más a menos; solo los que siguen en la lista. */
export function frequentFoods(log: MealLog, foods: Food[], limit: number): Food[] {
  const counts = new Map<string, number>();
  for (const entries of Object.values(log)) for (const { food } of entries) counts.set(food.id, (counts.get(food.id) ?? 0) + 1);
  return foods
    .filter((food) => counts.has(food.id))
    .sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0))
    .slice(0, limit);
}

/**
 * Por día, lo anotado en los dos registros; si un alimento anotado está en ambos, queda el de `primary`. Se respeta el
 * orden de `primary` (la persona puede haberlo ordenado) y después van los que solo están en `other`.
 */
export function mergeMealLogs(primary: MealLog, other: MealLog): MealLog {
  const merged: MealLog = { ...other };
  for (const [day, entries] of Object.entries(primary)) {
    const ids = new Set(entries.map((entry) => entry.id));
    merged[day] = [...entries, ...(other[day] ?? []).filter((entry) => !ids.has(entry.id))];
  }
  return merged;
}

/**
 * Mueve un alimento a la posición `target` dentro de su comida. Los de las otras comidas no se mueven: los de esta
 * comida ocupan los mismos lugares del día, en el nuevo orden.
 */
export function moveEntry(entries: FoodEntry[], id: string, target: number): FoodEntry[] {
  const moving = entries.find((entry) => entry.id === id);
  if (!moving) return entries;
  const sameMeal = entries.filter((entry) => entry.meal === moving.meal && entry.id !== id);
  sameMeal.splice(Math.max(0, Math.min(target, sameMeal.length)), 0, moving);
  let next = 0;
  return entries.map((entry) => (entry.meal === moving.meal ? sameMeal[next++] : entry));
}

/** Lo de las dos listas (alimentos o comidas guardadas); con el mismo id queda el de `primary`. */
export function mergeById<T extends { id: string }>(primary: T[], other: T[]): T[] {
  const ids = new Set(primary.map((item) => item.id));
  return [...primary, ...other.filter((item) => !ids.has(item.id))];
}

/** Una comida que se repite (por ejemplo el almuerzo de siempre), para agregar todos sus alimentos con un toque. */
export interface SavedMeal {
  id: string;
  name: string;
  /** Comida en que se guardó; se ofrece en las del mismo tipo (ver `sameKind`). */
  meal: Meal;
  items: { food: Food; amount: number }[];
}

/** Desayuno y once son parecidos, igual que almuerzo y cena; las colaciones van aparte. */
const MEAL_KIND: Record<Meal, 'liviana' | 'fuerte' | 'colacion'> = {
  desayuno: 'liviana',
  once: 'liviana',
  almuerzo: 'fuerte',
  cena: 'fuerte',
  colaciones: 'colacion',
};

/** Las comidas guardadas que se ofrecen en `meal`: las guardadas en una comida del mismo tipo. */
export function savedMealsFor(saved: SavedMeal[], meal: Meal): SavedMeal[] {
  return saved.filter((item) => MEAL_KIND[item.meal] === MEAL_KIND[meal]);
}

/** Dónde se ofrece una comida guardada en esta comida, para explicarlo: «en el desayuno y la once». */
export function savedMealPlaces(meal: Meal): string {
  if (meal === 'colaciones') return 'en las colaciones';
  return MEAL_KIND[meal] === MEAL_KIND.desayuno ? 'en el desayuno y la once' : 'en el almuerzo y la cena';
}

/** kcal y proteína de una comida guardada. */
export function savedMealTotal(saved: SavedMeal): Nutrition {
  return totalOf(saved.items.map(({ food, amount }, index) => ({ id: String(index), meal: saved.meal, at: 0, food, amount })));
}
