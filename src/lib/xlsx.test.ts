import { describe, expect, it } from 'vitest'
import { buildXlsx, DEFAULT_SPLIT, findBlocks, loadBook, resplit } from './xlsx.ts'
import type { Book } from './types.ts'
import { makeZip, openZip } from './zip.ts'

const enc = new TextEncoder()
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/'
const rels = (items: [id: string, type: string, target: string][]) =>
  '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  items
    .map(([id, type, target]) => `<Relationship Id="${id}" Type="${R}${type}" Target="${target}"/>`)
    .join('') +
  '</Relationships>'
const cell = (ref: string, v: string) => `<c r="${ref}" t="inlineStr"><is><t>${v}</t></is></c>`
const anchor = (row: number, rid: string) =>
  `<xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${row}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>` +
  `<xdr:ext cx="952500" cy="952500"/><xdr:pic><xdr:blipFill><a:blip r:embed="${rid}"/></xdr:blipFill></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`

// Aba com 2 telas: linhas 1-3 (imagem na linha 2, mesclagem B2:C3) e 4-6 (imagem na linha 5)
async function planilhaSintetica() {
  const rows = [
    [1, cell('A1', 'TELA') + cell('B1', 'AREA')],
    [2, cell('B2', 'Tela Alfa')],
    [3, cell('B3', 'alfa 2')],
    [4, cell('A4', 'TELA') + cell('B4', 'AREA')],
    [5, cell('B5', 'Tela Beta') + '<c r="C5"><v>7</v><f>B5&amp;C4</f></c>'],
    [6, cell('B6', 'beta 2')],
  ]
  const sheet =
    '<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetData>' +
    rows.map(([r, cs]) => `<row r="${r}">${cs}</row>`).join('') +
    '</sheetData><mergeCells count="1"><mergeCell ref="B2:C3"/></mergeCells><drawing r:id="rId1"/></worksheet>'
  const drawing =
    '<?xml version="1.0"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    anchor(1, 'rId1') +
    anchor(4, 'rId2') +
    '</xdr:wsDr>'
  const files = {
    '[Content_Types].xml':
      '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="png" ContentType="image/png"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="x"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="x"/></Types>',
    '_rels/.rels': rels([['rId1', 'officeDocument', 'xl/workbook.xml']]),
    'xl/workbook.xml':
      '<?xml version="1.0"?><workbook xmlns:r="x"><sheets><sheet name="TV" sheetId="1" r:id="rId1"/><sheet name="Vazia" sheetId="2" r:id="rId2"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': rels([
      ['rId1', 'worksheet', 'worksheets/sheet1.xml'],
      ['rId2', 'worksheet', 'worksheets/sheet2.xml'],
    ]),
    'xl/worksheets/sheet1.xml': sheet,
    'xl/worksheets/sheet2.xml': '<?xml version="1.0"?><worksheet><sheetData/></worksheet>',
    'xl/worksheets/_rels/sheet1.xml.rels': rels([['rId1', 'drawing', '../drawings/drawing1.xml']]),
    'xl/drawings/drawing1.xml': drawing,
    'xl/drawings/_rels/drawing1.xml.rels': rels([
      ['rId1', 'image', '../media/image1.png'],
      ['rId2', 'image', '../media/image2.png'],
    ]),
    'xl/media/image1.png': new Uint8Array([1, 1, 1]),
    'xl/media/image2.png': new Uint8Array([2, 2, 2]),
  }
  return zipOf(files)
}

const zipOf = (files: Record<string, string | Uint8Array<ArrayBuffer>>) =>
  makeZip(
    Object.entries(files).map(([name, d]) => ({
      name,
      data: typeof d === 'string' ? enc.encode(d) : d,
    })),
  )

// Aba única com 2 telas ("Seção" na coluna C, nome na coluna D), configuração de impressão,
// comentários e tabela
async function planilhaComExtras() {
  const ws =
    '<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetData>' +
    `<row r="1">${cell('C1', ' seção ')}</row><row r="2">${cell('D2', 'Primeira')}</row>` +
    `<row r="3">${cell('C3', 'SEÇÃO')}</row><row r="4">${cell('D4', 'Segunda')}</row>` +
    '</sheetData><pageSetup orientation="landscape" r:id="rId1"/><legacyDrawing r:id="rId2"/>' +
    '<tableParts count="1"><tablePart r:id="rId3"/></tableParts></worksheet>'
  return zipOf({
    '[Content_Types].xml':
      '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
    '_rels/.rels': rels([['rId1', 'officeDocument', 'xl/workbook.xml']]),
    'xl/workbook.xml':
      '<?xml version="1.0"?><workbook xmlns:r="x"><sheets><sheet name="Plan1" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': rels([['rId1', 'worksheet', 'worksheets/sheet1.xml']]),
    'xl/worksheets/sheet1.xml': ws,
    'xl/worksheets/_rels/sheet1.xml.rels': rels([
      ['rId1', 'printerSettings', '../printerSettings/printerSettings1.bin'],
      ['rId2', 'vmlDrawing', '../drawings/vmlDrawing1.vml'],
      ['rId3', 'table', '../tables/table1.xml'],
    ]),
    'xl/printerSettings/printerSettings1.bin': new Uint8Array([9, 9]),
    'xl/drawings/vmlDrawing1.vml': '<xml/>',
    'xl/tables/table1.xml': '<table ref="C1:D4"/>',
  })
}

