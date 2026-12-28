import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { parseDecimal } from '@fitcore/training/ui/format';
import { Sheet } from '@fitcore/training/ui/Sheet';
import { useState } from 'react';
import {
  AMOUNT_STEP,
  describeNutrition,
  MAX_AMOUNT,
  MEAL_LABELS,
  nutritionOf,
  savedMealTotal,
  searchFoods,
  totalOf,
  type Food,
  type FoodEntry,
  type FoodUnit,
  type Meal,
  type SavedMeal,
} from '../domain/meals';
import { FoodSearchError, searchProducts } from '../openFoodFacts';
import { NumberField } from './NumberField';

/** Resultados que se muestran al buscar: con más conviene escribir algo más preciso. */
const MAX_RESULTS = 30;
const UNITS: FoodUnit[] = ['g', 'ml'];
/** Valores máximos por 100 g o ml que se aceptan al crear un alimento (el aceite, lo más calórico, tiene 884 kcal). */
const MAX_KCAL_PER_100 = 900;
const MAX_PROTEIN_PER_100 = 100;

/** Los valores de los líquidos creados por la persona son por 100 ml; los de la lista, por 100 g. */
function per100(food: Pick<Food, 'unit' | 'gramsPerMl'>): string {
  return food.unit === 'ml' && food.gramsPerMl === undefined ? '100 ml' : '100 g';
}

/** Búsqueda en Open Food Facts de un texto: en curso, con productos o con el error para mostrar. */
type OnlineSearch = { query: string } & ({ status: 'loading' } | { status: 'done'; products: Food[] } | { status: 'error'; message: string });

interface AddFoodSheetProps {
  meal: Meal;
  /** La lista incluida y los alimentos creados por la persona. */
  foods: Food[];
  /** Los que más usa, para elegirlos sin escribir. */
  frequent: Food[];
  onAdd: (food: Food, amount: number) => void;
  onCreate: (food: Omit<Food, 'id'>, amount: number) => void;
  /** Comidas guardadas que se ofrecen en esta comida. */
  saved: SavedMeal[];
  onAddSaved: (saved: SavedMeal) => void;
  onRemoveSaved: (id: string) => void;
  onClose: () => void;
}

/**
 * Agregar a una comida: una comida guardada con un toque, o un alimento que se busca escribiendo, se elige y se ajusta
 * su cantidad; si no está, se crea.
 */
export function AddFoodSheet({ meal, foods, frequent, onAdd, onCreate, saved, onAddSaved, onRemoveSaved, onClose }: AddFoodSheetProps) {
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<Food>();
  const [creating, setCreating] = useState(false);
  const [online, setOnline] = useState<OnlineSearch>();
  const [previewing, setPreviewing] = useState<SavedMeal>();
  const eyebrow = MEAL_LABELS[meal];

  if (previewing) {
    return (
      <SavedMealSheet
        saved={previewing}
        eyebrow={eyebrow}
        onAdd={() => onAddSaved(previewing)}
        onRemove={() => {
          onRemoveSaved(previewing.id);
          setPreviewing(undefined);
        }}
        onClose={onClose}
      />
    );
  }
  if (chosen) {
    return <AmountSheet food={chosen} amount={chosen.amount} eyebrow={eyebrow} actionLabel="Agregar" onSave={(amount) => onAdd(chosen, amount)} onClose={onClose} />;
  }
  if (creating) return <CreateFoodSheet name={query.trim()} eyebrow={eyebrow} onSave={onCreate} onClose={onClose} />;

  const text = query.trim();
  const searching = text !== '';
  const shown = searching ? searchFoods(foods, query).slice(0, MAX_RESULTS) : frequent;
  const known = new Set(shown.map(({ id }) => id));
  const searchOnline = () => {
    setOnline({ query: text, status: 'loading' });
    searchProducts(text).then(
      (products) => setOnline({ query: text, status: 'done', products: products.filter(({ id }) => !known.has(id)) }),
      (error: unknown) => setOnline({ query: text, status: 'error', message: error instanceof FoodSearchError ? error.message : 'No se pudo buscar. Intenta de nuevo.' }),
    );
  };
  // Los resultados de internet son de lo que se buscó: al cambiar el texto se vuelve a ofrecer la búsqueda.
  const current = online?.query === text ? online : undefined;
  return (
    <Sheet eyebrow={eyebrow} title="Agregar alimento" onClose={onClose}>
      <input
        className="text-field food-search"
        type="search"
        placeholder="Busca un alimento, por ejemplo arroz"
        aria-label="Buscar alimento"
        autoFocus
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {!searching && saved.length > 0 && (
        <>
          <p className="eyebrow sheet-label">Tus comidas guardadas</p>
          <div className="menu-list">
            {saved.map((item) => (
              <button key={item.id} type="button" className="menu-item" onClick={() => setPreviewing(item)}>
                <strong>{item.name}</strong>
                <span className="muted small">
                  {item.items.length} {item.items.length === 1 ? 'alimento' : 'alimentos'} · {Math.round(savedMealTotal(item).kcal).toLocaleString('es-CL')} kcal
                </span>
              </button>
            ))}
          </div>
        </>
      )}
      {!searching && frequent.length > 0 && <p className="eyebrow sheet-label">Los que más usas</p>}
      {searching && shown.length === 0 && <p className="muted small spaced">No está en la lista. Búscalo en Open Food Facts o créalo con los datos de su etiqueta.</p>}
      <div className="menu-list food-results">
        {shown.map((food) => (
          <FoodOption key={food.id} food={food} onChoose={() => setChosen(food)} />
        ))}
        {searching && (!current || current.status === 'error') && (
          <button type="button" className="menu-item" onClick={searchOnline}>
            <strong>
              {current ? 'Volver a buscar' : 'Buscar'} «{text}» en productos envasados
            </strong>
            <span className="muted small">Marcas vendidas en Chile, en Open Food Facts (necesita internet)</span>
          </button>
        )}
        {current?.status === 'loading' && (
          <div className="menu-item food-loading" role="status">
            <span className="spinner" aria-hidden="true" />
            <span className="food-loading-text">
              <strong>Buscando «{text}» en productos envasados…</strong>
              <span className="muted small">Espera un momento, puede tardar unos segundos.</span>
            </span>
          </div>
        )}
      </div>
      {current?.status === 'error' && <p className="banner">{current.message}</p>}
      {current?.status === 'done' && (
        <>
          <p className="eyebrow sheet-label">Productos envasados</p>
          {current.products.length === 0 ? (
            <p className="muted small">No hay productos con «{text}» y sus calorías en Open Food Facts.</p>
          ) : (
            <div className="menu-list">
              {current.products.map((food) => (
                <FoodOption key={food.id} food={food} onChoose={() => setChosen(food)} />
              ))}
            </div>
          )}
          <p className="muted small spaced">Datos de Open Food Facts (openfoodfacts.org), con licencia ODbL. Revisa que coincidan con la etiqueta.</p>
        </>
      )}
      {searching && (
        <div className="menu-list food-results">
          <button type="button" className="menu-item" onClick={() => setCreating(true)}>
            <strong>Crear «{text}»</strong>
            <span className="muted small">Con las calorías y la proteína de su etiqueta</span>
          </button>
        </div>
      )}
    </Sheet>
  );
}

