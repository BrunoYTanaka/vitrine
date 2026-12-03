import { describe, expect, it } from 'vitest'
import { buildIndex, normalize, search } from './search.ts'
import type { Cell } from './types.ts'

const sheet = (
  name: string,
  cells: [string, Cell][],
  blocks: { lo: number; hi: number; name: string }[],
) => ({
  name,
  cells: new Map(cells),
  blocks: blocks.map((b) => ({ ...b, imgs: 0 })),
})

const tv = sheet(
  'Smart TVs',
  [
    ['1,1', { text: 'TELA' }],
    ['2,2', { text: 'Menu' }],
    ['2,4', { text: 'Foco no botão "Configurações"' }],
    ['3,1', { text: 'TELA' }],
    ['4,2', { text: 'Player' }],
    ['4,4', { text: '#VALUE!', vm: 1 }],
  ],
  [
    { lo: 1, hi: 2, name: 'Menu' },
    { lo: 3, hi: 4, name: 'Player' },
  ],
)
const web = sheet(
  'Web',
  [['2,4', { text: 'Botão de configurações da conta' }]],
  [{ lo: 1, hi: 2, name: 'Conta' }],
)
const index = buildIndex([
  { sh: tv, i: 0 },
  { sh: tv, i: 1 },
  { sh: web, i: 0 },
])

describe('search', () => {
  it('ignora acentos e maiúsculas e acha em todas as abas', () => {
    const { hits, total } = search(index, 'CONFIGURACOES')
    expect(total).toBe(2)
    expect(hits.map((h) => [h.pos, h.r])).toEqual([
      [0, 2],
      [2, 2],
    ])
    expect(hits[0].text.slice(hits[0].start, hits[0].end)).toBe('Configurações')
  })

  it('mostra títulos de tela antes das células', () => {
    const { hits } = search(index, 'player')
    expect(hits[0]).toMatchObject({ title: true, pos: 1, text: 'Smart TVs › Player' })
    expect(hits[1]).toMatchObject({ title: false, pos: 1, r: 4 })
  })

  it('não busca com menos de 2 letras nem indexa o texto de erro de imagem em célula', () => {
    expect(search(index, 'm').total).toBe(0)
    expect(search(index, 'value').total).toBe(0)
  })

  it('respeita o limite mas informa o total', () => {
    const r = search(index, 'ta', 1)
    expect(r.hits).toHaveLength(1)
    expect(r.total).toBeGreaterThan(1)
  })

  it('normalize mantém o tamanho do texto', () => {
    expect(normalize('Ação É')).toBe('acao e')
  })
})
