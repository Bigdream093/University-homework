import sanitizeHtml from 'sanitize-html'
import { httpError } from './httpError.js'

const options = {
  allowedTags: [
    'p',
    'br',
    'h1',
    'h2',
    'h3',
    'h4',
    'strong',
    'em',
    'u',
    's',
    'blockquote',
    'pre',
    'code',
    'ul',
    'ol',
    'li',
    'a',
    'span',
    'mark',
    'img',
    'table',
    'colgroup',
    'col',
    'thead',
    'tbody',
    'tfoot',
    'tr',
    'th',
    'td',
  ],
  allowedAttributes: {
    a: ['href', 'target', 'rel'],
    img: ['src', 'alt', 'title', 'width', 'align'],
    '*': ['style'],
    td: ['colspan', 'rowspan', 'colwidth', 'style'],
    th: ['colspan', 'rowspan', 'colwidth', 'style'],
    col: ['style'],
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: { img: ['https'] },
  allowedStyles: {
    '*': {
      color: [/^#[0-9a-f]{3,8}$/i, /^rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)$/i],
      'background-color': [/^#[0-9a-f]{3,8}$/i, /^rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)$/i],
      'font-family': [/^(微软雅黑|宋体|黑体|楷体|仿宋)$/],
      'font-size': [/^(12|14|16|18|20|24|28|32)px$/],
      'line-height': [/^(1|1\.5|1\.75|2)$/],
      'text-indent': [/^2em$/],
      'text-align': [/^(left|center|right|justify)$/],
    },
    col: { width: [/^\d{1,4}px$/] },
    td: { 'min-width': [/^\d{1,4}px$/] },
    th: { 'min-width': [/^\d{1,4}px$/] },
  },
  transformTags: {
    a: (_tag, attrs) => ({
      tagName: 'a',
      attribs: { ...attrs, target: '_blank', rel: 'noopener noreferrer' },
    }),
    img: (_tag, attrs) => {
      const src = attrs.src || ''
      const width = /^([1-9]\d?|100)%$/.test(attrs.width) ? attrs.width : undefined
      const align = ['left', 'center', 'right'].includes(attrs.align) ? attrs.align : undefined
      return editorImagePattern.test(src) || /^https:\/\//i.test(src)
        ? {
            tagName: 'img',
            attribs: { src, width, align, alt: attrs.alt || '图片', title: attrs.title || '' },
          }
        : { tagName: 'span', text: '[图片不可用]' }
    },
  },
}

export function sanitizeRichText(content) {
  return sanitizeHtml(String(content || ''), options).trim()
}

export function imageIds(content) {
  const ids = new Set()
  for (const match of String(content || '').matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)) {
    const found = editorImagePattern.exec(match[1])
    if (found) ids.add(found[1])
  }
  return ids
}

export function richTextSummary(content, limit = 160, alreadySanitized = false) {
  const safeContent = alreadySanitized ? String(content || '') : sanitizeRichText(content)
  const text = sanitizeHtml(safeContent, { allowedTags: [], allowedAttributes: {} })
  return summaryText(text, limit)
}

// 摘要按格式分流：纯文本直接截断，避免 <、> 被当成 HTML 标签丢弃。
export function contentSummary(content, format, limit = 160) {
  if (format !== 'html') return summaryText(content, limit)
  return richTextSummary(content, limit)
}

export function richTextValue(
  value,
  label,
  max = 50000,
  required = true,
  alreadySanitized = false,
) {
  const content = alreadySanitized ? String(value || '').trim() : sanitizeRichText(value)
  if (content.length > max) throw httpError(400, `${label}不能超过${max}个字符`)
  if (required && !richTextSummary(content, 1, true) && !/<img\b/i.test(content))
    throw httpError(400, `${label}不能为空`)
  return content
}

export const editorImagePattern = /^\/api\/editor-images\/([a-f0-9-]{36})$/

export function summaryText(value, limit = 160) {
  return Array.from(
    String(value || '')
      .replace(/\s+/g, ' ')
      .trim(),
  )
    .slice(0, limit)
    .join('')
}

export function contentFormat(value = 'plain') {
  if (!['plain', 'html'].includes(value)) throw httpError(400, '正文格式无效')
  return value
}
