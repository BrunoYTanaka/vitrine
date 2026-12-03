import FileButton from './FileButton.tsx'
import { muted } from './ui.ts'

interface Props {
  dragging: boolean
  onFile: (file: File | undefined) => void
}

export default function EmptyState({ dragging, onFile }: Props) {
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
        <FileButton primary onFile={onFile}>
          Abrir planilha…
        </FileButton>
      </div>
    </div>
  )
}
