import { describe, expect, it } from 'vitest'
import { buildGrid } from './grid.ts'

const sheet = {
  cells: new Map([
    ['1,1', { text: 'TELA' }],
    ['1,2', { text: 'AREA' }],
    ['1,3', { text: 'DESCRIÇÃO' }],
    ['2,2', { text: 'Home' }],
    ['3,1', { text: '#VALUE!', vm: 1 }],
  ]),
  anchors: [{ row: 1, col: 1, media: 'xl/media/a.png', w: 300 }],
  merges: [
    { r1: 2, c1: 2, r2: 3, c2: 3 },
    { r1: 1, c1: 1, r2: 2, c2: 1 },
  ],
  widths: { 1: 400, 2: 10 },
}
const book = { vm2rid: { 1: 'rId1' }, richMedia: { rId1: 'xl/media/b.png' } }

describe('buildGrid', () => {
  const g = buildGrid(book, sheet, { lo: 1, hi: 3 })

  it('usa a linha TELA como cabeçalho e ignora mesclagem que desce dela', () => {
    expect(g.head.cells.map((c) => [c.text, c.rowSpan])).toEqual([
      ['TELA', 1],
      ['AREA', 1],
      ['DESCRIÇÃO', 1],
    ])
  })

  it('desce a imagem da linha TELA para a 1ª linha de dados', () => {
    expect(g.head.cells[0].pics).toEqual([])
    expect(g.body[0].cells[0].pics[0].media).toBe('xl/media/a.png')
  })

  it('aplica mesclagem e troca o texto de erro pela imagem em célula', () => {
    expect(g.body[0].cells[1]).toMatchObject({ text: 'Home', colSpan: 2, rowSpan: 2 })
    expect(g.body[1].cells).toHaveLength(1)
    expect(g.body[1].cells[0]).toMatchObject({ text: '', pics: [{ media: 'xl/media/b.png' }] })
  })

  it('limita a largura das colunas', () => {
    expect(g.widths).toEqual([400, 70, 90])
  })
})
