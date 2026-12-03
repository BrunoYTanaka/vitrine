/** Ícones de traço (24×24), herdando a cor do texto. */
const icons = {
  left: 'm15 18-6-6 6-6',
  right: 'm9 18 6-6-6-6',
  search: 'm21 21-4.3-4.3M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z',
} as const

export default function Icon({
  name,
  className = 'size-4',
}: {
  name: keyof typeof icons
  className?: string
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={icons[name]} />
    </svg>
  )
}
