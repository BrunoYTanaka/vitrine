import { describe, expect, it } from 'vitest'
import {
  applyTint,
  cellColors,
  condStyle,
  contrast,
  parseCondRules,
  parseStyles,
  parseTheme,
} from './styles.ts'
import type { Cell } from './types.ts'

const theme = parseTheme(`<a:clrScheme name="x">
  <a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1>
  <a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>
  <a:dk2><a:srgbClr val="44546A"/></a:dk2><a:lt2><a:srgbClr val="E7E6E6"/></a:lt2>
  <a:accent1><a:srgbClr val="4472C4"/></a:accent1></a:clrScheme>`)

const stylesXml = `<styleSheet>
<fonts count="3"><font><sz val="11"/><color theme="1"/></font>
<font><b/><u/><color rgb="FFFF0000"/></font><font><i/><strike/><color theme="4"/></font></fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor theme="0" tint="-0.14999847407452621"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/></patternFill></fill></fills>
<cellXfs count="4"><xf fontId="0" fillId="0"/>
<xf fontId="1" fillId="2" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf fontId="2" fillId="3"/><xf fontId="0" fillId="2"/></cellXfs>
<dxfs count="1"><dxf><font><color rgb="FF9C5700"/></font><fill><patternFill><bgColor rgb="FFFFEB9C"/></patternFill></fill></dxf></dxfs>
</styleSheet>`

describe('styles', () => {
  it('lê o tema na ordem do Excel (0 = lt1, 1 = dk1)', () => {
    expect(theme.slice(0, 5)).toEqual(['FFFFFF', '000000', 'E7E6E6', '44546A', '4472C4'])
  })

  it('aplica o tom como o Excel', () => {
    expect(applyTint('FFFFFF', -0.14999847407452621)).toBe('D9D9D9')
    expect(applyTint('FFFFFF', -0.0499893185216834)).toBe('F2F2F2')
    expect(applyTint('4472C4', 0.5999938962981048)).toBe('B4C7E7')
  })

  it('resolve fundo, fonte e alinhamento; ignora preto e branco padrão', () => {
    const { xfs, dxfs } = parseStyles(stylesXml, theme)
    expect(xfs[0]).toEqual({})
    expect(xfs[1]).toEqual({
      bold: true,
      underline: true,
      color: '#FF0000',
      bg: '#D9D9D9',
      align: 'center',
      valign: 'middle',
    })
    expect(xfs[2]).toEqual({ italic: true, strike: true, color: '#4472C4' })
    expect(xfs[3]).toEqual({ bg: '#D9D9D9' })
    expect(dxfs[0]).toEqual({ color: '#9C5700', bg: '#FFEB9C' })
  })

  it('formatação condicional "diferente de" com referência relativa', () => {
    const rules = parseCondRules(`<conditionalFormatting sqref="E3:E5 E8:E9">
      <cfRule type="cellIs" dxfId="0" priority="1" operator="notEqual"><formula>$H3</formula></cfRule>
      </conditionalFormatting>`)
    const cells = new Map<string, Cell>([
      ['3,5', { text: 'Botão' }],
      ['3,8', { text: 'botão' }],
      ['4,5', { text: 'Menu' }],
      ['4,8', { text: 'Menus' }],
      ['8,8', { text: 'x' }],
    ])
    const dxfs = [{ bg: '#FFEB9C' }]
    expect(condStyle(rules, dxfs, 3, 5, cells)).toBeUndefined() // igual, sem diferenciar maiúsculas
    expect(condStyle(rules, dxfs, 4, 5, cells)).toEqual({ bg: '#FFEB9C' })
    expect(condStyle(rules, dxfs, 5, 5, cells)).toBeUndefined() // vazio = vazio
    expect(condStyle(rules, dxfs, 8, 5, cells)).toEqual({ bg: '#FFEB9C' }) // segundo intervalo
    expect(condStyle(rules, dxfs, 6, 5, cells)).toBeUndefined() // fora do sqref
    expect(condStyle(rules, dxfs, 4, 8, cells)).toBeUndefined() // outra coluna
  })
})

describe('cellColors', () => {
  it('troca texto sem contraste por preto ou branco', () => {
    // vermelho-escuro sobre vermelho, como na planilha
    const c = cellColors({ bg: '#FF0000', color: '#C00000' })
    expect(c.fg).toBe('#000000')
    expect(contrast(c.fgDark!, c.bgDark!)).toBeGreaterThanOrEqual(3)
  })

  it('mantém a cor quando o contraste basta e escurece o fundo no tema escuro', () => {
    const c = cellColors({ bg: '#FFEB9C', color: '#9C5700' })
    expect(c.fg).toBe('#9C5700')
    expect(c.bg).toBe('#FFEB9C')
    expect(contrast(c.bgDark!, '#0F172A')).toBeLessThan(contrast('#FFEB9C', '#0F172A'))
  })

  it('fundo sem cor de texto usa preto automático; texto sem fundo segue o tema', () => {
    expect(cellColors({ bg: '#D9D9D9' }).fg).toBe('#000000')
    expect(cellColors({ bold: true })).toEqual({})
  })
})
