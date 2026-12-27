import { describe, expect, it } from 'vitest';
import { toFood } from './openFoodFacts';

describe('toFood', () => {
  it('usa los valores por 100 g y la porción del envase', () => {
    expect(
      toFood({
        code: '7804673910078',
        product_name: 'Wild Protein Sabor Chocolate',
        brands: 'Wild, Otra',
        quantity: '5 barras',
        serving_quantity: 45,
        nutriments: { 'energy-kcal_100g': 373.3, proteins_100g: 33.4 },
      }),
    ).toEqual({ id: 'off-7804673910078', name: 'Wild Protein Sabor Chocolate (Wild)', kcal: 373.3, protein: 33.4, unit: 'g', amount: 45, portion: '1 porción' });
  });

  it('mide en ml los productos que se venden en ml o litros', () => {
    const food = toFood({ code: '1', product_name: 'Jugo', quantity: '1,5 L', nutriments: { 'energy-kcal_100g': 40, proteins_100g: 0 } });
    expect(food).toMatchObject({ unit: 'ml', amount: 100, portion: '100 ml' });
  });

  it('descarta productos sin calorías o sin proteína', () => {
    expect(toFood({ code: '2', product_name: 'Sin datos', nutriments: { proteins_100g: 3 } })).toBeUndefined();
    expect(toFood({ code: '3', product_name: 'Sin proteína', nutriments: { 'energy-kcal_100g': 100 } })).toBeUndefined();
  });
});
