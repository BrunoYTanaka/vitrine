const base =
  'inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-default disabled:opacity-35'

const neutral =
  'border-slate-200 bg-white hover:border-blue-600 disabled:hover:border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:disabled:hover:border-slate-700'

export const button = `${base} ${neutral} px-3 py-1.5`

/** Botão quadrado só com ícone, do mesmo tamanho dos selects ao lado. */
export const iconButton = `${base} ${neutral} size-[34px] justify-center`

export const primaryButton = `${base} border-blue-600 bg-blue-600 px-3 py-1.5 text-white hover:bg-blue-700`

export const select =
  'rounded-lg border border-slate-200 bg-white px-2 py-1.5 hover:border-blue-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-slate-700 dark:bg-slate-900'

export const muted = 'text-slate-500 dark:text-slate-400'

export const kbd =
  'rounded border border-slate-200 bg-slate-50 px-1.5 font-sans text-[11px] text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'

/** Atalho com Ctrl no Windows/Linux e ⌘ no Mac. */
export const modKey =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘' : 'Ctrl'
