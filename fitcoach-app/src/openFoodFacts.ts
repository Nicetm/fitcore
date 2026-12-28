import type { Food } from './domain/meals';

/**
 * Productos envasados de Open Food Facts (openfoodfacts.org, base abierta con licencia ODbL), vendidos en Chile. Se
 * usa su buscador nuevo (search.openfoodfacts.org), que responde en menos de un segundo; el antiguo (cgi/search.pl)
 * a veces no respondía en 30 segundos. Se busca solo cuando la persona lo pide y solo se envía el texto buscado.
 */
const SEARCH_URL = 'https://search.openfoodfacts.org/search';
const CHILE_FILTER = 'countries:"en:chile"';
const FIELDS = 'code,product_name,brands,nutriments,serving_quantity,quantity,product_quantity_unit';
const PAGE_SIZE = 20;
/** Caracteres con significado en la sintaxis de búsqueda (Lucene): en el texto de la persona se cambian por espacios. */
const QUERY_SYNTAX = /[+\-&|!(){}[\]^"~*?:\\/]/g;
/** Sin respuesta en este tiempo, la búsqueda se da por fallida y se avisa. */
const TIMEOUT_MS = 10_000;
const BUSY_STATUS = 503;
/** Esperas antes de cada reintento cuando Open Food Facts está copado. */
const BUSY_RETRY_DELAYS_MS = [2_000, 4_000];
const RETRY_JITTER_MS = 1_000;

export interface Product {
  code: string;
  product_name?: string;
  /** Marcas con prefijo de idioma: «xx:Wild». */
  brands?: string[];
  quantity?: string;
  product_quantity_unit?: string;
  serving_quantity?: number | string;
  nutriments?: Record<string, number | string | undefined>;
}

export class FoodSearchError extends Error {}

function numberOf(value: number | string | undefined): number | undefined {
  const number = typeof value === 'string' ? Number(value) : value;
  return number !== undefined && Number.isFinite(number) && number >= 0 ? number : undefined;
}

/** Los líquidos se venden en ml o litros; sus valores son por 100 ml. */
function isLiquid(product: Product): boolean {
  return product.product_quantity_unit === 'ml' || /\d\s*(ml|cl|l)\b/i.test(product.quantity ?? '');
}

/** El producto como alimento de la app; sin nombre, kcal o proteína por 100 g no sirve para calcular. */
export function toFood(product: Product): Food | undefined {
  const name = product.product_name?.trim();
  const kcal = numberOf(product.nutriments?.['energy-kcal_100g']);
  const protein = numberOf(product.nutriments?.proteins_100g);
  if (!name || kcal === undefined || protein === undefined) return undefined;
  const brand = product.brands?.[0]?.replace(/^[a-z]{2}:/, '').trim();
  const serving = numberOf(product.serving_quantity);
  const unit = isLiquid(product) ? 'ml' : 'g';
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

async function fetchOnce(url: string): Promise<Response> {
  try {
    return await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new FoodSearchError('No se pudo buscar en Open Food Facts. Revisa tu conexión.');
  }
}

/**
 * Open Food Facts responde 503 cuando su límite global (de todos sus usuarios) está copado, algo pasajero. Su
 * documentación pide reintentar con una espera que se duplica y un poco de azar, con un número limitado de intentos.
 */
async function fetchRetryingBusy(url: string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const response = await fetchOnce(url);
    if (response.status !== BUSY_STATUS || attempt === BUSY_RETRY_DELAYS_MS.length) return response;
    await new Promise((resolve) => setTimeout(resolve, BUSY_RETRY_DELAYS_MS[attempt] + Math.random() * RETRY_JITTER_MS));
  }
}

export async function searchProducts(query: string): Promise<Food[]> {
  const terms = query.replace(QUERY_SYNTAX, ' ').trim();
  // Sin palabras, la búsqueda traería cualquier producto de Chile.
  if (terms === '') return [];
  const params = new URLSearchParams({
    q: `${terms} ${CHILE_FILTER}`,
    page_size: String(PAGE_SIZE),
    fields: FIELDS,
  });
  const response = await fetchRetryingBusy(`${SEARCH_URL}?${params}`);
  // 429: esta persona hizo demasiadas búsquedas en poco tiempo.
  if (response.status === 429) throw new FoodSearchError('Hiciste muchas búsquedas seguidas. Espera un minuto y vuelve a intentar.');
  if (response.status === BUSY_STATUS) throw new FoodSearchError('Open Food Facts está con mucha demanda. Intenta de nuevo en un minuto.');
  if (!response.ok) throw new FoodSearchError('Open Food Facts no respondió. Intenta de nuevo en un rato.');
  const { hits } = (await response.json()) as { hits?: Product[] };
  return (hits ?? []).flatMap((product) => toFood(product) ?? []);
}
