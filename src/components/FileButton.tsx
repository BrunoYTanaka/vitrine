import type { ReactNode } from 'react'
import { canRemember, pickFile } from '../lib/recent.ts'
import { button, primaryButton } from './ui.ts'

interface Props {
  /** `handle` vem quando o navegador permite lembrar o arquivo (Chrome/Edge). */
  onFile: (file: File | undefined, handle?: FileSystemFileHandle) => void
  primary?: boolean
  children: ReactNode
}

export default function FileButton({ onFile, primary = false, children }: Props) {
  if (canRemember)
    return (
      <button
        type="button"
        className={primary ? primaryButton : button}
        onClick={() =>
          pickFile().then(
            (p) => p && onFile(p.file, p.handle),
            () => onFile(undefined),
          )
        }
      >
        {children}
      </button>
    )

  return (
    <label
      className={`${primary ? primaryButton : button} focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-blue-600`}
    >
      {children}
      <input
        type="file"
        accept=".xlsx"
        className="sr-only"
        onChange={(e) => {
          onFile(e.target.files?.[0])
          e.target.value = '' // permite reabrir o mesmo arquivo
        }}
      />
    </label>
  )
}
