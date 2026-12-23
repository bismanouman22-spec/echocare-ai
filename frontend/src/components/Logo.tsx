export function Logo({ size = 40, className = '' }: { size?: number; className?: string }) {
  return (
    <span
      className={`logo-mark relative inline-flex shrink-0 items-center justify-center rounded-[31%] text-white ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <span className="logo-mark-ring pointer-events-none absolute inset-0 rounded-[31%]" />
      <span className="logo-mark-sheen pointer-events-none absolute inset-0 rounded-[31%]" />
      <svg
        width={size * 0.68}
        height={size * 0.68}
        viewBox="0 0 44 44"
        fill="none"
        className="relative"
        aria-hidden="true"
      >
        <path
          d="M8 23.2h6.1l3.3-9.4 5.2 18.6 4-14 2.6 4.8H36"
          stroke="white"
          strokeWidth="3.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M31.4 11.2c2.4.9 4.1 3.1 4.3 5.8"
          stroke="white"
          strokeOpacity="0.55"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <circle cx="35.4" cy="9.2" r="1.45" fill="white" fillOpacity="0.8" />
      </svg>
    </span>
  )
}

export function BrandLockup({
  size = 36,
  name = 'EchoCare AI',
  sub,
  className = '',
  textClassName = '',
  subClassName = '',
}: {
  size?: number
  name?: string
  sub?: string
  className?: string
  textClassName?: string
  subClassName?: string
}) {
  return (
    <span className={`brand-lockup flex min-w-0 items-center gap-2.5 ${className}`}>
      <Logo size={size} />
      <span className={`min-w-0 ${textClassName}`}>
        <span className="block truncate text-[15px] font-extrabold leading-tight tracking-tight">{name}</span>
        {sub && (
          <span className={`block truncate text-[9.5px] font-semibold uppercase tracking-[0.18em] opacity-60 ${subClassName}`}>
            {sub}
          </span>
        )}
      </span>
    </span>
  )
}
