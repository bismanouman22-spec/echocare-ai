import type { ReactNode } from 'react'

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={index}>{part.slice(2, -2)}</strong>
    ) : (
      <span key={index}>{part}</span>
    ),
  )
}

export function Markdown({ text }: { text: string }) {
  if (!text.trim()) return null
  const blocks: ReactNode[] = []

  text.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim()
    if (!line) return
    if (line.startsWith('### ')) {
      blocks.push(<h3 key={index}>{inline(line.slice(4))}</h3>)
    } else if (line.startsWith('## ') || line.startsWith('# ')) {
      blocks.push(<h2 key={index}>{inline(line.replace(/^#+\s/, ''))}</h2>)
    } else if (/^[-*•]\s+/.test(line)) {
      blocks.push(<li key={index}>{inline(line.replace(/^[-*•]\s+/, ''))}</li>)
    } else if (/^\d+\.\s+/.test(line)) {
      blocks.push(<li key={index}>{inline(line.replace(/^\d+\.\s+/, ''))}</li>)
    } else {
      blocks.push(<p key={index}>{inline(line)}</p>)
    }
  })

  return <div className="markdown-body">{blocks}</div>
}