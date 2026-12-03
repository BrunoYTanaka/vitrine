# Vitrine

Visualizador de planilhas .xlsx, tela por tela.

Abre uma planilha (.xlsx) no navegador, mostra cada tela com seus dados e
imagens e baixa um .xlsx só da tela escolhida. O arquivo é lido localmente e não sai do
computador.

Por padrão, uma tela começa em cada linha com `TELA` na coluna A e vai até a linha anterior
ao próximo cabeçalho. No painel **Divisão** dá para trocar o marcador e as colunas ou ver cada
aba como uma tela, o que permite abrir outras planilhas.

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
- `src/lib/grid.ts`: monta a grade de exibição (mesclagens e imagens na célula certa).
- `src/lib/types.ts`: tipos do domínio (pasta de trabalho, aba, tela).
- `src/components/`: interface (barra do topo, tela vazia, visualização da tela, tema claro/escuro).
