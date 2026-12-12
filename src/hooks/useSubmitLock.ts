import { useCallback, useRef, useState } from 'react';

/**
 * Evita el doble envío de formularios: mientras una acción está en curso (o
 * después de completarse, hasta que la pantalla se desmonte o se llame a
 * `release`), las pulsaciones adicionales se ignoran.
 *
 * Uso:
 *   const { run, locked } = useSubmitLock();
 *   <Pressable disabled={locked} onPress={() => run(handleSave)} />
 *
 * `fn` puede devolver `false` para indicar que la validación falló y liberar
 * el cerrojo (el usuario debe poder corregir y volver a guardar).
 */
export const useSubmitLock = () => {
  const lockRef = useRef(false);
  const [locked, setLocked] = useState(false);

  const release = useCallback(() => {
    lockRef.current = false;
    setLocked(false);
  }, []);

  const run = useCallback(
    async (fn: () => unknown | Promise<unknown>) => {
      if (lockRef.current) return;
      lockRef.current = true;
      setLocked(true);
      try {
        const result = await fn();
        if (result === false) release();
      } catch (error) {
        release();
        throw error;
      }
    },
    [release]
  );

  return { run, locked, release };
};
