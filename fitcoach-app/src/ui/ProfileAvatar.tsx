import { Icon } from '@fitcore/brand/Icons';
import { Sheet } from '@fitcore/training/ui/Sheet';
import { useState } from 'react';
import { pickAvatar, type AvatarSource } from '../avatar';

interface ProfileAvatarProps {
  name: string;
  /** Foto elegida en la app (una propia o la de la cuenta de Google). */
  avatar: string | null;
  /** Foto de la cuenta de Google, para ofrecerla. */
  accountPhoto: string | null;
  onChange: (avatar: string | null) => void;
}

/**
 * Foto de perfil: la elegida o, sin ella, la inicial del nombre en gris. La de Google se ofrece pero no se pone sola:
 * cuando la cuenta no tiene foto, Google entrega una inicial sobre un color propio, que no se puede distinguir de una
 * foto real.
 */
export function ProfileAvatar({ name, avatar, accountPhoto, onChange }: ProfileAvatarProps) {
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState<string>();
  /** Foto que no se pudo cargar (sin conexión, o la de Google si falla): se muestra la inicial. */
  const [failed, setFailed] = useState<string>();
  const set = (next: string | null) => {
    onChange(next);
    setChoosing(false);
  };
  const choose = (source: AvatarSource) => {
    setError(undefined);
    pickAvatar(source).then(
      (picked) => {
        if (picked) onChange(picked);
        setChoosing(false);
      },
      () => setError('No se pudo usar esa foto. Intenta con otra.'),
    );
  };
  return (
    <>
      <button type="button" className="profile-avatar" aria-label="Cambiar foto de perfil" onClick={() => setChoosing(true)}>
        {/* Google rechaza las fotos de cuenta pedidas con la página de origen (error 429): se piden sin ella. Si
            igual no carga, queda la inicial. */}
        {avatar && failed !== avatar ? (
          <img src={avatar} alt="" referrerPolicy="no-referrer" onError={() => setFailed(avatar)} />
        ) : <span className="profile-avatar-initial">{name.charAt(0).toUpperCase()}</span>}
        <span className="profile-avatar-badge" aria-hidden="true">
          <Icon name="plus" />
        </span>
      </button>
      {choosing && (
        <Sheet title="Foto de perfil" onClose={() => setChoosing(false)}>
          {error && <p className="banner">{error}</p>}
          {/* Opciones del mismo peso, una por fila, como los demás menús de la app. */}
          <div className="menu-list">
            <button type="button" className="menu-item" onClick={() => choose('camera')}>
              <strong>Tomar una foto</strong>
            </button>
            <button type="button" className="menu-item" onClick={() => choose('gallery')}>
              <strong>Elegir de la galería</strong>
            </button>
            {accountPhoto && avatar !== accountPhoto && (
              <button type="button" className="menu-item" onClick={() => set(accountPhoto)}>
                <strong>Usar la foto de mi cuenta de Google</strong>
              </button>
            )}
            {avatar && (
              <button type="button" className="menu-item" onClick={() => set(null)}>
                <strong>Quitar la foto</strong>
              </button>
            )}
          </div>
        </Sheet>
      )}
    </>
  );
}
