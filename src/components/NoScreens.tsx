import type { SplitOptions } from '../lib/types.ts'
import { muted, primaryButton } from './ui.ts'

interface Props {
  split: SplitOptions
  onSplit: (split: SplitOptions) => void
}

export default function NoScreens({ split, onSplit }: Props) {
  return (
    <div className="grid h-full place-items-center">
      <div className="max-w-lg rounded-2xl border border-slate-200 bg-white px-14 py-12 text-center dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-2 text-xl font-semibold">Nenhuma tela encontrada</h2>
        {split.mode === 'marker' ? (
          <>
            <p className={`mb-5 ${muted}`}>
              {`Nenhuma linha tem “${split.marker.trim()}” na coluna ${split.markerCol || '?'}. `}
              Ajuste o marcador em <strong>Divisão</strong>, no topo, ou veja cada aba como uma
              tela.
            </p>
            <button
              type="button"
              className={primaryButton}
              onClick={() => onSplit({ ...split, mode: 'sheet' })}
            >
              Usar uma tela por aba
            </button>
          </>
        ) : (
          <p className={muted}>As abas desta planilha estão vazias.</p>
        )}
      </div>
    </div>
  )
}
