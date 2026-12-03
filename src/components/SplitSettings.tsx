import { useId } from 'react'
import type { SplitOptions } from '../lib/types.ts'
import { DEFAULT_SPLIT } from '../lib/xlsx.ts'
import { button, muted, select } from './ui.ts'

interface Props {
  value: SplitOptions
  onChange: (split: SplitOptions) => void
}

const onlyCol = (v: string) =>
  v
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 3)

export default function SplitSettings({ value, onChange }: Props) {
  const id = useId()
  const set = (patch: Partial<SplitOptions>) => onChange({ ...value, ...patch })

  return (
    <details className="relative">
      <summary className={`${button} list-none [&::-webkit-details-marker]:hidden`}>
        Divisão
      </summary>
      <div className="absolute left-0 z-40 mt-2 w-80 space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-lg dark:border-slate-700 dark:bg-slate-900">
        <fieldset className="space-y-1.5">
          <legend className="mb-1.5 font-semibold">Como dividir em telas</legend>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name={`${id}-modo`}
              checked={value.mode === 'marker'}
              onChange={() => set({ mode: 'marker' })}
            />
            Por marcador numa coluna
          </label>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name={`${id}-modo`}
              checked={value.mode === 'sheet'}
              onChange={() => set({ mode: 'sheet' })}
            />
            Uma tela por aba
          </label>
        </fieldset>

        {value.mode === 'marker' && (
          <div className="space-y-2">
            <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2">
              <label htmlFor={`${id}-marker`}>Texto do marcador</label>
              <input
                id={`${id}-marker`}
                className={`${select} w-32`}
                value={value.marker}
                onChange={(e) => set({ marker: e.target.value })}
              />
              <label htmlFor={`${id}-mcol`}>Coluna do marcador</label>
              <input
                id={`${id}-mcol`}
                className={`${select} w-16 text-center`}
                value={value.markerCol}
                onChange={(e) => set({ markerCol: onlyCol(e.target.value) })}
              />
              <label htmlFor={`${id}-ncol`}>Coluna do nome da tela</label>
              <input
                id={`${id}-ncol`}
                className={`${select} w-16 text-center`}
                value={value.nameCol}
                onChange={(e) => set({ nameCol: onlyCol(e.target.value) })}
              />
            </div>
            <p className={`text-xs ${muted}`}>
              Cada linha com o marcador começa uma tela, que vai até o próximo marcador. Maiúsculas
              e minúsculas não importam.
            </p>
          </div>
        )}

        {value.mode === 'sheet' && (
          <p className={`text-xs ${muted}`}>
            Cada aba vira uma tela, com a primeira linha como cabeçalho.
          </p>
        )}

        <button type="button" className={button} onClick={() => onChange(DEFAULT_SPLIT)}>
          Restaurar padrão
        </button>
      </div>
    </details>
  )
}
