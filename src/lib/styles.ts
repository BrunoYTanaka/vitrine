import type { CondRule, Cell, CellStyle } from './types.ts'

/** Ordem das cores de tema no Excel: o índice 0 é lt1 e o 1 é dk1 (o XML do tema traz dk antes de lt). */
const THEME_ORDER = [
  'lt1',
  'dk1',
  'lt2',
  'dk2',
  'accent1',
  'accent2',
  'accent3',
  'accent4',
  'accent5',
  'accent6',
  'hlink',
  'folHlink',
]

/** Paleta do tema (`xl/theme/theme1.xml`), em hex RRGGBB por índice do Excel. */
export function parseTheme(xml: string): string[] {
  const scheme = xml.match(/<a:clrScheme\b[\s\S]*?<\/a:clrScheme>/)?.[0] ?? ''
  return THEME_ORDER.map((tag) => {
    const m = scheme.match(new RegExp(`<a:${tag}>[\\s\\S]*?(?:lastClr|val)="([0-9A-Fa-f]{6})"`))
    return (m?.[1] ?? (tag === 'lt1' ? 'FFFFFF' : '000000')).toUpperCase()
  })
}

/** Aplica o "tom" do Excel: tint < 0 escurece, > 0 clareia (sobre a luminosidade em HSL). */
export function applyTint(hex: string, tint: number): string {
  if (!tint) return hex
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  let l = (max + min) / 2
  const d = max - min
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  let h = 0
  if (d) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h *= 60
    if (h < 0) h += 360
  }
  l = tint < 0 ? l * (1 + tint) : l * (1 - tint) + tint
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  const [r1, g1, b1] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x]
  return [r1, g1, b1]
    .map((v) =>
      Math.round((v + m) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')
    .toUpperCase()
}

/** Cor de um elemento `<color>`/`<fgColor>`/`<bgColor>` em `#RRGGBB`, ou nada se automática. */
function color(tag: string | undefined, theme: string[]): string | undefined {
  if (!tag) return undefined
  const attr = (n: string) => tag.match(new RegExp(`\\b${n}="([^"]+)"`))?.[1]
  const rgb = attr('rgb')
  const th = attr('theme')
  // shortcut: cores "indexed" (paleta legada) são ignoradas; a planilha só usa a 64 (automática)
  const base = rgb ? rgb.slice(-6).toUpperCase() : th !== undefined ? theme[+th] : undefined
  return base && `#${applyTint(base, +(attr('tint') ?? 0))}`
}

function fontStyle(xml: string, theme: string[]): CellStyle {
  const st: CellStyle = {}
  const on = (t: string) => new RegExp(`<${t}(?: val="(?:1|true|single|double)")?\\s*/>`).test(xml)
  if (on('b')) st.bold = true
  if (on('i')) st.italic = true
  if (/<u\b(?![^>]*val="none")/.test(xml)) st.underline = true
  if (on('strike')) st.strike = true
  const c = color(xml.match(/<color\b[^>]*\/>/)?.[0], theme)
  if (c) st.color = c
  return st
}

function fillColor(xml: string, theme: string[], dxf: boolean): string | undefined {
  const type = xml.match(/patternType="(\w+)"/)?.[1]
  if (type === 'none') return undefined
  // em estilo normal a cor do preenchimento sólido é fgColor; em formatação condicional é bgColor
  const tag = xml.match(dxf ? /<bgColor\b[^>]*\/>/ : /<fgColor\b[^>]*\/>/)?.[0]
  if (!dxf && !type) return undefined
  return color(tag, theme)
}

/** Lê `xl/styles.xml`: estilo de cada `s` de célula (cellXfs) e de cada formatação condicional (dxfs). */
export function parseStyles(xml: string, theme: string[]): { xfs: CellStyle[]; dxfs: CellStyle[] } {
  const section = (n: string) =>
    xml.match(new RegExp(`<${n}\\b[^>]*>([\\s\\S]*?)</${n}>`))?.[1] ?? ''
  const fonts = [
    ...section('fonts').matchAll(/<font\b[^>]*>([\s\S]*?)<\/font>|<font\b[^>]*\/>/g),
  ].map((m) => fontStyle(m[1] ?? '', theme))
  const fills = [
    ...section('fills').matchAll(/<fill\b[^>]*>([\s\S]*?)<\/fill>|<fill\b[^>]*\/>/g),
  ].map((m) => fillColor(m[1] ?? '', theme, false))
  const xfs = [...section('cellXfs').matchAll(/<xf\b([^>]*?)(?:\/>|>([\s\S]*?)<\/xf>)/g)].map(
    ([, attrs, inner = '']) => {
      const n = (k: string) => attrs.match(new RegExp(`\\b${k}="(\\d+)"`))?.[1]
      const st: CellStyle = { ...fonts[+(n('fontId') ?? 0)] }
      // texto preto e fundo branco são o padrão da planilha: sem eles, a tabela segue o tema claro/escuro
      if (st.color === '#000000' || st.color === `#${theme[1]}`) delete st.color
      const bg = fills[+(n('fillId') ?? 0)]
      if (bg && bg !== '#FFFFFF') st.bg = bg
      const h = inner.match(/horizontal="(\w+)"/)?.[1]
      if (h && h !== 'general') st.align = h === 'centerContinuous' ? 'center' : h
      const v = inner.match(/vertical="(\w+)"/)?.[1]
      if (v) st.valign = v === 'center' ? 'middle' : v
      return st
    },
  )
  const dxfs = [...section('dxfs').matchAll(/<dxf>([\s\S]*?)<\/dxf>/g)].map(([, d]) => {
    const st = fontStyle(d.match(/<font>([\s\S]*?)<\/font>/)?.[1] ?? '', theme)
    const bg = fillColor(d.match(/<fill>([\s\S]*?)<\/fill>/)?.[1] ?? '', theme, true)
    if (bg) st.bg = bg
    return st
  })
  return { xfs, dxfs }
}

const REF = /^(\$?)([A-Z]{1,3})(\$?)(\d+)$/
const toCol = (c: string) => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0)