function FoodOption({ food, onChoose }: { food: Food; onChoose: () => void }) {
  return (
    <button type="button" className="menu-item" onClick={onChoose}>
      <strong>{food.name}</strong>
      <span className="muted small">
        {food.portion} ({food.amount} {food.unit}) · {Math.round(nutritionOf(food, food.amount).kcal)} kcal
      </span>
    </button>
  );
}

interface AmountSheetProps {
  food: Food;
  amount: number;
  eyebrow: string;
  actionLabel: string;
  onSave: (amount: number) => void;
  /** Solo al editar uno ya anotado. */
  onRemove?: () => void;
  onClose: () => void;
}

/** Cantidad de un alimento: parte en la porción típica (o en lo anotado) y se ajusta con − y + o escribiendo. */
export function AmountSheet({ food, amount, eyebrow, actionLabel, onSave, onRemove, onClose }: AmountSheetProps) {
  const [value, setValue] = useState(String(amount));
  const parsed = parseDecimal(value);
  const valid = parsed !== undefined && parsed > 0 && parsed <= MAX_AMOUNT;
  return (
    <Sheet
      eyebrow={eyebrow}
      title={food.name}
      subtitle={`Por ${per100(food)}: ${describeNutrition(food)}. Porción típica: ${food.portion} (${food.amount} ${food.unit}).`}
      onClose={onClose}
      action={<ActionButton icon="check" label={actionLabel} width="grow" disabled={!valid} onClick={() => parsed !== undefined && onSave(parsed)} />}
    >
      <div className="sheet-form-fields">
        <NumberField label={`Cantidad (${food.unit})`} value={value} example={food.amount} min={1} max={MAX_AMOUNT} step={AMOUNT_STEP} onChange={setValue} />
        <p className="item-text">{valid ? describeNutrition(nutritionOf(food, parsed)) : `Escribe una cantidad entre 1 y ${MAX_AMOUNT} ${food.unit}.`}</p>
        {onRemove && <ActionButton variant="ghost" icon="close" label="Quitar de la comida" onClick={onRemove} />}
      </div>
    </Sheet>
  );
}

interface SavedMealSheetProps {
  saved: SavedMeal;
  eyebrow: string;
  onAdd: () => void;
  onRemove: () => void;
  onClose: () => void;
}

/** Lo que trae una comida guardada, antes de agregarla; también se borra desde aquí. */
function SavedMealSheet({ saved, eyebrow, onAdd, onRemove, onClose }: SavedMealSheetProps) {
  return (
    <Sheet
      eyebrow={eyebrow}
      title={saved.name}
      subtitle={`${describeNutrition(savedMealTotal(saved))}. Después puedes cambiar la cantidad de cada alimento.`}
      onClose={onClose}
      action={<ActionButton icon="plus" label="Agregar" width="grow" onClick={onAdd} />}
    >
      <ul className="info-list">
        {saved.items.map(({ food, amount }, index) => (
          <li key={index} className="day-exercise">
            <span className="item-text">{food.name}</span>
            <span className="muted small">
              {amount.toLocaleString('es-CL')} {food.unit} · {describeNutrition(nutritionOf(food, amount))}
            </span>
          </li>
        ))}
      </ul>
      <ActionButton variant="ghost" icon="close" label="Borrar comida guardada" onClick={onRemove} />
    </Sheet>
  );
}

