import { describe, expect, it } from 'vitest'
import { buildXlsx, loadBook } from './xlsx.ts'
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
  return makeZip(
    Object.entries(files).map(([name, d]) => ({
      name,
      data: typeof d === 'string' ? enc.encode(d) : d,
    })),
  )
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
})
