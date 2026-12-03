import type {
  Anchor,
  Block,
  Book,
  Bytes,
  Cell,
  Merge,
  Rels,
  Sheet,
  SplitOptions,
  ZipInput,
} from './types.ts'
import { parseCondRules, parseStyles, parseTheme } from './styles.ts'
import { makeZip, openZip } from './zip.ts'

// ---------- utilidades OOXML ----------
const RID = /r:(?:id|embed|link|pict)="([^"]+)"/g

/** Falha com mensagem clara quando o XML não tem a estrutura esperada. */
function must<T>(v: T | null | undefined, what: string): T {
  if (v == null) throw new Error(`estrutura inesperada no .xlsx: ${what}`)
  return v
}

export const col2n = (c: string): number =>
  [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0)

export const n2col = (n: number): string => {
  let s = ''
  while (n) {
    const r = (n - 1) % 26
    s = String.fromCharCode(65 + r) + s
    n = (n - 1 - r) / 26
  }
  return s
}

const relsPath = (p: string) => {
  const i = p.lastIndexOf('/')
  return `${p.slice(0, i)}/_rels/${p.slice(i + 1)}.rels`
}

const norm = (p: string) => {
  const o: string[] = []
  for (const s of p.split('/')) {
    if (s === '..') o.pop()
    else if (s && s !== '.') o.push(s)
  }
  return o.join('/')
}

const resolve = (part: string, t: string) =>
  t.startsWith('/') ? t.slice(1) : norm(`${part.slice(0, part.lastIndexOf('/'))}/${t}`)

const relTarget = (t: string) => must(t.match(/Target="([^"]+)"/), 'Target')[1]

const parseRels = (x: string): Rels =>
  Object.fromEntries(
    [...x.matchAll(/<Relationship\b[^>]*\/>/g)].map(([t]) => [
      must(t.match(/Id="([^"]+)"/), 'Id')[1],
      t,
    ]),
  )

const relsXml = (tags: string[]) =>
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  tags.join('') +
  '</Relationships>'

const unx = (s: string) =>
  s
    .replace(/_x([0-9A-Fa-f]{4})_/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(+d))
    .replace(/&amp;/g, '&')