interface SaveMealSheetProps {
  meal: Meal;
  entries: FoodEntry[];
  onSave: (name: string) => void;
  onClose: () => void;
}

/** Guardar lo anotado en una comida con un nombre, para agregarlo otro día con un toque. */
export function SaveMealSheet({ meal, entries, onSave, onClose }: SaveMealSheetProps) {
  const [name, setName] = useState('');
  const offeredIn = meal === 'colaciones' ? 'en las colaciones' : meal === 'desayuno' || meal === 'once' ? 'en el desayuno y la once' : 'en el almuerzo y la cena';
  return (
    <Sheet
      eyebrow={MEAL_LABELS[meal]}
      title="Guardar esta comida"
      subtitle={`${entries.length} ${entries.length === 1 ? 'alimento' : 'alimentos'} · ${describeNutrition(totalOf(entries))}. La tendrás a mano ${offeredIn}.`}
      onClose={onClose}
      action={<ActionButton icon="check" label="Guardar" width="grow" disabled={name.trim() === ''} onClick={() => onSave(name.trim())} />}
    >
      <label className="field">
        <span className="eyebrow">Nombre</span>
        <input className="text-field" placeholder="Por ejemplo: Almuerzo de pollo" maxLength={60} value={name} onChange={(event) => setName(event.target.value)} />
      </label>
    </Sheet>
  );
}

interface CreateFoodSheetProps {
  name: string;
  eyebrow: string;
  onSave: (food: Omit<Food, 'id'>, amount: number) => void;
  onClose: () => void;
}

/** Alimento que no está en la lista: la persona copia sus valores de la etiqueta y queda guardado para la próxima vez. */
function CreateFoodSheet({ name: initialName, eyebrow, onSave, onClose }: CreateFoodSheetProps) {
  const [name, setName] = useState(initialName);
  const [unit, setUnit] = useState<FoodUnit>('g');
  const [kcal, setKcal] = useState('');
  const [protein, setProtein] = useState('');
  const [amount, setAmount] = useState('100');
  const [error, setError] = useState<string>();

  const save = () => {
    const kcalValue = parseDecimal(kcal);
    const proteinValue = parseDecimal(protein);
    const amountValue = parseDecimal(amount);
    if (name.trim() === '') return setError('Escribe el nombre del alimento.');
    if (kcalValue === undefined || kcalValue < 0 || kcalValue > MAX_KCAL_PER_100) {
      return setError(`Escribe las kcal por 100 ${unit}, entre 0 y ${MAX_KCAL_PER_100}.`);
    }
    if (proteinValue === undefined || proteinValue < 0 || proteinValue > MAX_PROTEIN_PER_100) {
      return setError(`Escribe los gramos de proteína por 100 ${unit}, entre 0 y ${MAX_PROTEIN_PER_100}.`);
    }
    if (amountValue === undefined || amountValue <= 0 || amountValue > MAX_AMOUNT) return setError(`Escribe cuánto comiste, entre 1 y ${MAX_AMOUNT} ${unit}.`);
    onSave({ name: name.trim(), kcal: kcalValue, protein: proteinValue, unit, amount: amountValue, portion: `${amountValue} ${unit}` }, amountValue);
  };

  return (
    <Sheet
      eyebrow={eyebrow}
      title="Crear alimento"
      subtitle="Copia los valores de la etiqueta. Queda guardado para la próxima vez."
      onClose={onClose}
      action={<ActionButton icon="check" label="Guardar" width="grow" onClick={save} />}
    >
      <div className="sheet-form-fields">
        <label className="field">
          <span className="eyebrow">Nombre</span>
          <input className="text-field" value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <div className="field">
          <span className="eyebrow">Se mide en</span>
          <div className="segmented" role="group" aria-label="Unidad">
            {UNITS.map((option) => (
              <button
                key={option}
                type="button"
                className={option === unit ? 'segmented-option is-selected' : 'segmented-option'}
                aria-pressed={option === unit}
                onClick={() => setUnit(option)}
              >
                {option === 'g' ? 'gramos' : 'ml'}
              </button>
            ))}
          </div>
        </div>
        <NumberField label={`kcal por 100 ${unit}`} value={kcal} example={100} min={0} max={MAX_KCAL_PER_100} step={AMOUNT_STEP} onChange={setKcal} />
        <NumberField label={`Proteína por 100 ${unit} (g)`} value={protein} example={5} min={0} max={MAX_PROTEIN_PER_100} step={1} onChange={setProtein} />
        <NumberField label={`Cuánto comiste (${unit})`} value={amount} example={100} min={1} max={MAX_AMOUNT} step={AMOUNT_STEP} onChange={setAmount} />
      </div>
      {error && <p className="banner">{error}</p>}
    </Sheet>
  );
}
