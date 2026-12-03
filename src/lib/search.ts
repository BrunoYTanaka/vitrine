import type { Sheet } from './types.ts'

export interface SearchEntry {
  /** Posição da tela na sequência de todas as telas. */
  pos: number
  /** Linha da planilha (1-based). */
  r: number
  text: string
  /** Texto normalizado para comparar (sem acento, minúsculo). */
  norm: string
  /** Entrada é o título da tela (aba › nome), não uma célula. */
  title: boolean
}

export interface SearchHit extends SearchEntry {
  /** Trecho encontrado em `text`: [start, end). */
  start: number
  end: number
}

/** Tira acentos e caixa. Mantém o tamanho do texto, para o destaque bater com o original. */
export const normalize = (s: string): string =>
  s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Monta o índice de busca: título de cada tela e todo texto de célula dentro dela. */
export function buildIndex(screens: { sh: Pick<Sheet, 'name' | 'cells' | 'blocks'>; i: number }[]) {
  const entries: SearchEntry[] = []
  screens.forEach(({ sh, i }, pos) => {
    const b = sh.blocks[i]
    const title = `${sh.name} › ${b.name || 'sem nome'}`
    entries.push({ pos, r: b.lo, text: title, norm: normalize(title), title: true })
    for (const [k, c] of sh.cells) {
      const r = +k.split(',')[0]
      if (r < b.lo || r > b.hi || !c.text.trim() || c.vm) continue
      entries.push({ pos, r, text: c.text, norm: normalize(c.text), title: false })
    }
  })
  return entries
}

/** Busca o termo em todo o índice: títulos de tela primeiro, depois células. */
export function search(
  index: SearchEntry[],
  query: string,
  limit = 50,
): { hits: SearchHit[]; total: number } {
  const q = normalize(query.trim())
  if (q.length < 2) return { hits: [], total: 0 }
  const titles: SearchHit[] = []
  const cells: SearchHit[] = []
  for (const e of index) {
    const at = e.norm.indexOf(q)
    if (at < 0) continue
    // se a normalização mudou o tamanho (ligaduras etc.), não arrisca destacar o trecho errado
    const sameLength = e.norm.length === e.text.length
    const hit = { ...e, start: sameLength ? at : 0, end: sameLength ? at + q.length : 0 }
    ;(e.title ? titles : cells).push(hit)
  }
  const all = [...titles, ...cells]
  return { hits: all.slice(0, limit), total: all.length }
}
