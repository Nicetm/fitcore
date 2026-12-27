import { describe, expect, it } from 'vitest';
import { FOOD_CATALOG } from './foodCatalog';
import {
  frequentFoods,
  mergeById,
  mergeMealLogs,
  moveEntry,
  nutritionOf,
  savedMealsFor,
  savedMealTotal,
  searchFoods,
  shiftDay,
  totalOf,
  type Food,
  type FoodEntry,
  type SavedMeal,
} from './meals';

const chicken: Food = { id: 'pollo', name: 'Pollo, pechuga asada sin piel', kcal: 165, protein: 31, unit: 'g', amount: 86, portion: '½ pechuga' };
const cola: Food = { id: 'cola', name: 'Bebida cola', kcal: 42, protein: 0, unit: 'ml', gramsPerMl: 1.038, amount: 356, portion: '1 lata' };
const label: Food = { id: 'propio', name: 'Jugo en caja', kcal: 40, protein: 0, unit: 'ml', amount: 200, portion: '200 ml' };

function entry(id: string, food: Food, amount: number, at = 0): FoodEntry {
  return { id, meal: 'almuerzo', at, amount, food };
}

describe('nutritionOf', () => {
  it('usa los valores por 100 g según los gramos', () => {
    expect(nutritionOf(chicken, 55)).toEqual({ kcal: 90.75, protein: 17.05 });
  });

  it('pasa los ml a gramos en los líquidos de la lista', () => {
    expect(nutritionOf(cola, 100).kcal).toBeCloseTo(43.6, 1);
  });

  it('en un líquido creado por la persona usa los valores por 100 ml', () => {
    expect(nutritionOf(label, 200).kcal).toBe(80);
  });
});

describe('totalOf', () => {
  it('suma lo anotado', () => {
    expect(totalOf([entry('a', chicken, 100), entry('b', chicken, 100)])).toEqual({ kcal: 330, protein: 62 });
  });
});

describe('searchFoods', () => {
  it('encuentra sin tildes y con todas las palabras', () => {
    expect(searchFoods(FOOD_CATALOG, 'platano').map((food) => food.name)).toEqual(['Plátano']);
    expect(searchFoods(FOOD_CATALOG, 'pollo trutro').every((food) => food.name.includes('trutro'))).toBe(true);
  });

  it('pone primero los que empiezan con lo buscado', () => {
    expect(searchFoods(FOOD_CATALOG, 'arroz')[0].name.startsWith('Arroz')).toBe(true);
  });

  it('sin texto no muestra nada', () => {
    expect(searchFoods(FOOD_CATALOG, '  ')).toEqual([]);
  });
});

describe('frequentFoods', () => {
  it('ordena por veces anotado', () => {
    const log = { '2026-12-27': [entry('a', cola, 350), entry('b', chicken, 100), entry('c', chicken, 100)] };
    expect(frequentFoods(log, [cola, chicken], 5).map((food) => food.id)).toEqual(['pollo', 'cola']);
  });
});

describe('mergeMealLogs', () => {
  it('junta por día sin repetir, deja lo del teléfono y respeta su orden', () => {
    const phone = { '2026-12-27': [entry('a', chicken, 120, 2)] };
    const cloud = { '2026-12-27': [entry('a', chicken, 80, 2), entry('b', cola, 350, 1)], '2026-12-26': [entry('c', cola, 350)] };
    const merged = mergeMealLogs(phone, cloud);
    expect(merged['2026-12-27'].map(({ id, amount }) => [id, amount])).toEqual([
      ['a', 120],
      ['b', 350],
    ]);
    expect(merged['2026-12-26']).toHaveLength(1);
  });
});

describe('moveEntry', () => {
  const dinner = (id: string): FoodEntry => ({ ...entry(id, chicken, 10), meal: 'cena' });
  const day = [entry('a', chicken, 10), dinner('x'), entry('b', chicken, 10), entry('c', cola, 10)];

  it('sube un alimento dentro de su comida sin mover los de otra', () => {
    expect(moveEntry(day, 'c', 0).map(({ id }) => id)).toEqual(['c', 'x', 'a', 'b']);
  });

  it('baja un alimento y limita la posición', () => {
    expect(moveEntry(day, 'a', 9).map(({ id }) => id)).toEqual(['b', 'x', 'c', 'a']);
  });
});

describe('savedMealsFor', () => {
  const saved = (id: string, meal: SavedMeal['meal']): SavedMeal => ({ id, name: id, meal, items: [{ food: chicken, amount: 55 }] });
  const all = [saved('a', 'almuerzo'), saved('d', 'desayuno'), saved('c', 'colaciones')];

  it('ofrece lo del almuerzo en la cena y lo del desayuno en la once', () => {
    expect(savedMealsFor(all, 'cena').map(({ id }) => id)).toEqual(['a']);
    expect(savedMealsFor(all, 'once').map(({ id }) => id)).toEqual(['d']);
    expect(savedMealsFor(all, 'colaciones').map(({ id }) => id)).toEqual(['c']);
  });

  it('suma sus alimentos', () => {
    expect(savedMealTotal(all[0]).kcal).toBeCloseTo(90.75);
  });
});

describe('mergeById', () => {
  it('junta sin repetir y deja lo de primary', () => {
    expect(mergeById([{ id: 'a', v: 1 }], [{ id: 'a', v: 2 }, { id: 'b', v: 3 }])).toEqual([
      { id: 'a', v: 1 },
      { id: 'b', v: 3 },
    ]);
  });
});

describe('shiftDay', () => {
  it('cruza meses y años', () => {
    expect(shiftDay('2027-01-01', -1)).toBe('2026-12-31');
    expect(shiftDay('2026-02-28', 1)).toBe('2026-03-01');
  });
});
