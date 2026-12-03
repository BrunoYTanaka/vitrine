// Lista de resultados no padrão combobox da WAI-ARIA: um <select> nativo não mostra trechos com
// destaque nem fica dentro do diálogo como lista rolável.
/* oxlint-disable jsx-a11y/prefer-tag-over-role */
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react'
import { search, type SearchEntry, type SearchHit } from '../lib/search.ts'
import Icon from './Icon.tsx'
import { kbd, muted } from './ui.ts'

interface Props {
  open: boolean
  onClose: () => void
  index: SearchEntry[]
  /** "Aba › Tela" de cada posição. */
  titleOf: (pos: number) => string
  onPick: (hit: SearchHit) => void
}

/** Trecho de até ~110 caracteres em volta do termo, com espaços e quebras compactados. */
function snippet(h: SearchHit) {
  const flat = (s: string) => s.replace(/\s+/g, ' ')
  const from = Math.max(0, h.start - 40)
  const to = Math.min(h.text.length, h.end + 70)
  return {
    before: (from > 0 ? '…' : '') + flat(h.text.slice(from, h.start)),
    match: flat(h.text.slice(h.start, h.end)),
    after: flat(h.text.slice(h.end, to)) + (to < h.text.length ? '…' : ''),
  }
}

export default function SearchDialog({ open, onClose, index, titleOf, onPick }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const deferred = useDeferredValue(query)
  const { hits, total } = useMemo(() => search(index, deferred), [index, deferred])

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  // mantém o resultado ativo visível ao navegar pelo teclado
  useEffect(() => {
    document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [active, id])

  const pick = (h: SearchHit | undefined) => {
    if (!h) return
    onPick(h)
    onClose()
  }

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label="Buscar em todas as telas"
      className="mx-auto mt-[12vh] w-[min(680px,92vw)] rounded-xl border border-slate-200 bg-white p-0 text-sm text-slate-900 shadow-2xl backdrop:bg-black/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
    >
      <div className="flex items-center gap-2 border-b border-slate-200 px-4 dark:border-slate-700">
        <Icon name="search" className={`size-4 shrink-0 ${muted}`} />
        <input
          autoFocus
          role="combobox"
          aria-expanded={hits.length > 0}
          aria-controls={`${id}-list`}
          aria-activedescendant={hits.length ? `${id}-${active}` : undefined}
          aria-autocomplete="list"
          aria-label="Buscar texto em todas as telas"
          placeholder="Buscar em todas as telas…"
          className="h-12 w-full bg-transparent outline-none placeholder:text-slate-400"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActive((a) => Math.min(a + 1, hits.length - 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((a) => Math.max(a - 1, 0))
            } else if (e.key === 'Enter') {
              e.preventDefault()
              pick(hits[active])
            }
          }}
        />
        <kbd className={kbd}>Esc</kbd>
      </div>

      <div
        id={`${id}-list`}
        role="listbox"
        aria-label="Resultados"
        className="max-h-[60vh] overflow-auto p-2"
      >
        {hits.map((h, k) => {
          const s = snippet(h)
          return (
            <div
              key={`${h.pos}-${h.r}-${h.title}-${k}`}
              id={`${id}-${k}`}
              role="option"
              tabIndex={-1}
              aria-selected={k === active}
              onMouseMove={() => setActive(k)}
              onClick={() => pick(h)}
              onKeyDown={(e) => e.key === 'Enter' && pick(h)}
              className={`cursor-pointer rounded-lg px-3 py-2 ${k === active ? 'bg-blue-50 dark:bg-blue-950/50' : ''}`}
            >
              <div className={`text-xs ${muted}`}>
                {h.title ? 'Tela' : `${titleOf(h.pos)} · linha ${h.r}`}
              </div>
              <div className={h.title ? 'font-medium' : ''}>
                {s.before}
                <mark className="rounded bg-yellow-200 px-0.5 text-inherit dark:bg-yellow-500/40">
                  {s.match}
                </mark>
                {s.after}
              </div>
            </div>
          )
        })}
      </div>

      <div
        className={`flex items-center justify-between border-t border-slate-200 px-4 py-2 text-xs dark:border-slate-700 ${muted}`}
      >
        <span>
          {deferred.trim().length < 2
            ? 'Digite pelo menos 2 letras. Acentos e maiúsculas não importam.'
            : total === 0
              ? 'Nada encontrado.'
              : `${total} ${total === 1 ? 'resultado' : 'resultados'}${total > hits.length ? ` (mostrando ${hits.length})` : ''}`}
        </span>
        <span className="flex items-center gap-1.5">
          <kbd className={kbd}>↑</kbd>
          <kbd className={kbd}>↓</kbd> navegar <kbd className={kbd}>Enter</kbd> abrir
        </span>
      </div>
    </dialog>
  )
}
