import { useEffect, useState } from 'react';
import { coachVoices, speak, type CoachVoice } from '../voiceOutput';

interface CoachVoiceFieldProps {
  voice: string | null;
  onChange: (uri: string) => void;
}

const SAMPLE = 'Hola, soy tu coach. Vamos con la siguiente serie.';

/** Voz con que habla el coach: cada opción se escucha al tocarla, para elegir una masculina o una femenina. */
export function CoachVoiceField({ voice, onChange }: CoachVoiceFieldProps) {
  const [voices, setVoices] = useState<CoachVoice[]>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    coachVoices().then(setVoices, () => setError('No se pudieron leer las voces del teléfono.'));
  }, []);
  const choose = (uri: string) => {
    onChange(uri);
    speak(SAMPLE, uri).catch(() => setError('No se pudo reproducir esa voz.'));
  };
  return (
    <div className="field">
      <span className="eyebrow">Voz del coach</span>
      <span className="muted small">Toca una para escucharla.</span>
      {voices && (
        <div className="pills">
          {voices.map(({ uri, label }) => (
            <button key={uri} type="button" className={voice === uri ? 'pill is-on' : 'pill'} aria-pressed={voice === uri} onClick={() => choose(uri)}>
              {label}
            </button>
          ))}
        </div>
      )}
      {error && <p className="banner">{error}</p>}
    </div>
  );
}
