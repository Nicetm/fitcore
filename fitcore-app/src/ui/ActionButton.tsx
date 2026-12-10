import { Icon, type IconName } from './Icons';

interface ActionButtonProps {
  icon: IconName;
  label: string;
  /**
   * Principal (naranjo) o secundaria (gris). La acción de cada pantalla u hoja es siempre principal;
   * la gris solo se usa junto a una principal, para la alternativa (p. ej. «Terminar» junto a «Continuar»).
   */
  variant?: 'primary' | 'ghost';
  /** Ancho: toda la fila, el espacio que sobra o el del texto. */
  width?: 'block' | 'grow' | 'auto';
  type?: 'button' | 'submit';
  disabled?: boolean;
  onClick?: () => void;
}

const WIDTH_CLASS = { block: 'button-block', grow: 'button-grow', auto: '' } as const;

/** Botón grande de la app: siempre ícono y texto, para que todas las acciones se lean igual. */
export function ActionButton({ icon, label, variant = 'primary', width = 'block', type = 'button', disabled, onClick }: ActionButtonProps) {
  const className = ['button', variant === 'primary' ? 'button-primary' : 'button-ghost', WIDTH_CLASS[width]].filter(Boolean).join(' ');
  return (
    <button type={type} className={className} disabled={disabled} onClick={onClick}>
      <Icon name={icon} />
      {label}
    </button>
  );
}
