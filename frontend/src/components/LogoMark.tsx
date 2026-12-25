export default function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#16245C" />
      <path
        d="M23 47V17h11a9.5 9.5 0 0 1 0 19H23"
        fill="none"
        stroke="#FFC93C"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="44.5" cy="46" r="4.5" fill="#C9D8FA" />
    </svg>
  )
}
