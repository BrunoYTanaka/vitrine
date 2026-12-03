import FileButton from './FileButton.tsx'
import { button, muted, primaryButton } from './ui.ts'

interface Props {
  dragging: boolean
  onFile: (file: File | undefined, handle?: FileSystemFileHandle) => void
  /** Nome da última planilha aberta, se o navegador lembrar dela. */
  recent?: string
  onReopen: () => void
  onForget: () => void
}

export default function EmptyState({ dragging, onFile, recent, onReopen, onForget }: Props) {
  return (
    <div className="grid h-full place-items-center">
      <div
        className={`max-w-lg rounded-2xl border-2 border-dashed px-14 py-12 text-center ${
          dragging
            ? 'border-blue-600 bg-blue-50 dark:bg-slate-800'
            : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
        }`}
      >
        <h2 className="mb-2 text-xl font-semibold">Abra a planilha</h2>
        <p className={`mb-5 ${muted}`}>
          Escolha o arquivo .xlsx ou arraste-o para esta janela. Ele é lido aqui no navegador e não
          sai do seu computador.
        </p>
        {recent ? (
          <div className="flex flex-col items-center gap-3">
            <button type="button" className={`${primaryButton} max-w-full`} onClick={onReopen}>
              <span className="truncate">{`Reabrir ${recent}`}</span>
            </button>
            <div className="flex gap-2">
              <FileButton onFile={onFile}>Abrir outra…</FileButton>
              <button type="button" className={button} onClick={onForget}>
                Esquecer
              </button>
            </div>
          </div>
        ) : (
          <FileButton primary onFile={onFile}>
            Abrir planilha…
          </FileButton>
        )}
      </div>
    </div>
  )
}
