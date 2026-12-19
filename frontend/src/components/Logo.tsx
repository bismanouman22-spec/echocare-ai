export function Logo({ size = 40 }: { size?: number }) {
  return (
    <div
      className="relative flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#8b5cf6] via-[#7c3aed] to-[#5b21b6] shadow-[0_8px_22px_-6px_rgba(124,58,237,0.8)]"
      style={{ width: size, height: size }}
    >
      <span
        className="pointer-events-none absolute inset-0 rounded-xl opacity-60"
        style={{ boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.35)' }}
      />
      <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <path
          d="M5 20h4.6l3-8.6 5.2 17.2 4-13.4 2.7 4.8H35"
          stroke="white"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  )
}
