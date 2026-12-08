import { useEffect, useState } from 'react';
import { subscribeSpeechState } from '../utils/speech';

export function useActiveSpeech(): string | null {
  const [activeText, setActiveText] = useState<string | null>(null);

  useEffect(() => {
    return subscribeSpeechState(setActiveText);
  }, []);

  return activeText;
}