/** Regras `cellIs` de formatação condicional da aba. */
export function parseCondRules(xml: string): CondRule[] {
  const rules: CondRule[] = []
  for (const [, sq, body] of xml.matchAll(
    /<conditionalFormatting\b[^>]*sqref="([^"]+)"[^>]*>([\s\S]*?)<\/conditionalFormatting>/g,
  )) {
    const ranges = sq.split(/\s+/).map((a) => {
      const [p, q = p] = a.split(':')
      const m1 = must(p.match(REF))
      const m2 = must(q.match(REF))
      return { r1: +m1[4], c1: toCol(m1[2]), r2: +m2[4], c2: toCol(m2[2]) }
    })
    for (const [rule] of body.matchAll(/<cfRule\b[\s\S]*?(?:<\/cfRule>|\/>)/g)) {
      const attr = (n: string) => rule.match(new RegExp(`\\b${n}="([^"]+)"`))?.[1]
      const dxf = attr('dxfId')
      // shortcut: só "cellIs" (o único tipo na planilha); expressões, escalas de cor e barras ficam de fora
      if (attr('type') !== 'cellIs' || dxf === undefined) continue
      const formulas = [...rule.matchAll(/<formula>([\s\S]*?)<\/formula>/g)].map((m) => m[1])
      rules.push({
        ranges,
        op: attr('operator') ?? 'between',
        formulas,
        dxf: +dxf,
        priority: +(attr('priority') ?? 0),
        stop: attr('stopIfTrue') === '1',
      })
    }
  }
  return rules.sort((a, b) => a.priority - b.priority)
}

function must<T>(v: T | null | undefined): T {
  if (v == null) throw new Error('referência de formatação condicional inválida')
  return v
}

/** Valor de um operando da regra, para a célula (r, c). Referências relativas andam com a célula. */
function operand(
  f: string,
  rule: CondRule,
  r: number,
  c: number,
  cells: Map<string, Cell>,
): string | undefined {
  const s = f.match(/^"((?:[^"]|"")*)"$/)
  if (s) return s[1].replace(/""/g, '"')
  if (/^-?\d+(\.\d+)?$/.test(f)) return f
  const m = f.match(REF)
  if (!m) return undefined
  const top = rule.ranges[0]
  const rr = m[3] ? +m[4] : +m[4] + (r - top.r1)
  const cc = m[1] ? toCol(m[2]) : toCol(m[2]) + (c - top.c1)
  return cells.get(`${rr},${cc}`)?.text ?? ''
}

