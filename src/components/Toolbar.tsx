import { pad } from '../lib/xlsx.ts'
import type { Book, Sheet, SplitOptions } from '../lib/types.ts'
import FileButton from './FileButton.tsx'
import SplitSettings from './SplitSettings.tsx'
import ThemeToggle from './ThemeToggle.tsx'
import { button, muted, select } from './ui.ts'

export interface ScreenRef {
  sh: Sheet
  i: number
}

interface Props {
  book: Book | null
  screens: ScreenRef[]
  pos: number
  onPos: (pos: number) => void
  onFile: (file: File | undefined) => void
  status: string
  split: SplitOptions
  onSplit: (split: SplitOptions) => void
}

export default function Toolbar({
  book,
  screens,
  pos,
  onPos,
  onFile,
  status,
  split,
  onSplit,
}: Props) {
  const current = screens[pos] as ScreenRef | undefined
  const abas = book ? book.sheets.filter((sh) => sh.blocks.length) : []
  const firstOf = (sh: Sheet) => screens.findIndex((s) => s.sh === sh)

  return (
    <header className="z-50 flex flex-wrap items-center gap-2.5 border-b border-slate-200 bg-white px-5 py-2 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h1 className="mr-2.5 flex items-baseline gap-2 whitespace-nowrap">
        <span className="text-[15px] font-semibold">Vitrine</span>
        <span className={`text-xs ${muted}`}>Sua planilha, tela por tela</span>
      </h1>
      <FileButton onFile={onFile}>Abrir planilha…</FileButton>
      <SplitSettings value={split} onChange={onSplit} />

      {current && (
        <nav aria-label="Telas" className="flex items-center gap-1.5">
          <select
            aria-label="Aba"
            className={select}
            value={abas.indexOf(current.sh)}
            onChange={(e) => onPos(firstOf(abas[Number(e.target.value)]))}
          >
            {abas.map((sh, k) => (
              <option key={sh.part} value={k}>{`${sh.name} (${sh.blocks.length})`}</option>
            ))}
          </select>
          <select
            aria-label="Tela"
            className={`${select} max-w-[min(440px,42vw)]`}
            value={current.i}
            onChange={(e) => onPos(firstOf(current.sh) + Number(e.target.value))}
          >
            {current.sh.blocks.map((b, k) => (
              <option key={b.lo} value={k}>
                {`${pad(k + 1)} - ${b.name || 'sem nome'}${b.imgs ? `  (${b.imgs} img)` : ''}`}
              </option>
            ))}
          </select>
          <button
            type="button"
            className={button}
            disabled={pos === 0}
            onClick={() => onPos(pos - 1)}
            title="Tela anterior"
            aria-label="Tela anterior"
          >
            ←
          </button>
          <button
            type="button"
            className={button}
            disabled={pos === screens.length - 1}
            onClick={() => onPos(pos + 1)}
            title="Próxima tela"
            aria-label="Próxima tela"
          >
            →
          </button>
        </nav>
      )}

      <output className={`ml-auto text-[13px] ${muted}`}>{status}</output>
      <ThemeToggle />
    </header>
  )
}
