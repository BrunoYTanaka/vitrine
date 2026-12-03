import type { ReactNode } from 'react'
import { button, primaryButton } from './ui.ts'

interface Props {
  onFile: (file: File | undefined) => void
  primary?: boolean
  children: ReactNode
}

export default function FileButton({ onFile, primary = false, children }: Props) {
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
