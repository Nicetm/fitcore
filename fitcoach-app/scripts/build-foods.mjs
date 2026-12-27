/**
 * Arma `src/domain/foodCatalog.ts`, la lista de alimentos que trae la app, desde la base pública del Departamento de
 * Agricultura de EE. UU. (USDA FoodData Central, SR Legacy, abril 2018; dominio público):
 * https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip
 *
 * Uso: node scripts/build-foods.mjs <carpeta con los CSV descomprimidos>
 *
 * De cada alimento se toman las kcal (nutriente 1008) y la proteína (1003) por 100 g, y la porción por defecto de las
 * porciones caseras que publica la misma base (`food_portion.csv`). Los líquidos se registran en ml: los gramos por ml
 * salen de su porción «1 fl oz» (1 fl oz = 29,5735 ml).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ML_PER_FL_OZ = 29.5735;
const ENERGY_KCAL = '1008';
const PROTEIN = '1003';

/**
 * [fdcId, nombre en la app, porción por defecto: [patrón de la porción en inglés, cómo se dice], 'ml' si es líquido].
 * Sin porción, el valor por defecto es 100 g.
 */
const FOODS = [
  // Carnes, pescados y huevos
  [171477, 'Pollo, pechuga asada sin piel', ['^0.5 breast', '½ pechuga']],
  [171478, 'Pollo, pechuga cocida sin piel', ['^0.5 breast', '½ pechuga']],
  [172388, 'Pollo, trutro asado sin piel', ['thigh without skin', '1 trutro']],
  [172377, 'Pollo, trutro corto cocido sin piel', ['^1 drumstick', '1 trutro corto']],
  [172392, 'Pollo, alita asada sin piel', ['^1 wing', '1 alita']],
  [174032, 'Carne molida 85 % magra, cocida', ['^1 patty', '1 hamburguesa casera']],
  [174031, 'Carne molida 90 % magra, cocida', ['^3 oz', '1 porción']],
  [171791, 'Carne molida 95 % magra, cocida', ['^3 oz', '1 porción']],
  [168611, 'Vacuno, filete de falda (flank) a la parrilla', ['^3 oz', '1 porción']],
  [167821, 'Cerdo, lomo asado', ['^1 chop', '1 chuleta']],
  [168250, 'Cerdo, filete magro asado', ['^3 oz', '1 porción']],
  [171496, 'Pavo, pechuga asada', ['^3 oz', '1 porción']],
  [173863, 'Jamón laminado (96 % libre de grasa)', ['^1 slice', '1 lámina']],
  [172968, 'Vienesa', ['^1 serving', '1 vienesa']],
  [171624, 'Vienesa de pollo', ['^1 link', '1 vienesa']],
  [175168, 'Salmón cultivado, cocido', ['^3 oz', '1 porción']],
  [171994, 'Jurel, cocido', ['^3 oz', '1 porción']],
  [175177, 'Tilapia, cocida', ['^1 fillet', '1 filete']],
  [171986, 'Atún en agua, escurrido', ['^1 can', '1 lata']],
  [174217, 'Choritos, cocidos', ['^3 oz', '1 porción']],
  [175180, 'Camarones, cocidos', ['^3 oz', '1 porción']],
  [173424, 'Huevo duro', ['^1 large', '1 huevo grande']],
  [173423, 'Huevo frito', ['^1 large', '1 huevo grande']],
  [172187, 'Huevos revueltos', ['^1 large', '1 huevo grande']],
  [171287, 'Huevo crudo', ['^1 large', '1 huevo grande']],
  [172183, 'Clara de huevo', ['^1 large', '1 clara grande']],
  [173177, 'Proteína whey aislada (polvo)', ['^3 scoop', '3 medidas']],

  // Cereales, panes, legumbres y tubérculos
  [168878, 'Arroz blanco, cocido', ['^1 cup', '1 taza']],
  [169756, 'Arroz blanco, crudo', ['^1 cup', '1 taza']],
  [169704, 'Arroz integral, cocido', ['^1 cup', '1 taza']],
  [169737, 'Fideos, cocidos', ['spaghetti not packed', '1 taza']],
  [168910, 'Fideos integrales, cocidos', ['spaghetti not packed', '1 taza']],
  [168917, 'Quínoa, cocida', ['^1 cup', '1 taza']],
  [173904, 'Avena, cruda', ['^0.33 cup', '⅓ taza']],
  [171662, 'Avena cocida con agua', ['^1 cup, cooked', '1 taza']],
  [171646, 'Granola', ['^1 oz', '1 porción']],
  [174648, 'Corn flakes', ['^1 cup', '1 taza']],
  [174924, 'Pan de molde blanco', ['^1 slice = 29', '1 rebanada']],
  [172688, 'Pan de molde integral', ['^1 slice', '1 rebanada']],
  [172795, 'Pan francés', ['^1 roll', '1 pan']],
  [172796, 'Pan de hamburguesa o hot dog', ['^1 roll', '1 pan']],
  [174915, 'Pan pita', ['pita, large', '1 pita grande']],
  [167535, 'Tortilla de harina (wrap)', ['^1 tortilla', '1 tortilla']],
  [172746, 'Galletas de soda', ['^5 crackers square', '5 galletas']],
  [175009, 'Panqueque', ['6"" dia', '1 panqueque grande']],
  [170438, 'Papa cocida', ['^1 potato', '1 papa']],
  [168555, 'Puré de papas con leche y mantequilla', ['^1 cup', '1 taza']],
  [170698, 'Papas fritas (de local)', ['serving medium', '1 porción mediana']],
  [168483, 'Camote asado', ['^1 medium', '1 camote mediano']],
  [172421, 'Lentejas, cocidas', ['^1 cup', '1 taza']],
  [173757, 'Garbanzos, cocidos', ['^1 cup', '1 taza']],
  [173736, 'Porotos, cocidos', ['^1 cup', '1 taza']],
  [173735, 'Porotos negros, cocidos', ['^1 cup', '1 taza']],
  [175194, 'Porotos rojos, cocidos', ['^1 cup', '1 taza']],
  [169999, 'Choclo, cocido', ['ear medium', '1 choclo mediano']],
  [169214, 'Choclo en conserva, escurrido', ['^1 cup', '1 taza']],
  [170017, 'Arvejas, cocidas', ['^0.5 cup', '½ taza']],

  // Lácteos
  [171265, 'Leche entera', ['^1 cup', '1 taza'], 'ml'],
  [171267, 'Leche semidescremada (2 %)', ['^1 cup', '1 taza'], 'ml'],
  [171269, 'Leche descremada', ['^1 cup', '1 taza'], 'ml'],
  [171284, 'Yogur natural entero', ['container \\(6 oz\\)', '1 pote']],
  [170886, 'Yogur natural bajo en grasa', ['container \\(6 oz\\)', '1 pote']],
  [171304, 'Yogur griego natural entero'],
  [170894, 'Yogur griego natural descremado', ['^1 container', '1 pote']],
  [172223, 'Queso fresco', ['^1 cup', '1 taza desmenuzado']],
  [171241, 'Queso gauda', ['^1 oz', '1 porción']],
  [170845, 'Queso mozzarella', ['^1 oz', '1 porción']],
  [170847, 'Queso mozzarella semidescremado', ['^1 oz', '1 porción']],
  [172182, 'Queso cottage (2 % grasa)', ['^4 oz', '1 porción']],
  [173418, 'Queso crema', ['^1 tbsp = 14.5', '1 cucharada']],
  [171247, 'Queso parmesano rallado', ['^1 tbsp', '1 cucharada']],
  [173410, 'Mantequilla', ['^1 pat', '1 porción para el pan']],
  [171257, 'Crema ácida', ['^1 tbsp', '1 cucharada']],
  [167575, 'Helado de vainilla', ['^1 serving', '½ taza']],

  // Frutas
  [173944, 'Plátano', ['^1 medium', '1 plátano mediano']],
  [171688, 'Manzana con cáscara', ['^1 medium', '1 manzana mediana']],
  [169097, 'Naranja', ['^1 fruit', '1 naranja']],
  [169105, 'Mandarina', ['^1 medium', '1 mandarina mediana']],
  [167762, 'Frutillas', ['^1 cup, whole', '1 taza']],
  [174683, 'Uvas', ['^10 grapes', '10 uvas']],
  [168153, 'Kiwi', ['^1 fruit', '1 kiwi']],
  [169124, 'Piña', ['^1 cup', '1 taza en trozos']],
  [169910, 'Mango', ['^1 cup', '1 taza en trozos']],
  [169928, 'Durazno', ['^1 medium', '1 durazno mediano']],
  [167776, 'Pera', ['^1 medium', '1 pera mediana']],
  [167765, 'Sandía', ['^1 cup, diced', '1 taza en cubos']],
  [169092, 'Melón calameño', ['^1 cup, cubes', '1 taza en cubos']],
  [171719, 'Cerezas', ['^1 cup, without pits', '1 taza']],
  [169949, 'Ciruela', ['^1 fruit', '1 ciruela']],
  [171711, 'Arándanos', ['^1 cup', '1 taza']],
  [167746, 'Limón (pulpa)', ['^1 fruit \\(2-1/8', '1 limón']],
  [171705, 'Palta', ['^1 NLEA', '1 porción']],

  // Verduras
  [170457, 'Tomate', ['^1 medium', '1 tomate mediano']],
  [169248, 'Lechuga', ['^1 cup shredded', '1 taza picada']],
  [170000, 'Cebolla', ['^1 medium', '1 cebolla mediana']],
  [170393, 'Zanahoria', ['^1 medium', '1 zanahoria mediana']],
  [170108, 'Pimentón rojo', ['^1 medium', '1 pimentón mediano']],
  [169967, 'Brócoli, cocido', ['^0.5 cup', '½ taza']],
  [170397, 'Coliflor, cocida', ['^0.5 cup', '½ taza']],
  [169141, 'Porotos verdes, cocidos', ['^1 cup', '1 taza']],
  [169292, 'Zapallo italiano, cocido', ['^1 cup', '1 taza']],
  [169296, 'Zapallo camote, asado', ['^1 cup', '1 taza en cubos']],
  [168462, 'Espinaca, cruda', ['^1 cup', '1 taza']],
  [168409, 'Pepino con cáscara', ['^0.5 cup', '½ taza en rodajas']],
  [169251, 'Champiñones', ['^0.5 cup', '½ taza']],
  [169975, 'Repollo', ['^1 cup, shredded', '1 taza picado']],
  [169146, 'Betarraga, cocida', ['^0.5 cup', '½ taza']],
  [169988, 'Apio', ['stalk, medium', '1 tallo']],
  [169230, 'Ajo', ['^1 clove', '1 diente']],

  // Grasas, frutos secos y salsas
  [171413, 'Aceite de oliva', ['^1 tablespoon', '1 cucharada']],
  [172336, 'Aceite de canola', ['^1 tbsp', '1 cucharada']],
  [171025, 'Aceite de maravilla', ['^1 tbsp', '1 cucharada']],
  [171009, 'Mayonesa', ['^1 tbsp', '1 cucharada']],
  [168556, 'Kétchup', ['^1 tbsp', '1 cucharada']],
  [172234, 'Mostaza', ['^1 tsp', '1 cucharadita']],
  [169094, 'Aceitunas negras', ['^1 tbsp', '1 cucharada']],
  [170567, 'Almendras', ['^1 oz', '1 puñado (23 almendras)']],
  [170187, 'Nueces', ['^1 oz', '1 puñado (14 mitades)']],
  [173806, 'Maní tostado sin sal', ['^1 oz', '1 puñado']],
  [172470, 'Mantequilla de maní', ['^2 tbsp', '2 cucharadas']],
  [174289, 'Hummus', ['^1 tbsp', '1 cucharada']],

  // Dulces y snacks
  [169655, 'Azúcar', ['^1 tsp', '1 cucharadita']],
  [169640, 'Miel', ['^1 tbsp', '1 cucharada']],
  [169641, 'Mermelada', ['^1 tbsp', '1 cucharada']],
  [167587, 'Chocolate de leche', ['^1 bar \\(1.55 oz\\)', '1 barra']],
  [172716, 'Galletas con chips de chocolate', ['average weight', '1 galleta']],
  [172697, 'Torta de chocolate sin cobertura', ['^1 piece', '1 trozo']],
  [174992, 'Donut glaseado', ['^1 doughnut', '1 donut']],
  [169677, 'Papas fritas de bolsa', ['^22 chips', '1 porción (22 papas)']],
  [167959, 'Cabritas sin aceite', ['^1 cup', '1 taza']],
  [170317, 'Pizza de queso', ['^1 serving 9 servings', '1 trozo']],

  // Bebidas
  [174852, 'Bebida cola', ['12 fl oz', '1 lata'], 'ml'],
  [169098, 'Jugo de naranja natural', ['^1 cup', '1 vaso'], 'ml'],
  [169044, 'Jugo de naranja envasado', ['^1 cup', '1 vaso'], 'ml'],
  [171890, 'Café', ['^1 cup', '1 taza'], 'ml'],
  [171891, 'Café espresso', ['^1 fl oz', '1 espresso'], 'ml'],
  [173227, 'Té', ['^1 cup', '1 taza'], 'ml'],
  [168746, 'Cerveza', ['^1 can', '1 lata'], 'ml'],
  [173190, 'Vino tinto', ['^1 serving', '1 copa'], 'ml'],
  [174837, 'Vino blanco', ['^1 serving', '1 copa'], 'ml'],
];

