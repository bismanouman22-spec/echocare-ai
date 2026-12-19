export function Logo({ size = 40 }: { size?: number }) {
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#8b5cf6] to-[#5b21b6] shadow-[0_6px_18px_-6px_rgba(124,58,237,0.7)]"
      style={{ width: size, height: size }}
    >
      <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <path
          d="M6 20h4.6l3-8.6 5.2 17.2 4-13.4 2.7 4.8H34"
          stroke="white"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  )
}