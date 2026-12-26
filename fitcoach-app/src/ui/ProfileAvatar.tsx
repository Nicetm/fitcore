import { Icon } from '@fitcore/brand/Icons';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { Sheet } from '@fitcore/training/ui/Sheet';
import { useState } from 'react';
import { pickAvatar, type AvatarSource } from '../avatar';

interface ProfileAvatarProps {
  name: string;
  /** Foto elegida en la app. */
  avatar: string | null;
  /** Foto de la cuenta (Google), si no eligió otra. */
  accountPhoto: string | null;
  onChange: (avatar: string | null) => void;
}

/** Foto de perfil: la elegida, la de la cuenta o la inicial del nombre. Al tocarla se cambia o se quita. */
export function ProfileAvatar({ name, avatar, accountPhoto, onChange }: ProfileAvatarProps) {
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState<string>();
  const photo = avatar ?? accountPhoto;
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
        {photo ? <img src={photo} alt="" /> : <span className="profile-avatar-initial">{name.charAt(0).toUpperCase()}</span>}
        <span className="profile-avatar-badge" aria-hidden="true">
          <Icon name="plus" />
        </span>
      </button>
      {choosing && (
        <Sheet title="Foto de perfil" onClose={() => setChoosing(false)}>
          {error && <p className="banner">{error}</p>}
          <div className="sheet-actions">
            <ActionButton icon="plus" label="Tomar una foto" onClick={() => choose('camera')} />
            <ActionButton icon="plus" label="Elegir de la galería" variant="ghost" onClick={() => choose('gallery')} />
            {avatar && (
              <ActionButton
                icon="stop"
                label={accountPhoto ? 'Usar la foto de mi cuenta' : 'Quitar la foto'}
                variant="ghost"
                onClick={() => {
                  onChange(null);
                  setChoosing(false);
                }}
              />
            )}
          </div>
        </Sheet>
      )}
    </>
  );
}