function readCsv(dir, file) {
  return readFileSync(join(dir, file), 'utf8')
    .split('\n')
    .slice(1)
    .filter(Boolean)
    .map((line) => line.trim().slice(1, -1).split('","'));
}

const dir = process.argv[2];
if (!dir) throw new Error('Falta la carpeta con los CSV de SR Legacy.');

const ids = new Set(FOODS.map(([id]) => String(id)));
const units = new Map(readCsv(dir, 'measure_unit.csv').map(([id, name]) => [id, name]));
const nutrients = new Map();
for (const [, fdcId, nutrientId, amount] of readCsv(dir, 'food_nutrient.csv')) {
  if (!ids.has(fdcId) || (nutrientId !== ENERGY_KCAL && nutrientId !== PROTEIN)) continue;
  nutrients.set(`${fdcId}:${nutrientId}`, Number(amount));
}
const portions = new Map();
for (const [, fdcId, , amount, unitId, description, modifier, grams] of readCsv(dir, 'food_portion.csv')) {
  if (!ids.has(fdcId)) continue;
  const unit = units.get(unitId);
  const text = [amount, unit === 'undetermined' ? '' : unit, description, modifier].filter(Boolean).join(' ');
  portions.set(fdcId, [...(portions.get(fdcId) ?? []), { text: `${text} = ${grams}`, grams: Number(grams) }]);
}

