import type { SplitOptions } from './types.ts'
import { DEFAULT_SPLIT } from './xlsx.ts'

const KEY = 'split'

/** Lê a divisão salva no navegador; qualquer valor inválido volta ao padrão. */
export function loadSplit(): SplitOptions {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (
      v &&
      typeof v === 'object' &&
      'mode' in v &&
      (v.mode === 'marker' || v.mode === 'sheet') &&
      'marker' in v &&
      typeof v.marker === 'string' &&
      'markerCol' in v &&
      typeof v.markerCol === 'string' &&
      'nameCol' in v &&
      typeof v.nameCol === 'string'
    )
      return { mode: v.mode, marker: v.marker, markerCol: v.markerCol, nameCol: v.nameCol }
  } catch {
    // JSON corrompido: usa o padrão
  }
  return DEFAULT_SPLIT
}

export const saveSplit = (split: SplitOptions) => localStorage.setItem(KEY, JSON.stringify(split))
