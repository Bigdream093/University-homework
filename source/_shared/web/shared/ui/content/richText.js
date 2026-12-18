import { clientPolicy } from '../../base/api/apiRequest.js'
import DOMPurify from 'dompurify'
import linkify from './linkify.js'

export const editorImagePattern = {
  test: (value) =>
    Boolean(clientPolicy.editorImagePattern) &&
    new RegExp(clientPolicy.editorImagePattern).test(value),
}

// 非 html（plain 及遗留 markdown）按纯文本显示：转义 + 自动识别网址。
export function renderContent(content, format) {
  return format === 'html' ? renderRichText(content) : linkify(content)
}

// 旧纯文本进入富文本编辑器前，转义并按换行拆成段落。
function plainTextToHtml(text) {
  return String(text ?? '')
    .split(/\r?\n/)
    .map(
      (line) =>
        `<p>${line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') || '<br>'}</p>`,
    )
    .join('')
}

export function editableRichText(content, format) {
  return format === 'html' ? content || '' : plainTextToHtml(content)
}

function renderRichText(content) {
  const html = DOMPurify.sanitize(String(content || ''), {
    ADD_ATTR: ['colwidth', 'target', 'align', 'width'],
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
  })
  const root = document.createElement('div')
  root.innerHTML = html
  for (const link of root.querySelectorAll('a')) {
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
  }
  for (const image of root.querySelectorAll('img')) {
    const src = image.getAttribute('src') || ''
    if (editorImagePattern.test(src)) {
      image.removeAttribute('src')
      image.dataset.editorSrc = src
    } else if (/^https:\/\//i.test(src)) {
      image.referrerPolicy = 'no-referrer'
      image.loading = 'lazy'
    } else image.replaceWith(document.createTextNode('[图片不可用]'))
  }
  return root.innerHTML
}

export async function confirmDiscard(form, initial, busy, ask) {
  if (!busy && JSON.stringify(form) === initial) return true
  try {
    await ask(
      busy ? '关闭后将放弃修改并停止未完成的图片上传。' : '关闭后将丢失未保存的修改。',
      '放弃本次编辑？',
      { confirmButtonText: '放弃修改', cancelButtonText: '继续编辑', type: 'warning' },
    )
    return true
  } catch {
    return false
  }
}
