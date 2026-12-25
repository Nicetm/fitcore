import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { useState } from 'react';
import { isCommandWord, toVoiceName, type VoiceName } from '../domain/voice';
import { voiceKnowsWord } from '../useVoiceControl';

interface VoiceNameFieldProps {
  name: VoiceName;
  onChange: (name: VoiceName) => void;
}

/** Nombre del coach para el control por voz: se guarda solo si el reconocimiento de voz conoce la palabra. */
export function VoiceNameField({ name, onChange }: VoiceNameFieldProps) {
  const [text, setText] = useState(name);
  const [error, setError] = useState<string>();
  const [checking, setChecking] = useState(false);
  const save = async () => {
    const candidate = toVoiceName(text);
    if (!candidate) {
      setError('Escribe una sola palabra, sin números ni espacios.');
      return;
    }
    if (isCommandWord(candidate)) {
      setError(`«${candidate}» es parte de una orden. Elige otro nombre.`);
      return;
    }
    setChecking(true);
    setError(undefined);
    try {
      if (await voiceKnowsWord(candidate)) onChange(candidate);
      else setError(`No reconozco «${candidate}». Prueba con otra palabra.`);
    } catch {
      setError('No se pudo revisar el nombre.');
    } finally {
      setChecking(false);
    }
  };
  return (
    <div className="field">
      <span className="eyebrow">Nombre del coach</span>
      <div className="voice-name">
        <input className="text-field" value={text} autoCapitalize="none" onChange={(event) => setText(event.target.value)} />
        {/* Solo hay algo que guardar cuando el nombre escrito cambió. */}
        {toVoiceName(text) !== name && <ActionButton width="auto" icon="check" label="Guardar" disabled={checking} onClick={() => void save()} />}
      </div>
      {error && <p className="banner">{error}</p>}
    </div>
  );
}
