import { Icon, type IconName } from '@fitcore/brand/Icons';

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
  /** Id del formulario que envía un `type="submit"` fuera de él (p. ej. en las acciones de una hoja). */
  form?: string;
  disabled?: boolean;
  onClick?: () => void;
  /** Abre este enlace fuera de la app (p. ej. WhatsApp) en lugar de ejecutar una acción. */
  href?: string;
}

const WIDTH_CLASS = { block: 'button-block', grow: 'button-grow', auto: '' } as const;

/** Botón grande de la app: siempre ícono y texto, para que todas las acciones se lean igual. */
export function ActionButton({ icon, label, variant = 'primary', width = 'block', type = 'button', form, disabled, onClick, href }: ActionButtonProps) {
  const className = ['button', variant === 'primary' ? 'button-primary' : 'button-ghost', WIDTH_CLASS[width]].filter(Boolean).join(' ');
  if (href) {
    return (
      <a className={className} href={href} target="_blank" rel="noopener noreferrer" onClick={onClick}>
        <Icon name={icon} />
        {label}
      </a>
    );
  }
  return (
    <button type={type} form={form} className={className} disabled={disabled} onClick={onClick}>
      <Icon name={icon} />
      {label}
    </button>
  );
}