export const safe = (s: string): string =>
  s
    .replace(/[\\/:*?"<>|\n\r\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60) || 'sem nome'

export const pad = (n: number): string => String(n).padStart(2, '0')

export const mime = (p: string): string =>
  /\.jpe?g$/i.test(p)
    ? 'image/jpeg'
    : /\.gif$/i.test(p)
      ? 'image/gif'
      : /\.svg$/i.test(p)
        ? 'image/svg+xml'
        : 'image/png'

const BLANK_PNG: Bytes = Uint8Array.from(
  must(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6300010000050001a5f645400000000049454e44ae426082'.match(
      /../g,
    ),
    'png',
  ),
  (h) => parseInt(h, 16),
)

// ---------- leitura da pasta de trabalho ----------
export async function loadBook(file: Blob, split: SplitOptions = DEFAULT_SPLIT): Promise<Book> {
  const zip = await openZip(file)
  const rd = (n: string) => zip.text(n)
  const rels = async (p: string): Promise<Rels> =>
    zip.has(relsPath(p)) ? parseRels(await rd(relsPath(p))) : {}
  const ssx = zip.has('xl/sharedStrings.xml') ? await rd('xl/sharedStrings.xml') : ''
  const ss = [...ssx.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    unx(m[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').replace(/<[^>]+>/g, '')),
  )
  const wb = await rd('xl/workbook.xml')
  const theme = parseTheme(zip.has('xl/theme/theme1.xml') ? await rd('xl/theme/theme1.xml') : '')
  const { xfs: styles, dxfs } = parseStyles(
    zip.has('xl/styles.xml') ? await rd('xl/styles.xml') : '',
    theme,
  )
  const wbrels = parseRels(await rd('xl/_rels/workbook.xml.rels'))

  // imagem dentro de célula: vm (1-based) -> metadata -> rdrichvalue -> richValueRel -> rId
  const vm2rid: Record<number, string> = {}
  const richMedia: Record<string, string> = {}
  const richParts = [
    'xl/metadata.xml',
    'xl/richData/rdrichvalue.xml',
    'xl/richData/richValueRel.xml',
  ]
  if (richParts.every((p) => zip.has(p))) {
    const md = await rd('xl/metadata.xml')
    const fut = md.match(/<futureMetadata name="XLRICHVALUE"[\s\S]*?<\/futureMetadata>/)
    const rvb = fut ? [...fut[0].matchAll(/<xlrd:rvb i="(\d+)"/g)].map((m) => +m[1]) : []
    const vmeta = md.match(/<valueMetadata[\s\S]*?<\/valueMetadata>/)
    const vbk = vmeta ? [...vmeta[0].matchAll(/<rc t="\d+" v="(\d+)"\/>/g)].map((m) => +m[1]) : []
    const rvs = [...(await rd('xl/richData/rdrichvalue.xml')).matchAll(/<rv\b[\s\S]*?<\/rv>/g)].map(
      (m) => [...m[0].matchAll(/<v>([\s\S]*?)<\/v>/g)].map((v) => v[1]),
    )
    const rl = [...(await rd('xl/richData/richValueRel.xml')).matchAll(/<rel r:id="([^"]+)"/g)].map(
      (m) => m[1],
    )
    // 1º valor do rich value de imagem = índice em richValueRel
    vbk.forEach((fv, k) => {
      vm2rid[k + 1] = rl[+rvs[rvb[fv]][0]]
    })
    for (const [id, t] of Object.entries(await rels('xl/richData/richValueRel.xml')))
      richMedia[id] = resolve('xl/richData/richValueRel.xml', relTarget(t))
  }

  const sheets: Sheet[] = []
  for (const [, rawName, rid] of wb.matchAll(/<sheet name="([^"]+)"[^>]*r:id="([^"]+)"/g)) {
    const part = resolve('xl/workbook.xml', relTarget(must(wbrels[rid], `aba ${rawName}`)))
    const xml = await rd(part)

    const cells = new Map<string, Cell>()
    for (const [, c, r, attrs, inner = ''] of xml.matchAll(
      /<c r="([A-Z]+)(\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g,
    )) {
      const v = inner.match(/<v>([\s\S]*?)<\/v>/)
      const vm = attrs.match(/ vm="(\d+)"/)
      const st = attrs.match(/ s="(\d+)"/)
      const text =
        /t="s"/.test(attrs) && v
          ? ss[+v[1]]
          : unx(inner.replace(/<f\b[^>]*\/>|<f\b[^>]*>[\s\S]*?<\/f>/g, '').replace(/<[^>]+>/g, ''))
      cells.set(`${r},${col2n(c)}`, {
        text,
        vm: vm ? +vm[1] : undefined,
        s: st ? +st[1] : undefined,
      })
    }

    const merges: Merge[] = [...xml.matchAll(/<mergeCell ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g)].map(
      ([, a, r1, b, r2]) => ({ c1: col2n(a), r1: +r1, c2: col2n(b), r2: +r2 }),
    )

    const widths: Record<number, number> = {}
    for (const [, mn, mx, w] of xml.matchAll(/<col min="(\d+)" max="(\d+)"[^>]*?width="([\d.]+)"/g))
      for (let c = +mn; c <= Math.min(+mx, 60); c++) widths[c] = Math.round(+w * 7 + 5)

    const colStyles: Record<number, number> = {}
    for (const [tag] of xml.matchAll(/<col\b[^>]*\/>/g)) {
      const [, mn, mx] = tag.match(/min="(\d+)" max="(\d+)"/) ?? []
      const st = tag.match(/ style="(\d+)"/)
      if (mn && st) for (let c = +mn; c <= Math.min(+mx, 60); c++) colStyles[c] = +st[1]
    }
    const rowStyles: Record<number, number> = {}
    for (const [tag] of xml.matchAll(/<row\b[^>]*>/g)) {
      const r = tag.match(/ r="(\d+)"/)
      const st = tag.match(/ s="(\d+)"/)
      if (r && st && / customFormat="(?:1|true)"/.test(tag)) rowStyles[+r[1]] = +st[1]
    }
    const condRules = parseCondRules(xml)

    const anchors: Anchor[] = []
    for (const t of Object.values(await rels(part))) {
      if (!/\/drawing"/.test(t)) continue
      const dpart = resolve(part, relTarget(t))
      const dx = await rd(dpart)
      const drels = await rels(dpart)
      for (const [s] of dx.matchAll(/<xdr:(twoCellAnchor|oneCellAnchor)\b[\s\S]*?<\/xdr:\1>/g)) {
        const e = s.match(/r:embed="([^"]+)"/)
        const from = s.match(
          /<xdr:from>\s*<xdr:col>(\d+)<\/xdr:col>[\s\S]*?<xdr:row>(\d+)<\/xdr:row>/,
        )
        if (!e || !from || !drels[e[1]]) continue
        const ext = s.match(/<(?:a|xdr):ext cx="(\d+)" cy="(\d+)"/)
        anchors.push({
          col: +from[1] + 1,
          row: +from[2] + 1,
          media: resolve(dpart, relTarget(drels[e[1]])),
          w: ext ? Math.round(+ext[1] / 9525) : 300,
        })
      }
    }

    const name = unx(rawName)
    const blocks = findBlocks({ name, cells, anchors }, split)
    sheets.push({
      name,
      rawName,
      rid,
      part,
      xml,
      cells,
      merges,
      widths,
      colStyles,
      rowStyles,
      condRules,
      anchors,
      blocks,
    })
  }
  return { zip, rels, wb, wbrels, sheets, vm2rid, richMedia, styles, dxfs }
}

// ---------- divisão em telas ----------
export const DEFAULT_SPLIT: SplitOptions = {
  mode: 'marker',
  marker: 'TELA',
  markerCol: 'A',
  nameCol: 'B',
}

const isCol = (c: string) => /^[A-Z]{1,3}$/.test(c)

/**
 * Acha as telas de uma aba. Por marcador: cada linha com o marcador na coluna escolhida abre uma
 * tela, que vai até a linha anterior ao próximo marcador; o nome vem do 1º valor não vazio da
 * coluna de nome. Por aba: a aba inteira é uma tela, com a 1ª linha como cabeçalho.
 */
export function findBlocks(
  sh: Pick<Sheet, 'name' | 'cells' | 'anchors'>,
  split: SplitOptions = DEFAULT_SPLIT,
): Block[] {
  const rowOf = (k: string) => +k.split(',')[0]
  // laços em vez de Math.max(...): abas grandes estouram o limite de argumentos
  let first = Infinity
  let last = 0
  for (const k of sh.cells.keys()) {
    const r = rowOf(k)
    if (r < first) first = r
    if (r > last) last = r
  }
  for (const a of sh.anchors) {
    if (a.row < first) first = a.row
    if (a.row > last) last = a.row
  }
  const countImgs = (lo: number, hi: number) => {
    let n = sh.anchors.filter((a) => a.row >= lo && a.row <= hi).length
    for (const [k, c] of sh.cells) {
      const r = rowOf(k)
      if (c.vm && r >= lo && r <= hi) n++
    }
    return n
  }

  if (split.mode === 'sheet') {
    return last ? [{ lo: first, hi: last, name: sh.name, imgs: countImgs(first, last) }] : []
  }

  const marker = split.marker.trim().toLocaleLowerCase()
  if (!marker || !isCol(split.markerCol) || !isCol(split.nameCol)) return []
  const mc = col2n(split.markerCol)
  const nc = col2n(split.nameCol)
  const hdr = [...sh.cells]
    .filter(([k, c]) => k.endsWith(`,${mc}`) && c.text.trim().toLocaleLowerCase() === marker)
    .map(([k]) => rowOf(k))
    .sort((a, b) => a - b)
  return hdr.map((lo, k) => {
    const hi = k + 1 < hdr.length ? hdr[k + 1] - 1 : last
    let name = ''
    for (let r = lo + 1; r <= hi && !name; r++)
      name = (sh.cells.get(`${r},${nc}`)?.text ?? '').trim()
    return { lo, hi, name, imgs: countImgs(lo, hi) }
  })
}

/** Refaz a divisão sem reler o arquivo. */
export const resplit = (book: Book, split: SplitOptions): Book => ({
  ...book,
  sheets: book.sheets.map((sh) => ({ ...sh, blocks: findBlocks(sh, split) })),
})

// ---------- gera o .xlsx de uma tela ----------
type Range = [col1: string, row1: number, col2: string, row2: number]

function clipSqref(sq: string, lo: number, hi: number): Range[] {
  const out: Range[] = []
  for (const part of sq.split(/\s+/)) {
    const [a, b = a] = part.split(':')
    const [, ca, ra] = must(a.match(/([A-Z]+)(\d+)/), 'sqref')
    const [, cb, rb] = must(b.match(/([A-Z]+)(\d+)/), 'sqref')
    const r1 = Math.max(+ra, lo)
    const r2 = Math.min(+rb, hi)
    if (r1 <= r2) out.push([ca, r1, cb, r2])
  }
  return out
}

const fmtSqref = (rngs: Range[], off: number) =>
  rngs
    .map(([a, r1, b, r2]) => `${a}${r1 - off}` + (a !== b || r1 !== r2 ? `:${b}${r2 - off}` : ''))
    .join(' ')

export async function buildXlsx(book: Book, sh: Sheet, lo: number, hi: number): Promise<Blob> {
  const { zip, rels } = book
  const rd = (n: string) => zip.text(n)
  const off = lo - 1
  const files = new Map<string, string | Bytes>()
  const usedVm = new Set<number>()
  let x = sh.xml

  x = x.replace(/<row r="(\d+)"[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g, (row: string, rs: string) => {
    const r = +rs
    if (r < lo || r > hi) return ''
    const out = row
      .replace(/<row r="\d+"/, `<row r="${r - off}"`)
      .replace(/( r="[A-Z]+)(\d+)"/g, (_, a: string, n: string) => `${a}${+n - off}"`)
      // fórmulas apontam para linhas de outras telas: fica só o valor já calculado
      .replace(/<f\b[^>]*\/>|<f\b[^>]*>[\s\S]*?<\/f>/g, '')
    for (const [, v] of out.matchAll(/ vm="(\d+)"/g)) usedVm.add(+v)
    return out
  })
  x = x
    .replace(/<dimension [^>]*\/>/, '')
    .replace(/<autoFilter\b[^>]*?(?:\/>|>[\s\S]*?<\/autoFilter>)/g, '')
    .replace(/ tabSelected="\d"/g, '')
    .replace(/<sheetView\b/, '<sheetView tabSelected="1"')
    .replace(/ topLeftCell="[A-Z]+\d+"/g, '')
    .replace(/<selection\b[^>]*\/>/g, '')

  x = x.replace(/<mergeCells\b[\s\S]*?<\/mergeCells>/g, (m: string) => {
    const keep: string[] = []
    for (const [, a, ra, b, rb] of m.matchAll(/<mergeCell ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g))
      if (+ra >= lo && +rb <= hi) keep.push(`<mergeCell ref="${a}${+ra - off}:${b}${+rb - off}"/>`)
    return keep.length ? `<mergeCells count="${keep.length}">${keep.join('')}</mergeCells>` : ''
  })

  // formatação condicional: fórmula relativa ao canto superior esquerdo do 1º intervalo
  x = x.replace(/<conditionalFormatting\b[\s\S]*?<\/conditionalFormatting>/g, (blk: string) => {
    const sq = must(blk.match(/sqref="([^"]+)"/), 'sqref')[1]
    const first = must(sq.match(/([A-Z]+)(\d+)/), 'sqref')
    const rngs = clipSqref(sq, lo, hi)
    if (!rngs.length) return ''
    const dc = col2n(rngs[0][0]) - col2n(first[1])
    const dr = rngs[0][1] - +first[2]
    const moved = blk.replace(
      /<formula>([\s\S]*?)<\/formula>/g,
      (_, f: string) =>
        '<formula>' +
        f.replace(
          /(?<![A-Za-z_])(\$?)([A-Z]{1,3})(\$?)(\d+)(?![\d(])/g,
          (_m, cd: string, c: string, rdl: string, row: string) =>
            `${cd}${cd ? c : n2col(col2n(c) + dc)}${rdl}${rdl ? row : +row + dr - off}`,
        ) +
        '</formula>',
    )
    return moved.replace(/sqref="[^"]+"/, () => `sqref="${fmtSqref(rngs, off)}"`)
  })

  const srels = await rels(sh.part)
  x = x.replace(/<hyperlinks>[\s\S]*?<\/hyperlinks>/g, (m: string) => {
    const keep: string[] = []
    for (const [h] of m.matchAll(/<hyperlink\b[^>]*\/>/g)) {
      const ref = must(h.match(/ref="([^"]+)"/), 'hyperlink')[1].split(':')[0]
      const [, col, dollar, row] = must(ref.match(/^(\$?[A-Z]+)(\$?)(\d+)$/), 'hyperlink')
      if (!dollar && (+row < lo || +row > hi)) continue
      keep.push(h.replace(/ref="[^"]+"/, () => `ref="${col}${dollar}${dollar ? row : +row - off}"`))
    }
    return keep.length ? `<hyperlinks>${keep.join('')}</hyperlinks>` : ''
  })

  const media = new Set<string>()
  for (const [, drid] of x.matchAll(/<drawing r:id="([^"]+)"/g)) {
    const dpart = resolve(sh.part, relTarget(must(srels[drid], 'drawing')))
    const drels = await rels(dpart)
    const used = new Set<string>()
    const dx = (await rd(dpart)).replace(
      /<xdr:(twoCellAnchor|oneCellAnchor)\b[\s\S]*?<\/xdr:\1>/g,
      (s: string) => {
        const fr = +must(s.match(/<xdr:from>[\s\S]*?<xdr:row>(\d+)<\/xdr:row>/), 'anchor')[1] + 1
        if (fr < lo || fr > hi) return ''
        for (const [, id] of s.matchAll(RID)) used.add(id)
        return s.replace(
          /<xdr:row>(\d+)<\/xdr:row>/g,
          (_, r: string) => `<xdr:row>${Math.max(+r - off, 0)}</xdr:row>`,
        )
      },
    )
    files.set(dpart, dx)
    const kept = Object.entries(drels)
      .filter(([i]) => used.has(i))
      .map(([, t]) => t)
    files.set(relsPath(dpart), relsXml(kept))
    for (const t of kept)
      if (!t.includes('TargetMode="External"')) media.add(resolve(dpart, relTarget(t)))
  }
  // comentários e tabelas guardam referências a células em partes próprias, que não são
  // recortadas: saem do arquivo gerado para não deixar referência quebrada
  x = x
    .replace(/<legacyDrawing(?:HF)?\b[^>]*\/>/g, '')
    .replace(/<tableParts\b[^>]*?(?:\/>|>[\s\S]*?<\/tableParts>)/g, '')
  // mantém só os relacionamentos que o XML final ainda usa (links, desenho, impressão…)
  const keepS = new Set([...x.matchAll(RID)].map(([, id]) => id))
  files.set(sh.part, x)
  files.set(
    relsPath(sh.part),
    relsXml(
      Object.entries(srels)
        .filter(([i]) => keepS.has(i))
        .map(([, t]) => t),
    ),
  )

  // imagens dentro de célula que não são desta tela apontam para um PNG 1x1
  const rrp = 'xl/richData/_rels/richValueRel.xml.rels'
  if (zip.has(rrp)) {
    const need = new Set([...usedVm].map((v) => book.vm2rid[v]).filter(Boolean))
    const out: string[] = []
    for (const [i, t] of Object.entries(parseRels(await rd(rrp)))) {
      if (need.has(i)) {
        media.add(resolve('xl/richData/richValueRel.xml', relTarget(t)))
        out.push(t)
      } else out.push(t.replace(/Target="[^"]+"/, 'Target="../media/vazio.png"'))
    }
    files.set(rrp, relsXml(out))
    files.set('xl/media/vazio.png', BLANK_PNG)
  }

  const escaped = sh.rawName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const tag = must(book.wb.match(new RegExp(`<sheet name="${escaped}"[^>]*/>`)), 'aba')[0]
  files.set(
    'xl/workbook.xml',
    book.wb
      .replace(/<sheets>[\s\S]*?<\/sheets>/, () => `<sheets>${tag}</sheets>`)
      .replace(/<definedNames>[\s\S]*?<\/definedNames>/, '')
      .replace(/ activeTab="\d+"/, '')
      .replace(/ firstSheet="\d+"/, ''),
  )
  const other = new Set(book.sheets.filter((s) => s !== sh).map((s) => s.part))
  files.set(
    'xl/_rels/workbook.xml.rels',
    relsXml(
      Object.values(book.wbrels).filter(
        (t) => !other.has(resolve('xl/workbook.xml', relTarget(t))) && !t.includes('calcChain'),
      ),
    ),
  )

  const drop = new Set([...other, 'xl/calcChain.xml'])
  for (const p of other) {
    drop.add(relsPath(p))
    for (const t of Object.values(await rels(p)))
      if (t.includes('drawing')) {
        const dp = resolve(p, relTarget(t))
        drop.add(dp)
        drop.add(relsPath(dp))
      }
  }
  for (const n of zip.entries.keys()) if (n.startsWith('xl/media/') && !media.has(n)) drop.add(n)
  const contentTypes = (await rd('[Content_Types].xml')).replace(
    /<Override PartName="\/([^"]+)"[^>]*\/>/g,
    (m: string, p: string) => (drop.has(p) ? '' : m),
  )

  const enc = new TextEncoder()
  const list: ZipInput[] = []
  const add = (name: string, data: string | Bytes) =>
    list.push({
      name,
      data: typeof data === 'string' ? enc.encode(data) : data,
      store: name.startsWith('xl/media/'),
    })
  add('[Content_Types].xml', contentTypes)
  for (const n of zip.entries.keys())
    if (n !== '[Content_Types].xml' && !drop.has(n) && !files.has(n) && !n.endsWith('/'))
      add(n, await zip.bytes(n))
  for (const [n, d] of files) add(n, d)
  return makeZip(list)
}
