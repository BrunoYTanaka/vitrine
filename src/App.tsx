import { useCallback, useEffect, useMemo, useState } from 'react'
import EmptyState from './components/EmptyState.tsx'
import ScreenView from './components/ScreenView.tsx'
import Toolbar, { type ScreenRef } from './components/Toolbar.tsx'
import type { Book } from './lib/types.ts'
import { loadBook } from './lib/xlsx.ts'

export default function App() {
  const [book, setBook] = useState<Book | null>(null)
  const [status, setStatus] = useState('')
  const [pos, setPos] = useState(0)
  const [dragging, setDragging] = useState(false)

  const open = useCallback(async (file: File | undefined) => {
    if (!file) return
    setStatus('Lendo…')
    try {
      const next = await loadBook(file)
      setBook(next)
      setPos(0)
      setStatus(`${file.name} · ${next.sheets.reduce((s, sh) => s + sh.blocks.length, 0)} telas`)
    } catch (err) {
      setStatus(`Erro: ${err instanceof Error ? err.message : String(err)}`)
    }
  }, [])

  useEffect(() => {
    const over = (e: DragEvent) => {
      e.preventDefault()
      setDragging(true)
    }
    const leave = (e: DragEvent) => {
      if (!e.relatedTarget) setDragging(false)
    }
    const drop = (e: DragEvent) => {
      e.preventDefault()
      setDragging(false)
      open(e.dataTransfer?.files[0])
    }
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [open])

  // todas as telas em sequência, para ← → passarem de uma aba para a outra
  const screens = useMemo<ScreenRef[]>(
    () => (book ? book.sheets.flatMap((sh) => sh.blocks.map((_, i) => ({ sh, i }))) : []),
    [book],
  )
  const current = screens[pos] as ScreenRef | undefined

  return (
    <div className="grid h-full grid-rows-[auto_1fr] bg-slate-50 text-sm text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Toolbar
        book={book}
        screens={screens}
        pos={pos}
        onPos={setPos}
        onFile={open}
        status={status}
      />
      <main className="overflow-auto px-5 pb-10">
        {book && current ? (
          <ScreenView book={book} sheet={current.sh} index={current.i} />
        ) : (
          <EmptyState dragging={dragging} onFile={open} />
        )}
      </main>
    </div>
  )
}
