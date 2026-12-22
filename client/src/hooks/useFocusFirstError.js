import { useEffect, useRef, useState } from 'react';

/**
 * Move focus to the first field marked invalid after a failed submit. Things
 * that are not inputs can be marked with `data-invalid`.
 * @returns {[import('react').RefObject<HTMLFormElement>, () => void]} ref for the form, and a function to call when the submit fails
 */
export function useFocusFirstError() {
  const formRef = useRef(null);
  const [failures, setFailures] = useState(0);
  useEffect(() => {
    if (failures === 0) return;
    formRef.current?.querySelector('[aria-invalid="true"], [data-invalid]')?.focus();
  }, [failures]);
  return [formRef, () => setFailures((count) => count + 1)];
}
