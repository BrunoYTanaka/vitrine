import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { buildGrid } from '../lib/grid.ts'
import { cellColors } from '../lib/styles.ts'
import type { Block, Book, CellStyle, Sheet } from '../lib/types.ts'
import { buildXlsx, mime, pad, safe } from '../lib/xlsx.ts'
import { muted, primaryButton } from './ui.ts'

const NUM_COL = 52
const cellBase =
  'border-r border-b border-slate-200 px-2.5 py-2 text-left align-top whitespace-pre-wrap [overflow-wrap:anywhere] last:border-r-0 dark:border-slate-800'
/** Estilo da planilha como CSS. As cores vão em variáveis, lidas por `.xl-bg`/`.xl-fg` por tema. */
const css = (st: CellStyle | undefined): CSSProperties | undefined => {
  if (!st) return undefined
  const c = cellColors(st)
  return {
    ...(c.bg && { '--bg': c.bg, '--bg-dark': c.bgDark }),
    ...(c.fg && { '--fg': c.fg }),
    ...(c.fgDark && { '--fg-dark': c.fgDark }),
    fontWeight: st.bold ? 700 : undefined,
    fontStyle: st.italic ? 'italic' : undefined,
    textDecorationLine:
      [st.underline && 'underline', st.strike && 'line-through'].filter(Boolean).join(' ') ||
      undefined,
    textAlign: st.align as CSSProperties['textAlign'],
    verticalAlign: st.valign,
  } as CSSProperties
}

const colorClass = (st: CellStyle | undefined) =>
  st ? `${st.bg ? 'xl-bg' : ''} ${st.bg || st.color ? 'xl-fg' : ''}` : ''

// o sticky gruda na borda interna do <main> (px-5): -left-5 leva a coluna até a borda da tela
const numCell = 'sticky -left-5 text-right tabular-nums bg-slate-100 dark:bg-slate-800'

interface Props {
  book: Book
  sheet: Sheet
  index: number
  /** Linha a mostrar e destacar (vinda da busca); `n` muda a cada pedido para repetir o efeito. */
  focus?: { r: number; n: number }
}

