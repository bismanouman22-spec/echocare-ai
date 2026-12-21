import type { MoodOption } from '../lib/moods'

export function MoodIcon({
  mood,
  size = 16,
  className = '',
  strokeWidth,
}: {
  mood: MoodOption
  size?: number
  className?: string
  strokeWidth?: number
}) {
  const Icon = mood.icon
  return <Icon size={size} className={className} strokeWidth={strokeWidth} aria-hidden="true" />
}