const sheetNamed = (book: Book, name: string) => {
  const sh = book.sheets.find((s) => s.name === name)
  if (!sh) throw new Error(`aba ${name} não encontrada`)
  return sh
}

describe('loadBook', () => {
  it('encontra as telas pelos cabeçalhos "TELA" e conta as imagens', async () => {
    const book = await loadBook(await planilhaSintetica())
    const tv = sheetNamed(book, 'TV')
    expect(tv.blocks).toEqual([
      { lo: 1, hi: 3, name: 'Tela Alfa', imgs: 1 },
      { lo: 4, hi: 6, name: 'Tela Beta', imgs: 1 },
    ])
    expect(sheetNamed(book, 'Vazia').blocks).toEqual([])
  })
})

describe('findBlocks', () => {
  it('usa marcador e colunas escolhidos, sem diferenciar maiúsculas', async () => {
    const book = await loadBook(await planilhaComExtras(), {
      mode: 'marker',
      marker: 'Seção',
      markerCol: 'C',
      nameCol: 'D',
    })
    expect(book.sheets[0].blocks).toEqual([
      { lo: 1, hi: 2, name: 'Primeira', imgs: 0 },
      { lo: 3, hi: 4, name: 'Segunda', imgs: 0 },
    ])
  })

  it('no modo por aba, cada aba com conteúdo vira uma tela', async () => {
    const book = resplit(await loadBook(await planilhaSintetica()), {
      ...DEFAULT_SPLIT,
      mode: 'sheet',
    })
    expect(sheetNamed(book, 'TV').blocks).toEqual([{ lo: 1, hi: 6, name: 'TV', imgs: 2 }])
    expect(sheetNamed(book, 'Vazia').blocks).toEqual([])
  })

  it('não acha telas com marcador vazio ou coluna inválida', async () => {
    const tv = sheetNamed(await loadBook(await planilhaSintetica()), 'TV')
    expect(findBlocks(tv, { ...DEFAULT_SPLIT, marker: '  ' })).toEqual([])
    expect(findBlocks(tv, { ...DEFAULT_SPLIT, markerCol: '1' })).toEqual([])
  })
})

describe('buildXlsx', () => {
  it('gera a 2ª tela com linhas renumeradas, só a imagem dela e sem as outras abas', async () => {
    const book = await loadBook(await planilhaSintetica())
    const tv = sheetNamed(book, 'TV')
    const out = await openZip(await buildXlsx(book, tv, 4, 6))
    const names = [...out.entries.keys()]

    expect(names).toContain('xl/media/image2.png')
    expect(names).not.toContain('xl/media/image1.png')
    expect(names).not.toContain('xl/worksheets/sheet2.xml')
    expect(await out.text('xl/workbook.xml')).not.toContain('Vazia')

    const sheet = await out.text('xl/worksheets/sheet1.xml')
    expect(sheet).toContain('<row r="1"><c r="A1"')
    expect(sheet).toContain('<c r="B2" t="inlineStr"><is><t>Tela Beta</t>')
    expect(sheet).not.toContain('Tela Alfa')
    expect(sheet).not.toContain('<mergeCell') // a mesclagem era da 1ª tela
    expect(sheet).toContain('<c r="C2"><v>7</v></c>') // fórmula vira valor
    expect(await out.text('xl/drawings/drawing1.xml')).toMatch(/<xdr:row>1<\/xdr:row>/)

    const again = await loadBook(new Blob([await (await buildXlsx(book, tv, 4, 6)).arrayBuffer()]))
    expect(again.sheets).toHaveLength(1)
    expect(again.sheets[0].blocks).toEqual([{ lo: 1, hi: 3, name: 'Tela Beta', imgs: 1 }])
  })

  it('mantém a configuração de impressão e tira comentários e tabelas sem deixar referência quebrada', async () => {
    const book = await loadBook(await planilhaComExtras(), {
      mode: 'marker',
      marker: 'seção',
      markerCol: 'C',
      nameCol: 'D',
    })
    const out = await openZip(await buildXlsx(book, book.sheets[0], 3, 4))
    const sheet = await out.text('xl/worksheets/sheet1.xml')
    const sheetRels = await out.text('xl/worksheets/_rels/sheet1.xml.rels')

    expect(sheet).toContain('<pageSetup orientation="landscape" r:id="rId1"/>')
    expect(sheet).not.toContain('legacyDrawing')
    expect(sheet).not.toContain('tableParts')
    expect(out.has('xl/printerSettings/printerSettings1.bin')).toBe(true)
    // todo r:id que sobrou no XML da aba aponta para um relacionamento existente
    for (const [, id] of sheet.matchAll(/r:id="([^"]+)"/g))
      expect(sheetRels).toContain(`Id="${id}"`)
    expect(sheetRels).not.toContain('vmlDrawing')
    expect(sheetRels).not.toContain('table1.xml')
  })
})