/** Compara como o Excel: número com número, senão texto sem diferenciar maiúsculas. */
function cmp(a: string, b: string): number {
  const na = Number(a)
  const nb = Number(b)
  if (a.trim() !== '' && b.trim() !== '' && !isNaN(na) && !isNaN(nb)) return na - nb
  return a.toLowerCase().localeCompare(b.toLowerCase())
}

/** Estilo das regras condicionais que valem na célula (r, c), já combinado por prioridade. */
export function condStyle(
  rules: CondRule[],
  dxfs: CellStyle[],
  r: number,
  c: number,
  cells: Map<string, Cell>,
): CellStyle | undefined {
  let out: CellStyle | undefined
  for (const rule of rules) {
    if (!rule.ranges.some((g) => r >= g.r1 && r <= g.r2 && c >= g.c1 && c <= g.c2)) continue
    const v = cells.get(`${r},${c}`)?.text ?? ''
    const ops = rule.formulas.map((f) => operand(f, rule, r, c, cells))
    if (ops.some((o) => o === undefined) || !ops.length) continue
    const [a, b = ''] = ops as string[]
    const tests: Record<string, () => boolean> = {
      equal: () => cmp(v, a) === 0,
      notEqual: () => cmp(v, a) !== 0,
      greaterThan: () => cmp(v, a) > 0,
      lessThan: () => cmp(v, a) < 0,
      greaterThanOrEqual: () => cmp(v, a) >= 0,
      lessThanOrEqual: () => cmp(v, a) <= 0,
      between: () => cmp(v, a) >= 0 && cmp(v, b) <= 0,
      notBetween: () => cmp(v, a) < 0 || cmp(v, b) > 0,
    }
    const hit = tests[rule.op]?.()
    if (!hit) continue
    // regra de prioridade maior (número menor) vence em cada propriedade
    out = { ...dxfs[rule.dxf], ...out }
    if (rule.stop) break
  }
  return out
}

const rgbOf = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const hexOf = (rgb: number[]) =>
  `#${rgb
    .map((v) => Math.round(v).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`

/** Luminância relativa (WCAG). */
const lum = (hex: string) => {
  const [r, g, b] = rgbOf(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Razão de contraste WCAG entre duas cores. */
export const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

/** Mistura `hex` com `base` (peso de `hex` entre 0 e 1). */
export const mix = (hex: string, base: string, w: number) => {
  const a = rgbOf(hex)
  const b = rgbOf(base)
  return hexOf(a.map((v, i) => v * w + b[i] * (1 - w)))
}

/** Fundo da tabela em cada tema (bg-white e bg-slate-900) e peso da cor da planilha no escuro. */
const LIGHT = '#FFFFFF'
const DARK = '#0F172A'
const DARK_WEIGHT = 0.35

/** Texto legível: a cor pedida se contrasta o bastante (3:1), senão preto ou branco. */
const readable = (fg: string, bg: string) =>
  contrast(fg, bg) >= 3
    ? fg
    : contrast('#000000', bg) >= contrast('#FFFFFF', bg)
      ? '#000000'
      : '#FFFFFF'

export interface CellColors {
  bg?: string
  fg?: string
  bgDark?: string
  fgDark?: string
}

/**
 * Cores da célula para cada tema. No claro, as da planilha; no escuro, o fundo é misturado ao
 * fundo escuro da tabela. Nos dois, texto sem contraste vira preto ou branco.
 */
export function cellColors(st: CellStyle): CellColors {
  if (!st.bg && !st.color) return {}
  const bgDark = st.bg && mix(st.bg, DARK, DARK_WEIGHT)
  // sem cor própria o texto é o "automático": preto sobre fundo pintado, o do tema sem fundo
  const fg = st.color ?? (st.bg ? '#000000' : undefined)
  return {
    bg: st.bg,
    bgDark,
    fg: fg && readable(fg, st.bg ?? LIGHT),
    fgDark: (st.color || bgDark) && readable(st.color ?? '#E2E8F0', bgDark ?? DARK),
  }
}
