"use client";
import { useSyncExternalStore } from "react";

/**
 * Última imagem quadrada criada no estúdio de molduras, guardada só na memória da página.
 * O formulário do mural só a envia se a pessoa marcar a autorização específica.
 */
let current: Blob | null = null;
const listeners = new Set<() => void>();

export function setMuralImage(blob: Blob | null) {
  current = blob;
  listeners.forEach((l) => l());
}

export function getMuralImage() {
  return current;
}

export function useMuralImage() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => null,
  );
}
