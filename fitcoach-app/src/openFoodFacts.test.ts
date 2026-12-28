import { afterEach, describe, expect, it, vi } from 'vitest';
import { searchProducts, toFood } from './openFoodFacts';

const BAR = { code: '1', product_name: 'Barra', nutriments: { 'energy-kcal_100g': 380, proteins_100g: 30 } };

function respond(status: number) {
  return new Response(JSON.stringify({ hits: [BAR] }), { status });
}

describe('searchProducts', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('reintenta cuando Open Food Facts responde 503 y entrega lo que llega después', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn().mockResolvedValueOnce(respond(503)).mockResolvedValueOnce(respond(200));
    vi.stubGlobal('fetch', fetch);
    const search = searchProducts('barra');
    await vi.runAllTimersAsync();
    await expect(search).resolves.toMatchObject([{ id: 'off-1' }]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('deja de reintentar después de 3 intentos copados', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn().mockImplementation(() => Promise.resolve(respond(503)));
    vi.stubGlobal('fetch', fetch);
    const search = searchProducts('barra');
    const failed = expect(search).rejects.toThrow('mucha demanda');
    await vi.runAllTimersAsync();
    await failed;
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('busca en Chile y quita del texto los signos de la sintaxis de búsqueda', async () => {
    const fetch = vi.fn().mockResolvedValue(respond(200));
    vi.stubGlobal('fetch', fetch);
    await searchProducts('barra: "proteína"');
    const url = new URL(fetch.mock.calls[0][0] as string);
    expect(url.searchParams.get('q')).toBe('barra   proteína countries:"en:chile"');
  });

  it('no busca si el texto queda sin palabras', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    await expect(searchProducts('??')).resolves.toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('no reintenta si la persona pasó su límite de búsquedas por minuto', async () => {
    const fetch = vi.fn().mockResolvedValue(respond(429));
    vi.stubGlobal('fetch', fetch);
    await expect(searchProducts('barra')).rejects.toThrow('muchas búsquedas seguidas');
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe('toFood', () => {
  it('usa los valores por 100 g y la porción del envase', () => {
    expect(
      toFood({
        code: '7804673910078',
        product_name: 'Wild Protein Sabor Chocolate',
        brands: ['xx:Wild', 'xx:Otra'],
        quantity: '5 barras',
        serving_quantity: 45,
        nutriments: { 'energy-kcal_100g': 373.3, proteins_100g: 33.4 },
      }),
    ).toEqual({ id: 'off-7804673910078', name: 'Wild Protein Sabor Chocolate (Wild)', kcal: 373.3, protein: 33.4, unit: 'g', amount: 45, portion: '1 porción' });
  });

  it('mide en ml los productos que se venden en ml o litros', () => {
    const food = toFood({ code: '1', product_name: 'Jugo', quantity: '1,5 L', nutriments: { 'energy-kcal_100g': 40, proteins_100g: 0 } });
    expect(food).toMatchObject({ unit: 'ml', amount: 100, portion: '100 ml' });
    const drink = toFood({ code: '4', product_name: 'Bebida', product_quantity_unit: 'ml', nutriments: { 'energy-kcal_100g': 3, proteins_100g: 0 } });
    expect(drink).toMatchObject({ unit: 'ml' });
  });

  it('descarta productos sin calorías o sin proteína', () => {
    expect(toFood({ code: '2', product_name: 'Sin datos', nutriments: { proteins_100g: 3 } })).toBeUndefined();
    expect(toFood({ code: '3', product_name: 'Sin proteína', nutriments: { 'energy-kcal_100g': 100 } })).toBeUndefined();
  });
});
