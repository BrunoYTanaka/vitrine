import { useCallback, useEffect, useMemo, useState } from 'react'
import EmptyState from './components/EmptyState.tsx'
import NoScreens from './components/NoScreens.tsx'
import ScreenView from './components/ScreenView.tsx'
import Toolbar, { type ScreenRef } from './components/Toolbar.tsx'
import { loadSplit, saveSplit } from './lib/settings.ts'
import type { Book, SplitOptions } from './lib/types.ts'
import { loadBook, resplit } from './lib/xlsx.ts'

export default function App() {
  const [loaded, setLoaded] = useState<{ book: Book; fileName: string } | null>(null)
  const [message, setMessage] = useState('')
  const [split, setSplitState] = useState<SplitOptions>(loadSplit)
  const [pos, setPos] = useState(0)
  const [dragging, setDragging] = useState(false)

  const open = useCallback(async (file: File | undefined) => {
    if (!file) return
    setMessage('Lendo…')
    try {
      setLoaded({ book: await loadBook(file), fileName: file.name })
      setPos(0)
      setMessage('')
    } catch (err) {
      setMessage(`Erro: ${err instanceof Error ? err.message : String(err)}`)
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

  const setSplit = (next: SplitOptions) => {
    setSplitState(next)
    saveSplit(next)
    setPos(0)
  }

  // a divisão em telas muda sem reler o arquivo
  const book = useMemo(() => (loaded ? resplit(loaded.book, split) : null), [loaded, split])

  // todas as telas em sequência, para ← → passarem de uma aba para a outra
  const screens = useMemo<ScreenRef[]>(
    () => (book ? book.sheets.flatMap((sh) => sh.blocks.map((_, i) => ({ sh, i }))) : []),
    [book],
  )
  const current = screens[pos] as ScreenRef | undefined
  const total = `${screens.length} ${screens.length === 1 ? 'tela' : 'telas'}`
  const status = message || (loaded ? `${loaded.fileName} · ${total}` : '')

  return (
    <div className="grid h-full grid-rows-[auto_1fr] bg-slate-50 text-sm text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Toolbar
        book={book}
        screens={screens}
        pos={pos}
        onPos={setPos}
        onFile={open}
        status={status}
        split={split}
        onSplit={setSplit}
      />
      <main className="overflow-auto px-5 pb-10">
        {book && current ? (
          <ScreenView book={book} sheet={current.sh} index={current.i} />
        ) : book ? (
          <NoScreens split={split} onSplit={setSplit} />
        ) : (
          <EmptyState dragging={dragging} onFile={open} />
        )}
      </main>
    </div>
  )
}
