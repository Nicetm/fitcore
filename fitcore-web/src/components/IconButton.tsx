import { Icon, type IconName } from './Icon';

interface IconButtonProps {
  icon: IconName;
  /** Qué hace el botón: se lee en el lector de pantalla y aparece al pasar el mouse. */
  label: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

/** Botón solo con ícono. Siempre lleva su explicación al pasar el mouse. */
export function IconButton({ icon, label, danger, disabled, onClick }: IconButtonProps) {
  return (
    <button type="button" className={danger ? 'icon-button danger' : 'icon-button'} aria-label={label} data-tooltip={label} disabled={disabled} onClick={onClick}>
      <Icon name={icon} />
    </button>
  );
}
