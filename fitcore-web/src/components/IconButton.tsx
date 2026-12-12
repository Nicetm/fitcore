import { Icon, type IconName } from './Icon';

interface IconButtonProps {
  icon: IconName;
  /** Qué hace el botón: se lee en el lector de pantalla y aparece al pasar el mouse. */
  label: string;
  danger?: boolean;
  disabled?: boolean;
  /** `submit` envía el formulario que lo contiene; entonces no necesita `onClick`. */
  type?: 'button' | 'submit';
  onClick?: () => void;
}

/** Botón solo con ícono. Siempre lleva su explicación al pasar el mouse. */
export function IconButton({ icon, label, danger, disabled, type = 'button', onClick }: IconButtonProps) {
  return (
    <button type={type} className={danger ? 'icon-button danger' : 'icon-button'} aria-label={label} data-tooltip={label} disabled={disabled} onClick={onClick}>
      <Icon name={icon} />
    </button>
  );
}

/** Enlace con forma de botón de ícono (WhatsApp, correo): abre fuera de la web. */
export function IconLink({ icon, label, href }: { icon: IconName; label: string; href: string }) {
  return (
    <a className="icon-button" href={href} target="_blank" rel="noopener noreferrer" aria-label={label} data-tooltip={label}>
      <Icon name={icon} />
    </a>
  );
}
