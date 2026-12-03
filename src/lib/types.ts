/** Bytes com buffer próprio, aceitos direto por `Blob` e `Response`. */
export type Bytes = Uint8Array<ArrayBuffer>

export interface ZipEntry {
  method: number
  csize: number
  off: number
}

export interface Zip {
  entries: Map<string, ZipEntry>
  bytes(name: string): Promise<Bytes>
  has(name: string): boolean
  text(name: string): Promise<string>
}

export interface ZipInput {
  name: string
  data: Bytes
  /** Grava sem compressão (imagens já são comprimidas). */
  store?: boolean
}

/** Relacionamentos de uma parte: Id -> tag `<Relationship …/>` original. */
export type Rels = Record<string, string>

export interface Cell {
  text: string
  /** Índice (1-based) de metadado de valor: célula com imagem embutida. */
  vm?: number
  /** Índice do estilo (`s`) em `Book.styles`. */
  s?: number
}

/** Aparência de uma célula, já resolvida a partir de `styles.xml` (cores em `#RRGGBB`). */
export interface CellStyle {
  bg?: string
  color?: string
  bold?: boolean
  italic?: boolean
  underline?: boolean
  strike?: boolean
  align?: string
  valign?: string
}

/** Regra `cellIs` de formatação condicional. */
export interface CondRule {
  ranges: Merge[]
  op: string
  formulas: string[]
  /** Índice em `Book.dxfs`. */
  dxf: number
  priority: number
  stop: boolean
}

export interface Merge {
  r1: number
  c1: number
  r2: number
  c2: number
}

/** Imagem flutuante presa a uma célula (linha e coluna 1-based). */
export interface Anchor {
  row: number
  col: number
  media: string
  /** Largura original em px. */
  w: number
}

/** Uma tela: da linha com "TELA" na coluna A até a anterior ao próximo cabeçalho. */
export interface Block {
  lo: number
  hi: number
  name: string
  imgs: number
}

export interface Sheet {
  name: string
  /** Nome como está no XML (com entidades), usado para localizar a aba. */
  rawName: string
  rid: string
  part: string
  xml: string
  /** Chave "linha,coluna". */
  cells: Map<string, Cell>
  merges: Merge[]
  /** Largura em px por coluna (1-based). */
  widths: Record<number, number>
  /** Estilo padrão por coluna e por linha (para células sem estilo próprio). */
  colStyles: Record<number, number>
  rowStyles: Record<number, number>
  condRules: CondRule[]
  anchors: Anchor[]
  blocks: Block[]
}

export interface Book {
  zip: Zip
  rels(part: string): Promise<Rels>
  wb: string
  wbrels: Rels
  sheets: Sheet[]
  /** vm da célula -> rId em richValueRel. */
  vm2rid: Record<number, string>
  /** rId em richValueRel -> caminho da imagem. */
  richMedia: Record<string, string>
  /** Estilo de cada `s` de célula (cellXfs). */
  styles: CellStyle[]
  /** Estilo de cada formatação condicional (dxfs). */
  dxfs: CellStyle[]
}

/** Como a planilha é dividida em telas. */
export interface SplitOptions {
  /** `marker`: nova tela a cada linha com o marcador; `sheet`: uma tela por aba. */
  mode: 'marker' | 'sheet'
  /** Texto que abre uma tela (comparado sem diferenciar maiúsculas e sem espaços nas pontas). */
  marker: string
  /** Coluna (letra) onde o marcador fica. */
  markerCol: string
  /** Coluna (letra) de onde vem o nome da tela. */
  nameCol: string
}