function findPortion(fdcId, pattern) {
  const regex = new RegExp(pattern);
  const portion = (portions.get(fdcId) ?? []).find(({ text }) => regex.test(text));
  if (!portion) throw new Error(`Sin porción «${pattern}» para ${fdcId}.`);
  return portion.grams;
}

const catalog = FOODS.map(([id, name, portion, unit = 'g']) => {
  const fdcId = String(id);
  const kcal = nutrients.get(`${fdcId}:${ENERGY_KCAL}`);
  const protein = nutrients.get(`${fdcId}:${PROTEIN}`);
  if (kcal === undefined || protein === undefined) throw new Error(`Sin kcal o proteína para ${fdcId}.`);
  const grams = portion ? findPortion(fdcId, portion[0]) : 100;
  const food = { id: `usda-${fdcId}`, name, kcal, protein, unit, portion: portion ? portion[1] : '100 g' };
  if (unit === 'g') return { ...food, amount: grams };
  const gramsPerMl = Math.round((findPortion(fdcId, '^1 fl oz') / ML_PER_FL_OZ) * 1000) / 1000;
  return { ...food, gramsPerMl, amount: Math.round(grams / gramsPerMl) };
});

const out = `// Generado por scripts/build-foods.mjs desde USDA FoodData Central (SR Legacy, abril 2018). No editar a mano.
import type { Food } from './meals';

export const FOOD_CATALOG: Food[] = ${JSON.stringify(catalog, null, 2)};
`;
writeFileSync(new URL('../src/domain/foodCatalog.ts', import.meta.url), out);
console.log(`${catalog.length} alimentos.`);
