import { condStyle } from './styles.ts'
import type { Block, Book, Cell, CellStyle, Sheet } from './types.ts'

const MIN_COL = 70
const MAX_COL = 520

export interface GridPic {
  media: string
  /** Largura original em px. */
  w: number
  /** Imagem embutida na célula (não flutuante). */
  inCell?: boolean
}

export interface GridCell {
  c: number
  colSpan: number
  rowSpan: number
  text: string
  pics: GridPic[]
  /** Aparência da célula (estilo próprio, da linha ou da coluna, mais formatação condicional). */
  style?: CellStyle
}

export interface GridRow {
  r: number
  cells: GridCell[]
}

export interface Grid {
  /** Largura em px de cada coluna de dados. */
  widths: number[]
  /** A linha "TELA", usada como cabeçalho fixo. */
  head: GridRow
  body: GridRow[]
}

/**
 * Monta a grade de uma tela para exibição: linhas, células mescladas e imagens
 * (flutuantes e dentro de célula) já posicionadas na célula onde estão presas.
 */
export function buildGrid(
  book: Pick<Book, 'vm2rid' | 'richMedia'> & Partial<Pick<Book, 'styles' | 'dxfs'>>,
  sh: Pick<Sheet, 'cells' | 'anchors' | 'merges' | 'widths'> &
    Partial<Pick<Sheet, 'colStyles' | 'rowStyles' | 'condRules'>>,
  b: Pick<Block, 'lo' | 'hi'>,
): Grid {
  const imgs = new Map<string, GridPic[]>()
  const push = (k: string, v: GridPic) => {
    const list = imgs.get(k)
    if (list) list.push(v)
    else imgs.set(k, [v])
  }
  let maxC = 1
  for (const [k, c] of sh.cells) {
    const [r, col] = k.split(',').map(Number)
    if (r < b.lo || r > b.hi) continue
    if (c.text || c.vm) maxC = Math.max(maxC, col)
    const media = c.vm ? book.richMedia[book.vm2rid[c.vm]] : undefined
    if (media) push(k, { media, w: 240, inCell: true })
  }
  // imagem presa na linha "TELA" desce para a 1ª linha de dados, fora do cabeçalho fixo
  for (const a of sh.anchors) {
    if (a.row < b.lo || a.row > b.hi) continue
    maxC = Math.max(maxC, a.col)
    push(`${a.row === b.lo && b.hi > b.lo ? b.lo + 1 : a.row},${a.col}`, a)
  }

  const span = new Map<string, Sheet['merges'][number]>()
  const covered = new Set<string>()
  for (const m of sh.merges) {
    // a linha "TELA" vira o cabeçalho fixo: mesclagem que desce dela não entra
    if (m.r1 < b.lo || m.r2 > b.hi || (m.r1 === b.lo && m.r2 > b.lo)) continue
    span.set(`${m.r1},${m.c1}`, m)
    for (let r = m.r1; r <= m.r2; r++)
      for (let c = m.c1; c <= m.c2; c++) if (r !== m.r1 || c !== m.c1) covered.add(`${r},${c}`)
  }

  // como no Excel: estilo da célula, senão o da linha, senão o da coluna
  const styleOf = (r: number, c: number, cell: Cell | undefined): CellStyle | undefined => {
    // célula que existe no XML sem `s` usa o estilo 0, não o da linha/coluna
    const s = cell ? (cell.s ?? 0) : (sh.rowStyles?.[r] ?? sh.colStyles?.[c])
    const base = s === undefined ? undefined : book.styles?.[s]
    const cond = sh.condRules?.length
      ? condStyle(sh.condRules, book.dxfs ?? [], r, c, sh.cells)
      : undefined
    const st = cond ? { ...base, ...cond } : base
    return st && Object.keys(st).length ? st : undefined
  }

  const rows: GridRow[] = []
  for (let r = b.lo; r <= b.hi; r++) {
    const cells: GridCell[] = []
    for (let c = 1; c <= maxC; c++) {
      const k = `${r},${c}`
      if (covered.has(k)) continue
      const m = span.get(k)
      const cell = sh.cells.get(k)
      const pics = imgs.get(k) ?? []
      // célula com imagem embutida guarda um texto de erro no lugar do valor
      const text = cell?.text && !(cell.vm && pics.some((p) => p.inCell)) ? cell.text : ''
      cells.push({
        c,
        colSpan: m ? Math.min(m.c2, maxC) - c + 1 : 1,
        rowSpan: m ? m.r2 - m.r1 + 1 : 1,
        text,
        pics,
        style: styleOf(r, c, cell),
      })
    }
    rows.push({ r, cells })
  }

  const widths = Array.from({ length: maxC }, (_, i) =>
    Math.min(Math.max(sh.widths[i + 1] || 90, MIN_COL), MAX_COL),
  )
  return { widths, head: rows[0], body: rows.slice(1) }
}
