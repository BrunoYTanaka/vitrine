# Vitrine

[![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)](https://vite.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06b6d4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Vitest](https://img.shields.io/badge/testes-Vitest-6e9f18?logo=vitest&logoColor=white)](https://vitest.dev)
[![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-green)](LICENSE)
[![Site](https://img.shields.io/badge/site-vitrine--xi--five.vercel.app-000?logo=vercel)](https://vitrine-xi-five.vercel.app)
[![100% no navegador](https://img.shields.io/badge/100%25-no_navegador-0f172a)](#só-visualiza-não-altera-nada)

Visualizador de planilhas .xlsx, tela por tela.

**Acesse:** https://vitrine-xi-five.vercel.app

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/tela-escuro.png">
  <img alt="Tela inicial do Vitrine, com o botão Abrir planilha e os controles de tema" src="docs/tela-claro.png">
</picture>

Abre uma planilha (.xlsx) no navegador, mostra cada tela com seus dados e imagens e baixa um .xlsx só da tela escolhida. O arquivo é lido localmente e não sai do
computador.

Por padrão, uma tela começa em cada linha com `TELA` na coluna A e vai até a linha anterior
ao próximo cabeçalho. No painel **Divisão** dá para trocar o marcador e as colunas ou ver cada
aba como uma tela, o que permite abrir outras planilhas.

## Só visualiza, não altera nada

O Vitrine é apenas um visualizador:

- **Não altera a planilha.** O arquivo original só é lido, nunca gravado. O botão "Baixar .xlsx
  desta tela" gera um arquivo novo, separado.
- **Não envia nada.** Não há servidor nem backend: a leitura acontece toda no navegador e os
  dados não saem do computador.
- **Não guarda os dados.** O navegador guarda só preferências: tema, opções de divisão, a tela
  em que você parou e, no Chrome/Edge, a localização da última planilha aberta (nunca uma
  cópia dela). "Esquecer" apaga essa localização.

## Stack

- [React 19](https://react.dev) + [TypeScript 7](https://www.typescriptlang.org) (modo estrito)
- [Vite 8](https://vite.dev) e [Tailwind CSS 4](https://tailwindcss.com)
- Leitura e escrita de .xlsx/.zip feitas no próprio projeto, com as APIs do navegador
  (`DecompressionStream`, `CompressionStream`, File System Access): nenhuma dependência de
  runtime além do React
- Qualidade: [oxlint](https://oxc.rs), [Prettier](https://prettier.io),
  [Vitest](https://vitest.dev), [Husky](https://typicode.github.io/husky) + lint-staged e
  [commitlint](https://commitlint.js.org), EditorConfig

## Recursos

- **Cores e formatação da planilha**: fundo, cor do texto, negrito, itálico, sublinhado,
  tachado, alinhamento e formatação condicional ("valor da célula"). Texto sem contraste com o
  fundo vira preto ou branco, e no tema escuro as cores de fundo ficam mais escuras.
- **Busca global** (`Ctrl+K`, `⌘K` ou `/`): procura nos nomes das telas e no texto das células de
  todas as abas, sem diferenciar acentos e maiúsculas. `Enter` abre a tela e destaca a linha.
- **Navegação**: setas na barra do topo ou `Shift+←` / `Shift+→`. As setas sozinhas rolam a tabela.
- **Última planilha** (Chrome e Edge): o navegador lembra onde está o arquivo, sem guardar uma cópia
  dele. Depois de recarregar, **Reabrir** volta para a tela em que você parou. **Esquecer** apaga a
  lembrança.
- **Proteção contra F5**: com uma planilha aberta, recarregar ou fechar a aba pede confirmação.
- **Tema** claro, escuro ou o do sistema.

## Uso

```sh
npm install
npm run dev
```

## Scripts

| Script                 | O que faz                                   |
| ---------------------- | ------------------------------------------- |
| `npm run dev`          | Servidor de desenvolvimento (Vite)          |
| `npm run build`        | Build de produção em `dist/`                |
| `npm run preview`      | Serve o build                               |
| `npm run lint`         | oxlint (React, TS, hooks, jsx-a11y, vitest) |
| `npm run lint:fix`     | oxlint com correção automática              |
| `npm run format`       | Prettier em todo o projeto                  |
| `npm run format:check` | Confere a formatação sem alterar            |
| `npm test`             | Testes (Vitest)                             |
| `npm run typecheck`    | Checagem de tipos (`tsc -b`)                |

O Husky roda `lint-staged` (oxlint + Prettier nos arquivos do commit) e a checagem de tipos e os testes antes de
cada commit.

As mensagens de commit seguem [Conventional Commits](https://www.conventionalcommits.org)
(checadas pelo commitlint no hook `commit-msg`) e não levam `Co-authored-by`.

## Estrutura

- `src/lib/zip.ts`: leitura de .zip por partes (não carrega o arquivo inteiro) e escrita de .zip.
- `src/lib/xlsx.ts`: lê a pasta de trabalho, acha as telas e gera o .xlsx de uma tela.
- `src/lib/grid.ts`: monta a grade de exibição (mesclagens, imagens e estilo de cada célula).
- `src/lib/styles.ts`: cores e fontes da planilha, tema do Excel e formatação condicional.
- `src/lib/search.ts`: índice e busca em todas as telas.
- `src/lib/recent.ts`: última planilha aberta e tela em que parou.
- `src/lib/settings.ts`: opções de divisão em telas salvas no navegador.
- `src/lib/types.ts`: tipos do domínio (pasta de trabalho, aba, tela).
- `src/components/`: interface (barra do topo, busca, divisão, tela vazia, visualização da tela,
  tema claro/escuro).
