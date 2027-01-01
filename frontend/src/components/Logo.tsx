const MARK_SRC = '/images/echocare-mark.webp'

export function Logo({ size = 40, className = '' }: { size?: number; className?: string }) {
  return (
    <span
      className={`logo-mark relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[28%] ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <img
        src={MARK_SRC}
        alt=""
        width={size}
        height={size}
        className="logo-mark-img absolute inset-0 h-full w-full object-cover"
        draggable={false}
      />
      <span className="logo-mark-ring pointer-events-none absolute inset-0 rounded-[28%]" />
      <span className="logo-mark-sheen pointer-events-none absolute inset-0 rounded-[28%]" />
    </span>
  )
}

export function LogoBanner({ width = 260, className = '' }: { width?: number; className?: string }) {
  const markSize = Math.max(32, Math.round(width * 0.195))
  const nameSize = Math.max(13, width * 0.08)
  const tagSize = Math.max(6.5, width * 0.0305)
  return (
    <span
      className={`logo-banner relative inline-flex shrink-0 items-center overflow-hidden ${className}`}
      style={{ width, padding: `${Math.max(5, width * 0.028)}px ${Math.max(8, width * 0.042)}px` }}
    >
      <Logo size={markSize} className="relative" />
      <span className="logo-banner-divider relative mx-[2.5%] shrink-0" aria-hidden="true" />
      <span className="relative min-w-0 leading-none">
        <span className="logo-banner-name block truncate" style={{ fontSize: nameSize }}>
          EchoCare <span className="brand-ai">AI</span>
        </span>
        <span
          className="logo-banner-tag block truncate"
          style={{ fontSize: tagSize, letterSpacing: `${Math.max(1, width * 0.0055)}px` }}
        >
          Understand Every Lecture
        </span>
      </span>
    </span>
  )
}

function BrandName({ name }: { name: string }) {
  if (name === 'EchoCare AI') {
    return (
      <>
        EchoCare <span className="brand-ai">AI</span>
      </>
    )
  }
  return <>{name}</>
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
        <span className="block truncate text-[15px] font-extrabold leading-tight tracking-tight">
          <BrandName name={name} />
        </span>
        {sub && (
          <span className={`block truncate text-[9.5px] font-semibold uppercase tracking-[0.18em] opacity-60 ${subClassName}`}>
            {sub}
          </span>
        )}
      </span>
    </span>
  )
}
