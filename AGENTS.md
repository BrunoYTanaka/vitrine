# AGENTS.md

Guia para agentes de código neste repositório. Leia antes de alterar qualquer coisa.

## O que é

**Vitrine**: visualizador de planilhas .xlsx grandes (centenas de MB, quase tudo imagens PNG 4K).
Roda 100% no navegador: o arquivo é lido localmente e nunca é enviado a lugar nenhum. Mostra cada
tela com seus dados e imagens e baixa um .xlsx só daquela tela.

Stack: React 19 + TypeScript 7 (estrito) + Vite 8 + Tailwind CSS 4. Sem backend, sem
dependências de runtime além de React.

## Comandos

```sh
npm run dev          # servidor de desenvolvimento
npm run typecheck    # tsc -b
npm run lint         # oxlint (react, typescript, jsx-a11y, vitest)
npm run format       # prettier --write .
npm test             # vitest run
npm run build        # tsc -b && vite build
```

Antes de concluir uma tarefa, rode `typecheck`, `lint`, `test` e `build`. O Husky roda
`lint-staged` + `typecheck` + `test` no pre-commit; não use `--no-verify`.

## Estrutura

- `src/lib/zip.ts`: lê .zip por partes com `Blob.slice` + `DecompressionStream` (nunca carrega
  o arquivo inteiro) e escreve .zip com `CompressionStream`. Sem bibliotecas de zip.
- `src/lib/xlsx.ts`: `loadBook` (lê a pasta de trabalho e acha as telas) e `buildXlsx` (gera o
  .xlsx de uma tela).
- `src/lib/grid.ts`: monta a grade exibida (mesclagens, imagens na célula certa).
- `src/lib/styles.ts`: cores e fontes da planilha (`styles.xml` + tema, com o tom das cores de
  tema) e formatação condicional `cellIs`, aplicadas na grade.
- `src/lib/recent.ts`: última planilha aberta. Guarda só o atalho do arquivo
  (`FileSystemFileHandle`, Chrome/Edge) no IndexedDB, nunca o conteúdo, e a tela em que parou no
  `localStorage`. Em outros navegadores, `FileButton` cai no `<input type=file>` e nada é lembrado.
- `src/lib/search.ts`: índice e busca global (títulos de tela e texto de células, sem acento e
  sem caixa). Atalhos em `App.tsx`: Ctrl/⌘+K ou `/` abrem a busca, Shift+← / Shift+→ trocam de tela (seta sozinha rola a página).
- `src/lib/types.ts`: tipos do domínio (`Book`, `Sheet`, `Block`, `Cell`…).
- `src/components/`: interface. `ui.ts` guarda as classes Tailwind compartilhadas (botões,
  selects, texto secundário).

## Regras de domínio (não óbvias)

- **Divisão em telas** (`findBlocks` em `xlsx.ts`, configurável no painel "Divisão" e salva no
  `localStorage`):
  - por marcador (padrão): cada linha com o marcador (`TELA`) na coluna escolhida (`A`) abre uma
    tela, que vai até a linha anterior ao próximo marcador. A comparação ignora maiúsculas e
    espaços nas pontas. O nome é o primeiro valor não vazio da coluna de nome (`B`);
  - por aba: a aba inteira é uma tela, com a primeira linha como cabeçalho.
- Mudar a divisão chama `resplit`, que refaz as telas sem reler o arquivo.
- A primeira linha da tela vira o cabeçalho fixo da tabela. Imagem presa nela desce para a 1ª linha de
  dados, e mesclagem que desce dela é ignorada na exibição.
- Estilo exibido: o da célula (`s`; célula sem `s` usa o estilo 0), senão o da linha
  (`customFormat`), senão o da coluna; a formatação condicional vem por cima. Só regras `cellIs`
  são avaliadas, com referência relativa ao canto do 1º intervalo.
- Cores (`cellColors`): preto e branco padrão seguem o tema do app; com fundo e sem cor de texto, o
  texto é preto (como no Excel). Texto com contraste < 3:1 vira preto ou branco. No tema escuro o
  fundo é misturado ao fundo da tabela (35%). As cores vão em variáveis CSS lidas por `.xl-bg` e
  `.xl-fg` em `index.css`.
- Há dois tipos de imagem: **flutuantes** (`xl/drawings`, presas pela linha `<xdr:from>`) e
  **dentro de célula** (rich data: `vm` → `metadata.xml` → `rdrichvalue.xml` →
  `richValueRel.xml`). Toda mudança precisa tratar os dois.
- No .xlsx gerado: as linhas são renumeradas a partir de 1, as fórmulas viram o valor já calculado
  (apontavam para outras telas), a formatação condicional, os links e as mesclagens são recortados
  e deslocados, e as imagens em célula de outras telas apontam para um PNG 1×1 (`vazio.png`), para
  não carregar 37 MB em todo arquivo.
- O .xlsx gerado só mantém os relacionamentos da aba que o XML final ainda referencia (links,
  desenho, configuração de impressão…). Comentários (`legacyDrawing`) e tabelas (`tableParts`)
  são removidos, porque guardam referências de célula em partes próprias que não são recortadas.

## Convenções

- O XML é manipulado **por regex sobre o texto original**, de propósito: preserva estilos e partes
  desconhecidas byte a byte. Não troque por um parser que reescreva o documento.
- Use `must()` em `xlsx.ts` quando um `match` for obrigatório. Não use `!` para silenciar.
- Bytes binários são `Bytes` (`Uint8Array<ArrayBuffer>`), exigido por `Blob` e `Response` no
  TypeScript atual.
- Imports relativos levam extensão `.ts`/`.tsx`; tipos usam `import type` (`verbatimModuleSyntax`).
- Texto de interface, comentários e mensagens de erro são em **português do Brasil**.
- Tema: classe `dark` no `<html>` (`@custom-variant dark` em `index.css`). A regra de escolha
  existe em dois lugares, no script inline de `index.html` (evita piscar) e em `ThemeToggle.tsx`.
  Mantenha os dois iguais.
- Acessibilidade é o tema do produto: rótulos em todo controle, `jsx-a11y` sem avisos, imagens com
  `alt` e clicáveis só via `<button>`.

## Commits

- Siga **Conventional Commits**: `tipo(escopo opcional): descrição`, com tipo `feat`, `fix`,
  `refactor`, `test`, `docs`, `style`, `perf`, `build`, `ci` ou `chore`. Descrição curta, em
  português e no imperativo (ex.: `feat(ui): adiciona seletor de tema`).
- **Nunca** adicione o trailer `Co-authored-by` (nem atribuição a agente/IA) na mensagem.
- O hook `commit-msg` do Husky barra os dois casos (commitlint com `config-conventional` +
  checagem de `Co-authored-by`).

## Testes

- `src/lib/*.test.ts` usam planilhas sintéticas montadas em memória com `makeZip`. Não versione
  planilhas reais: podem ter dados internos e centenas de MB.
- Mudança em `xlsx.ts` ou `zip.ts`: além dos testes, confira com o arquivo real que os 90 .xlsx
  gerados continuam corretos (mesmas partes e mesmo conteúdo da versão anterior, contagem de
  células e imagens por aba e abertura no LibreOffice).