export default function ScreenView({ book, sheet, index, focus }: Props) {
  const block = sheet.blocks[index]
  const grid = useMemo(() => buildGrid(book, sheet, block), [book, sheet, block])
  const [zoom, setZoom] = useState<string | null>(null)
  const title = block.name || 'sem nome'
  const headRef = useRef<HTMLDivElement>(null)
  const [flash, setFlash] = useState<number | null>(null)

  // ao trocar de tela volta ao topo; vindo da busca, rola até a linha e a destaca
  useEffect(() => {
    const main = headRef.current?.closest('main')
    const row = focus && main?.querySelector(`tr[data-row="${focus.r}"]`)
    if (row) {
      row.scrollIntoView({ block: 'center' })
      setFlash(focus.r)
      const t = setTimeout(() => setFlash(null), 2500)
      return () => clearTimeout(t)
    }
    main?.scrollTo({ top: 0, left: 0 })
  }, [sheet, index, focus])

  return (
    <>
      <div
        ref={headRef}
        className="sticky left-0 flex max-w-[calc(100vw-40px)] flex-wrap items-center gap-2.5 pt-4.5 pb-3.5"
      >
        <h2 className="text-xl font-semibold">
          <span className={`font-normal ${muted}`}>{sheet.name} › </span>
          {title}
        </h2>
        <Chip>{`linhas ${block.lo}–${block.hi}`}</Chip>
        <Chip>{`${block.imgs} ${block.imgs === 1 ? 'imagem' : 'imagens'}`}</Chip>
        <DownloadButton
          book={book}
          sheet={sheet}
          block={block}
          fileName={`${pad(index + 1)} - ${safe(block.name)}.xlsx`}
        />
      </div>

      <div className="w-max overflow-clip rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <table
          className="table-fixed border-separate border-spacing-0 text-[13px]"
          style={{ width: NUM_COL + grid.widths.reduce((a, w) => a + w, 0) }}
        >
          <colgroup>
            <col style={{ width: NUM_COL }} />
            {grid.widths.map((w, i) => (
              <col key={i} style={{ width: w }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th className={`${cellBase} ${numCell} top-0 z-30 font-normal ${muted}`}>
                {grid.head.r}
              </th>
              {grid.head.cells.map((cell) => (
                <th
                  key={cell.c}
                  colSpan={cell.colSpan}
                  style={css(cell.style)}
                  className={`${cellBase} ${colorClass(cell.style)} sticky top-0 z-20 bg-slate-100 text-xs font-semibold tracking-wide uppercase dark:bg-slate-800`}
                >
                  {cell.text}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.body.map((row) => (
              <tr
                key={row.r}
                data-row={row.r}
                className={`group ${flash === row.r ? '[&>td]:bg-yellow-100! dark:[&>td]:bg-yellow-500/25!' : ''}`}
              >
                <td className={`${cellBase} ${numCell} z-10 group-last:border-b-0 ${muted}`}>
                  {row.r}
                </td>
                {row.cells.map((cell) => (
                  <td
                    key={cell.c}
                    colSpan={cell.colSpan}
                    rowSpan={cell.rowSpan}
                    style={css(cell.style)}
                    className={`${cellBase} ${colorClass(cell.style)} group-last:border-b-0 group-even:bg-slate-50 group-hover:bg-blue-50 dark:group-even:bg-white/[.02] dark:group-hover:bg-blue-950/40`}
                  >
                    {cell.text}
                    {cell.pics.map((p, k) => (
                      <CellImage
                        key={k}
                        book={book}
                        media={p.media}
                        width={p.w}
                        alt={`Imagem da tela ${title}, linha ${row.r}`}
                        onZoom={setZoom}
                      />
                    ))}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ImageZoom src={zoom} onClose={() => setZoom(null)} />
    </>
  )
}

function Chip({ children }: { children: ReactNode }) {
  return (
    <span className={`rounded-full bg-slate-100 px-2.5 py-0.5 text-xs dark:bg-slate-800 ${muted}`}>
      {children}
    </span>
  )
}

interface DownloadProps {
  book: Book
  sheet: Sheet
  block: Block
  fileName: string
}

function DownloadButton({ book, sheet, block, fileName }: DownloadProps) {
  const [busy, setBusy] = useState(false)
  async function download() {
    setBusy(true)
    try {
      const url = URL.createObjectURL(await buildXlsx(book, sheet, block.lo, block.hi))
      const a = Object.assign(document.createElement('a'), { href: url, download: fileName })
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (err) {
      alert(`Erro ao gerar: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setBusy(false)
    }
  }
  return (
    <button type="button" className={`${primaryButton} ml-auto`} disabled={busy} onClick={download}>
      {busy ? 'Gerando…' : 'Baixar .xlsx desta tela'}
    </button>
  )
}

interface CellImageProps {
  book: Book
  media: string
  width: number
  alt: string
  onZoom: (src: string) => void
}

function CellImage({ book, media, width, alt, onZoom }: CellImageProps) {
  const [src, setSrc] = useState<string>()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let url: string | undefined
    let alive = true
    book.zip
      .bytes(media)
      .then((bytes) => {
        if (!alive) return
        url = URL.createObjectURL(new Blob([bytes], { type: mime(media) }))
        setSrc(url)
      })
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [book, media])

  if (failed) return <p className="text-red-600">{`Imagem não encontrada: ${media}`}</p>
  return (
    <button
      type="button"
      title="Clique para ampliar"
      disabled={!src}
      onClick={() => src && onZoom(src)}
      className="mt-1 mb-2 block max-w-full cursor-zoom-in rounded-md hover:outline-2 hover:outline-offset-1 hover:outline-blue-600 focus-visible:outline-2 focus-visible:outline-blue-600"
    >
      <img
        src={src}
        alt={alt}
        width={width}
        className="block h-auto min-h-12 max-w-full rounded-md border border-slate-200 bg-slate-100 shadow dark:border-slate-700 dark:bg-slate-800"
      />
    </button>
  )
}

function ImageZoom({ src, onClose }: { src: string | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (src && dialog && !dialog.open) dialog.showModal()
  }, [src])

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      className="m-auto max-h-[95vh] max-w-[95vw] bg-transparent p-0 backdrop:bg-black/85"
    >
      {src && (
        <button
          type="button"
          aria-label="Fechar imagem ampliada"
          onClick={() => ref.current?.close()}
          className="block cursor-zoom-out"
        >
          <img
            src={src}
            alt="Imagem ampliada"
            className="block max-h-[95vh] max-w-[95vw] rounded-md"
          />
        </button>
      )}
    </dialog>
  )
}
