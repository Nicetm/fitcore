import type { Food } from './domain/meals';

/**
 * Productos envasados de Open Food Facts (openfoodfacts.org, base abierta con licencia ODbL), vendidos en Chile. Se
 * busca solo cuando la persona lo pide: la API acepta pocas búsquedas por minuto. Solo se envía el texto buscado.
 */
const SEARCH_URL = 'https://world.openfoodfacts.org/cgi/search.pl';
const FIELDS = 'code,product_name,brands,nutriments,serving_quantity,quantity';
const PAGE_SIZE = 20;
/** Sin respuesta en este tiempo, la búsqueda se da por fallida y se avisa. */
const TIMEOUT_MS = 10_000;

export interface Product {
  code: string;
  product_name?: string;
  brands?: string;
  quantity?: string;
  serving_quantity?: number | string;
  nutriments?: Record<string, number | string | undefined>;
}

export class FoodSearchError extends Error {}

function numberOf(value: number | string | undefined): number | undefined {
  const number = typeof value === 'string' ? Number(value) : value;
  return number !== undefined && Number.isFinite(number) && number >= 0 ? number : undefined;
}

/** Los líquidos se venden en ml o litros; sus valores son por 100 ml. */
function isLiquid(quantity: string | undefined): boolean {
  return /\d\s*(ml|cl|l)\b/i.test(quantity ?? '');
}

/** El producto como alimento de la app; sin nombre, kcal o proteína por 100 g no sirve para calcular. */
export function toFood(product: Product): Food | undefined {
  const name = product.product_name?.trim();
  const kcal = numberOf(product.nutriments?.['energy-kcal_100g']);
  const protein = numberOf(product.nutriments?.proteins_100g);
  if (!name || kcal === undefined || protein === undefined) return undefined;
  const brand = product.brands?.split(',')[0]?.trim();
  const serving = numberOf(product.serving_quantity);
  const unit = isLiquid(product.quantity) ? 'ml' : 'g';
  return {
    id: `off-${product.code}`,
    name: brand ? `${name} (${brand})` : name,
    kcal,
    protein,
    unit,
    amount: serving && serving > 0 ? Math.round(serving) : 100,
    portion: serving && serving > 0 ? '1 porción' : `100 ${unit}`,
  };
}

export async function searchProducts(query: string): Promise<Food[]> {
  const params = new URLSearchParams({
    search_terms: query,
    search_simple: '1',
    json: '1',
    page_size: String(PAGE_SIZE),
    countries_tags_en: 'chile',
    fields: FIELDS,
  });
  let response: Response;
  try {
    response = await fetch(`${SEARCH_URL}?${params}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new FoodSearchError('No se pudo buscar en Open Food Facts. Revisa tu conexión.');
  }
  // Open Food Facts responde 429 o 503 cuando recibe más búsquedas por minuto de las que acepta.
  if (response.status === 429 || response.status === 503) {
    throw new FoodSearchError('Open Food Facts está recibiendo muchas búsquedas. Espera un minuto y vuelve a intentar.');
  }
  if (!response.ok) throw new FoodSearchError('Open Food Facts no respondió. Intenta de nuevo en un rato.');
  const { products } = (await response.json()) as { products?: Product[] };
  return (products ?? []).flatMap((product) => toFood(product) ?? []);
}
