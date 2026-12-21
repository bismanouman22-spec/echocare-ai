import { ArrowRight } from 'lucide-react'

export function LanguagePair({
  source,
  target,
  className = '',
}: {
  source: string
  target: string
  className?: string
}) {
  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      <span>{source}</span>
      <ArrowRight size={11} strokeWidth={2.4} aria-hidden="true" className="shrink-0 opacity-70" />
      <span>{target}</span>
    </span>
  )
}
