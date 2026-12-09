import { useState } from 'react';

interface CoverImageProps {
  src: string;
  className: string;
}

export const HOME_HERO_IMAGE = '/exercises/home-hero.webp';

export function exerciseImage(exerciseId: string): string {
  return `/exercises/${exerciseId}.webp`;
}

/**
 * Imagen decorativa con degradado para legibilidad del texto encima.
 * El degradado solo se muestra si la imagen cargó; si falta, queda el fondo liso del contenedor.
 */
export function CoverImage({ src, className }: CoverImageProps) {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'failed'>('loading');
  if (status === 'failed') return null;

  return (
    <>
      <img src={src} alt="" className={className} onLoad={() => setStatus('loaded')} onError={() => setStatus('failed')} />
      {status === 'loaded' && <div className="cover-shade" aria-hidden="true" />}
    </>
  );
}
