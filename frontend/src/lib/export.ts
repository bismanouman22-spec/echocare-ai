function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function inlineHtml(text: string): string {
  let out = escapeHtml(text)
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>')
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  out = out.replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>')
  return out
}

interface ListLine {
  depth: number
  ordered: boolean
  text: string
}

function renderList(items: ListLine[], start: number, depth: number): [string, number] {
  const ordered = items[start].ordered
  const parts: string[] = []
  let index = start
  while (index < items.length && items[index].depth === depth && items[index].ordered === ordered) {
    const content = inlineHtml(items[index].text)
    index += 1
    let nested = ''
    while (index < items.length && items[index].depth > depth) {
      const [html, next] = renderList(items, index, items[index].depth)
      nested += html
      index = next
    }
    parts.push(`<li>${content}${nested}</li>`)
  }
  return [`<${ordered ? 'ol' : 'ul'}>${parts.join('')}</${ordered ? 'ol' : 'ul'}>`, index]
}

export function markdownToHtml(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  const html: string[] = []
  let index = 0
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
      html.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`)
      continue
    }

    if (/^(---|\*\*\*|___)$/.test(line)) {
      html.push('<hr/>')
      index += 1
      continue
    }

    const heading = line.match(/^(#{1,4})\s+(.*)$/)
    if (heading) {
      const level = heading[1].length
      html.push(`<h${level}>${inlineHtml(heading[2])}</h${level}>`)
      index += 1
      continue
    }

    if (line.startsWith('> ')) {
      const quote: string[] = []
      while (index < lines.length && lines[index].trim().startsWith('> ')) {
        quote.push(inlineHtml(lines[index].trim().slice(2)))
        index += 1
      }
      html.push(`<blockquote>${quote.join('<br/>')}</blockquote>`)
      continue
    }

    if (/^[-*•]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
      const items: ListLine[] = []
      while (index < lines.length) {
        const candidate = lines[index]
        const trimmed = candidate.trim()
        const bullet = trimmed.match(/^([-*•]|\d+\.)\s+(.*)$/)
        if (!bullet) break
        const indent = candidate.match(/^\s*/)?.[0].replace(/\t/g, '  ').length ?? 0
        items.push({ depth: Math.floor(indent / 2), ordered: /\d+\./.test(bullet[1]), text: bullet[2] })
        index += 1
      }
      const [listHtml] = renderList(items, 0, items[0].depth)
      html.push(listHtml)
      continue
    }

    const paragraph: string[] = [inlineHtml(line)]
    index += 1
    while (
      index < lines.length &&
      lines[index].trim() &&
      !/^(#{1,4}\s|[-*•]\s|\d+\.\s|>\s|```|---|\*\*\*)/.test(lines[index].trim())
    ) {
      paragraph.push(inlineHtml(lines[index].trim()))
      index += 1
    }
    html.push(`<p>${paragraph.join(' ')}</p>`)
  }
  return html.join('\n')
}

export interface NotesPdfInput {
  title: string
  subject?: string
  date: string
  meta?: string
  summary?: string
  notes: string
  generatedBy?: string
}

function safeFilename(title: string): string {
  return `${title.replace(/[^\w\d\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'lecture'}-notes`
}

export function notesFilename(title: string, extension: string): string {
  return `${safeFilename(title)}.${extension}`
}

export function exportNotesPdf(input: NotesPdfInput): boolean {
  const win = window.open('', '_blank', 'width=920,height=1040')
  if (!win) return false
  const summaryHtml = input.summary ? `<section class="summary"><h2>Lecture summary</h2><p>${escapeHtml(input.summary)}</p></section>` : ''
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(input.title)} — EchoCare AI Notes</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; background: #f4f1fa; color: #1c1530; font-family: "Segoe UI", "Inter", Arial, sans-serif; }
  .toolbar { position: sticky; top: 0; display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px 24px; background: #1c1033; color: #fff; }
  .toolbar span { font-size: 13px; opacity: 0.8; }
  .toolbar button { border: 0; border-radius: 10px; padding: 10px 18px; font-weight: 700; font-size: 13px; cursor: pointer; color: #fff; background: linear-gradient(120deg, #7c3aed, #a855f7); }
  .page { max-width: 820px; margin: 28px auto; background: #fff; border-radius: 16px; padding: 44px 52px; box-shadow: 0 10px 40px -18px rgba(28, 16, 51, 0.3); }
  .brand { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #ede7fb; padding-bottom: 14px; margin-bottom: 22px; font-size: 12px; color: #6f6584; }
  .brand strong { color: #7c3aed; font-size: 14px; letter-spacing: 0.02em; }
  h1 { font-size: 26px; margin: 0 0 6px; letter-spacing: -0.02em; }
  .meta { color: #6f6584; font-size: 12.5px; margin: 0 0 22px; }
  .summary { background: #f7f4fd; border: 1px solid #e6def6; border-radius: 12px; padding: 14px 18px; margin-bottom: 24px; }
  .summary h2 { margin: 0 0 6px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; color: #7c3aed; }
  .summary p { margin: 0; font-size: 13.5px; line-height: 1.65; }
  h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.08em; color: #7c3aed; margin: 22px 0 8px; }
  h3 { font-size: 15px; margin: 18px 0 6px; }
  h4 { font-size: 14px; margin: 14px 0 4px; }
  p { font-size: 13.5px; line-height: 1.7; margin: 8px 0; }
  ul, ol { margin: 8px 0; padding-left: 22px; }
  li { font-size: 13.5px; line-height: 1.65; margin: 4px 0; }
  strong { font-weight: 700; }
  code { background: #f3eefc; border-radius: 4px; padding: 1px 5px; font-family: Consolas, monospace; font-size: 12px; }
  blockquote { margin: 10px 0; padding: 8px 14px; border-left: 3px solid #a78bfa; background: #f7f4fd; border-radius: 0 8px 8px 0; color: #4c4168; }
  hr { border: 0; border-top: 1px solid #e6def6; margin: 18px 0; }
  footer { margin-top: 30px; padding-top: 12px; border-top: 1px solid #ede7fb; font-size: 11px; color: #8a7fa3; }
  @media print {
    body { background: #fff; }
    .toolbar { display: none; }
    .page { box-shadow: none; margin: 0; max-width: none; padding: 24px 8px; border-radius: 0; }
    h2, h3 { break-after: avoid; }
  }
</style>
</head>
<body>
  <div class="toolbar"><span>EchoCare AI — Notes export</span><button onclick="window.print()">Print / Save as PDF</button></div>
  <main class="page">
    <div class="brand"><strong>EchoCare AI</strong><span>${escapeHtml(input.date)}</span></div>
    <h1>${escapeHtml(input.title)}</h1>
    <p class="meta">${escapeHtml(input.meta ?? '')}</p>
    ${summaryHtml}
    <article>${markdownToHtml(input.notes || '')}</article>
    <footer>${escapeHtml(input.generatedBy ?? 'Generated with EchoCare AI. Verify important facts with your course material.')}</footer>
  </main>
  <script>window.addEventListener('load', function () { setTimeout(function () { try { window.focus(); window.print(); } catch (e) {} }, 350); });</script>
</body>
</html>`
  win.document.open()
  win.document.write(html)
  win.document.close()
  return true
}
