import { useCallback, useEffect, useMemo, useState } from 'react'
import EmptyState from './components/EmptyState.tsx'
import NoScreens from './components/NoScreens.tsx'
import SearchDialog from './components/SearchDialog.tsx'
import ScreenView from './components/ScreenView.tsx'
import Toolbar, { type ScreenRef } from './components/Toolbar.tsx'
import {
  droppedHandle,
  forgetRecent,
  loadLastScreen,
  loadRecent,
  reopen,
  saveLastScreen,
  saveRecent,
} from './lib/recent.ts'
import { buildIndex } from './lib/search.ts'
import { loadSplit, saveSplit } from './lib/settings.ts'
import type { Book, SplitOptions } from './lib/types.ts'
import { loadBook, resplit } from './lib/xlsx.ts'

/** Todas as telas em sequência, para ← → passarem de uma aba para a outra. */
const screensOf = (book: Book): ScreenRef[] =>
  book.sheets.flatMap((sh) => sh.blocks.map((_, i) => ({ sh, i })))

export default function App() {
  const [loaded, setLoaded] = useState<{ book: Book; fileName: string } | null>(null)
  const [message, setMessage] = useState('')
  const [split, setSplitState] = useState<SplitOptions>(loadSplit)
  const [pos, setPos] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [searching, setSearching] = useState(false)
  const [focus, setFocus] = useState<{ r: number; n: number }>()
  const [recent, setRecent] = useState<FileSystemFileHandle>()

  useEffect(() => {
    loadRecent().then(setRecent)
  }, [])

  const open = useCallback(
    async (file: File | undefined, handle?: FileSystemFileHandle) => {
      if (!file) return
      setMessage('Lendo…')
      try {
        const book = await loadBook(file)
        setLoaded({ book, fileName: file.name })
        // volta para a tela em que parou da última vez nesse arquivo
        const last = loadLastScreen(file.name)
        const p = last
          ? screensOf(resplit(book, split)).findIndex(
              (s) => s.sh.name === last.sheet && s.sh.blocks[s.i].lo === last.lo,
            )
          : -1
        setPos(Math.max(p, 0))
        setMessage('')
        if (handle) {
          setRecent(handle)
          saveRecent(handle)
        }
      } catch (err) {
        setMessage(`Erro: ${err instanceof Error ? err.message : String(err)}`)
      }
    },
    [split],
  )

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
      const file = e.dataTransfer?.files[0]
      const handle = droppedHandle(e) // precisa ser pedido ainda dentro do evento
      if (!handle) return void open(file)
      handle.then(
        (h) => open(file, h?.kind === 'file' ? (h as FileSystemFileHandle) : undefined),
        () => open(file),
      )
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

  const screens = useMemo<ScreenRef[]>(() => (book ? screensOf(book) : []), [book])
  const current = screens[pos] as ScreenRef | undefined

  useEffect(() => {
    if (!loaded || !current) return
    saveLastScreen({
      file: loaded.fileName,
      sheet: current.sh.name,
      lo: current.sh.blocks[current.i].lo,
    })
  }, [loaded, current])

  const reopenRecent = async () => {
    if (!recent) return
    try {
      const file = await reopen(recent)
      if (file) await open(file, recent)
    } catch {
      setMessage(`Não consegui abrir “${recent.name}”: ele foi movido, renomeado ou apagado?`)
      forgetRecent()
      setRecent(undefined)
    }
  }
  const index = useMemo(() => (searching ? buildIndex(screens) : []), [searching, screens])

  const go = useCallback(
    (p: number) => {
      if (p < 0 || p >= screens.length) return
      setPos(p)
      setFocus(undefined)
    },
    [screens.length],
  )

  // com planilha aberta, F5 ou fechar a aba pede confirmação: recarregar obriga a abrir o arquivo de novo
  useEffect(() => {
    if (!loaded) return
    const onLeave = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', onLeave)
    return () => window.removeEventListener('beforeunload', onLeave)
  }, [loaded])

  // atalhos: Ctrl/⌘+K ou "/" abrem a busca; Shift+← e Shift+→ trocam de tela (fora de campos de texto).
  // Seta sozinha fica para a rolagem.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!screens.length || e.defaultPrevented) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearching(true)
        return
      }
      const t = e.target as HTMLElement
      const typing = t.closest('input, textarea, select, [contenteditable="true"]')
      if (typing || e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]'))
        return
      if (e.key === '/') {
        e.preventDefault()
        setSearching(true)
      } else if (e.shiftKey && e.key === 'ArrowLeft') {
        e.preventDefault()
        go(pos - 1)
      } else if (e.shiftKey && e.key === 'ArrowRight') {
        e.preventDefault()
        go(pos + 1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [screens.length, pos, go])
  const total = `${screens.length} ${screens.length === 1 ? 'tela' : 'telas'}`
  const status = message || (loaded ? `${loaded.fileName} · ${total}` : '')

  return (
    <div className="grid h-full grid-rows-[auto_1fr] bg-slate-50 text-sm text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Toolbar
        book={book}
        screens={screens}
        pos={pos}
        onPos={go}
        onFile={open}
        status={status}
        split={split}
        onSplit={setSplit}
        onSearch={() => setSearching(true)}
      />
      <main className="overflow-auto px-5 pb-10">
        {book && current ? (
          <ScreenView book={book} sheet={current.sh} index={current.i} focus={focus} />
        ) : book ? (
          <NoScreens split={split} onSplit={setSplit} />
        ) : (
          <EmptyState
            dragging={dragging}
            onFile={open}
            recent={recent?.name}
            onReopen={reopenRecent}
            onForget={() => {
              forgetRecent()
              setRecent(undefined)
            }}
          />
        )}
      </main>
      <SearchDialog
        open={searching}
        onClose={() => setSearching(false)}
        index={index}
        titleOf={(p) => {
          const s = screens[p]
          return `${s.sh.name} › ${s.sh.blocks[s.i].name || 'sem nome'}`
        }}
        onPick={(h) => {
          setPos(h.pos)
          setFocus(h.title ? undefined : { r: h.r, n: Date.now() })
        }}
      />
    </div>
  )
}
