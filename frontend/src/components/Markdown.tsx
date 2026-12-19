import { Fragment } from 'react'
import type { ReactNode } from 'react'

function inline(text: string): ReactNode[] {
  const nodes: ReactNode[] = []
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g
  let last = 0
  let match: RegExpExecArray | null
  let key = 0
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) nodes.push(<Fragment key={key++}>{text.slice(last, match.index)}</Fragment>)
    const token = match[0]
    if (token.startsWith('**')) nodes.push(<strong key={key++}>{token.slice(2, -2)}</strong>)
    else if (token.startsWith('`')) nodes.push(<code key={key++}>{token.slice(1, -1)}</code>)
    else nodes.push(<em key={key++}>{token.slice(1, -1)}</em>)
    last = match.index + token.length
  }
  if (last < text.length) nodes.push(<Fragment key={key++}>{text.slice(last)}</Fragment>)
  return nodes
}

interface ListLine {
  depth: number
  ordered: boolean
  text: string
}

function renderList(items: ListLine[], start: number, depth: number): [ReactNode, number] {
  const ordered = items[start].ordered
  const children: ReactNode[] = []
  let index = start
  while (index < items.length && items[index].depth === depth && items[index].ordered === ordered) {
    const content = inline(items[index].text)
    const lineKey = index
    index += 1
    const nested: ReactNode[] = []
    while (index < items.length && items[index].depth > depth) {
      const [node, next] = renderList(items, index, items[index].depth)
      nested.push(node)
      index = next
    }
    children.push(
      <li key={lineKey}>
        {content}
        {nested}
      </li>,
    )
  }
  return [ordered ? <ol key={`l${start}`}>{children}</ol> : <ul key={`l${start}`}>{children}</ul>, index]
}

export function Markdown({ text, content }: { text?: string; content?: string }) {
  const source = text ?? content ?? ''
  if (!source.trim()) return null
  const lines = source.replace(/\r\n/g, '\n').split('\n')
  const blocks: ReactNode[] = []
  let index = 0
  let key = 0

  while (index < lines.length) {
    const raw = lines[index]
    const line = raw.trim()
    if (!line) {
      index += 1
      continue
    }

    if (line.startsWith('```')) {
      const code: string[] = []
      index += 1
      while (index < lines.length && !lines[index].trim().startsWith('```')) {
        code.push(lines[index])
        index += 1
      }
      index += 1
      blocks.push(
        <pre key={key++}>
          <code>{code.join('\n')}</code>
        </pre>,
      )
      continue
    }

    if (/^(---|\*\*\*|___)$/.test(line)) {
      blocks.push(<hr key={key++} />)
      index += 1
      continue
    }

    const heading = line.match(/^(#{1,4})\s+(.*)$/)
    if (heading) {
      const level = heading[1].length
      const content = inline(heading[2])
      if (level === 1) blocks.push(<h1 key={key++}>{content}</h1>)
      else if (level === 2) blocks.push(<h2 key={key++}>{content}</h2>)
      else if (level === 3) blocks.push(<h3 key={key++}>{content}</h3>)
      else blocks.push(<h4 key={key++}>{content}</h4>)
      index += 1
      continue
    }

    if (line.startsWith('> ')) {
      const quote: ReactNode[] = []
      let qKey = 0
      while (index < lines.length && lines[index].trim().startsWith('> ')) {
        if (qKey > 0) quote.push(<br key={`br${qKey}`} />)
        quote.push(<Fragment key={qKey++}>{inline(lines[index].trim().slice(2))}</Fragment>)
        index += 1
      }
      blocks.push(<blockquote key={key++}>{quote}</blockquote>)
      continue
    }

    if (/^[-*•]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
      const items: ListLine[] = []
      while (index < lines.length) {
        const candidate = lines[index]
        const trimmed = candidate.trim()
        const bullet = trimmed.match(/^([-*•]|\d+\.)\s+(.*)$/)
        if (!bullet) break
        const indent = (candidate.match(/^\s*/)?.[0] ?? '').replace(/\t/g, '  ').length
        items.push({ depth: Math.floor(indent / 2), ordered: /\d+\./.test(bullet[1]), text: bullet[2] })
        index += 1
      }
      const [listNode] = renderList(items, 0, items[0].depth)
      blocks.push(<Fragment key={key++}>{listNode}</Fragment>)
      continue
    }

    const paragraph: ReactNode[] = [inline(line)]
    index += 1
    while (
      index < lines.length &&
      lines[index].trim() &&
      !/^(#{1,4}\s|[-*•]\s|\d+\.\s|>\s|```|---|\*\*\*)/.test(lines[index].trim())
    ) {
      paragraph.push(' ', inline(lines[index].trim()))
      index += 1
    }
    blocks.push(<p key={key++}>{paragraph}</p>)
  }

  return <div className="markdown-body">{blocks}</div>
}
