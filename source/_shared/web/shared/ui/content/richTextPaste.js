import DOMPurify from 'dompurify'
import { editorImagePattern } from './richText.js'
import { clientPolicy } from '../../base/api/apiRequest.js'

export const fonts = ['微软雅黑', '宋体', '黑体', '楷体', '仿宋']
export const sizes = [12, 14, 16, 18, 20, 24, 28, 32]
export const heights = [1, 1.5, 1.75, 2]
const nearest = (values, target) =>
  values.reduce((a, b) => (Math.abs(target - b) < Math.abs(target - a) ? b : a))

export function transferImages(transfer) {
  const files = [...(transfer?.files || [])]
  if (!files.length)
    for (const item of transfer?.items || [])
      if (item.kind === 'file') files.push(item.getAsFile?.())
  return files.filter((file) => file?.type?.startsWith('image/'))
}

// Windows Word often supplies file:/// references in HTML and PNG/JPEG bytes in RTF.
function rtfImages(rtf) {
  const files = []
  for (const part of rtf.split(/\{\\pict\b/i).slice(1)) {
    const type = part.match(/\\(png|jpeg)blip/i)?.[1]?.toLowerCase()
    // Read only the trailing hex payload, never control-word values or the blip UID.
    const hex = part
      .split('}')
      .map((line) => line.trim().split(/\s+/))
      .map((tokens) => {
        let start = tokens.length
        while (start > 0 && /^[\da-f]+$/i.test(tokens[start - 1])) start--
        return tokens.slice(start).join('')
      })
      .find((raw) => raw.length >= 64 && raw.length % 2 === 0 && /^(89504e47|ffd8ff)/i.test(raw))
    if (!type || !hex || hex.length > clientPolicy.editorImageMaxBytes * 2) {
      files.push(null)
      continue
    }
    const bytes = new Uint8Array(hex.length / 2)
    for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
    files.push(new File([bytes], 'Word插图.' + type, { type: 'image/' + type }))
  }
  return files
}
export function pasteDocument(transfer, queue) {
  const files = transferImages(transfer)
  let html = transfer.getData('text/html')
  if (html && !/<img\b/i.test(html)) {
    html = html
      .replace(/<v:imagedata\b[^>]*>/gi, '<img alt="Word 插图">')
      .replace(/<!--\[if [^\]]*\]>([\s\S]*?)<!\[endif\]-->/gi, (_, part) =>
        part.includes('alt="Word 插图"') ? part : '',
      )
  }
  if (!html && !files.length) return null
  const root = document.createElement('template')
  // Keep the fallback image in Office conditional comments. Never read a local file path.
  root.innerHTML = DOMPurify.sanitize(
    (html || '')
      .replace(/<!--\[if !support(?:Lists|Vml)\]-->/gi, '')
      .replace(/<!--\[if [^\]]*\]>[\s\S]*?<!\[endif\]-->/gi, ''),
    {
      FORBID_TAGS: ['style', 'script', 'iframe', 'object', 'svg', 'math', 'form', 'video', 'audio'],
      FORBID_ATTR: ['srcset'],
      ALLOW_DATA_ATTR: false,
    },
  )
  const doc = root.content
  for (const el of doc.querySelectorAll('p.MsoHeading1,p.MsoHeading2,p.MsoHeading3,p.MsoTitle')) {
    const heading = document.createElement(
      'h' + (el.className.match(/MsoHeading([123])/)?.[1] || 1),
    )
    heading.style.cssText = el.style.cssText
    heading.append(...el.childNodes)
    el.replaceWith(heading)
  }
  if (!html && transfer.getData('text/plain')) {
    const p = document.createElement('p')
    p.textContent = transfer.getData('text/plain')
    doc.append(p)
  }
  doc.querySelectorAll('.MsoHeader,.MsoFooter,meta,link,title').forEach((n) => n.remove())
  const images = [...doc.querySelectorAll('img')]
  const embedded = images.length > files.length ? rtfImages(transfer.getData('text/rtf') || '') : []
  let fileIndex = 0
  for (const [i, img] of images.entries()) {
    const src = img.getAttribute('src') || ''
    const data = src.match(/^data:image\/(jpeg|png|webp);base64,(.+)$/i)
    // Word may expose the same image in both RTF and the clipboard file list.
    const clipboardFile = data ? null : files[fileIndex++]
    let file = embedded[i] || clipboardFile
    if (data && data[2].length <= clientPolicy.editorImageMaxBytes * 1.4) {
      try {
        file = new File(
          [Uint8Array.from(atob(data[2]), (c) => c.charCodeAt(0))],
          '插图.' + data[1],
          { type: 'image/' + data[1] },
        )
      } catch {
        /* leave a repairable placeholder */
      }
    }
    if (file && !img.hasAttribute('alt')) img.alt = file.name
    if (file || (!editorImagePattern.test(src) && !/^https:\/\//i.test(src)))
      img.setAttribute('src', queue(file))
    const width = img.getAttribute('width')
    if (!/^([1-9]\d?|100)%$/.test(width)) img.removeAttribute('width')
    img.removeAttribute('height')
    const parent = img.parentElement
    if (
      parent?.matches('p') &&
      !parent.textContent.trim() &&
      parent.querySelectorAll('img').length === 1 &&
      !parent.querySelector('br')
    )
      parent.replaceWith(img)
  }
  if (!images.length)
    for (const file of files) {
      const img = document.createElement('img')
      img.setAttribute('src', queue(file))
      doc.append(img)
    }
  for (const el of doc.querySelectorAll('[style],font,p,h1,h2,h3,h4')) {
    const {
      fontSize,
      fontFamily,
      color,
      backgroundColor,
      fontWeight,
      fontStyle,
      textAlign,
      textIndent,
      lineHeight,
      textDecorationLine,
    } = el.style
    const family = (fontFamily || el.getAttribute('face') || '')
      .split(',')[0]
      .replace(/["']/g, '')
      .trim()
    const font =
      fonts.find((f) => family === f) ||
      fonts[
        ['microsoft yahei', 'simsun', 'simhei', 'kaiti', 'fangsong'].indexOf(family.toLowerCase())
      ]
    const px = parseFloat(fontSize) * (fontSize.endsWith('pt') ? 4 / 3 : 1)
    const list =
      /mso-list:\s*l\d/i.test(el.getAttribute('style') || '') ||
      el.className?.startsWith?.('MsoList')
    el.removeAttribute('style')
    if (/^(P|H[1-4])$/.test(el.tagName)) {
      el.style.textAlign = textAlign || el.getAttribute('align') || ''
      if (parseFloat(textIndent) > 0) el.style.textIndent = '2em'
      if (parseFloat(lineHeight))
        el.style.lineHeight = nearest(
          heights,
          parseFloat(lineHeight) /
            (lineHeight.endsWith('%')
              ? 100
              : lineHeight.endsWith('pt')
                ? (px || 16) * 0.75
                : lineHeight.endsWith('px')
                  ? px || 16
                  : 1),
        )
    }
    if (font || px || color || backgroundColor || fontWeight || fontStyle || textDecorationLine) {
      let span = el
      if (el.matches('p,h1,h2,h3,h4,td,th') && !el.querySelector('p,table')) {
        span = document.createElement('span')
        span.append(...el.childNodes)
        el.append(span)
      }
      Object.assign(span.style, {
        fontFamily: font || '',
        fontSize: px ? nearest(sizes, px) + 'px' : '',
        color,
        backgroundColor,
        fontWeight,
        fontStyle,
        textDecorationLine,
      })
    }
    if (backgroundColor && el.matches('span') && !el.closest('mark')) {
      const mark = document.createElement('mark')
      mark.style.backgroundColor = backgroundColor
      el.replaceWith(mark)
      mark.append(el)
    }
    if (list) {
      const marker = el.textContent.match(/^\s*(\d+[.、)]|[•·●▪○-])\s*/)
      if (marker) {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
        let left = marker[0].length
        while (left && walker.nextNode()) {
          const n = walker.currentNode,
            len = n.length
          n.deleteData(0, left)
          left = Math.max(0, left - len)
        }
        const tag = /^\d/.test(marker[1]) ? 'ol' : 'ul'
        let container = el.previousElementSibling
        if (container?.localName !== tag) {
          container = document.createElement(tag)
          el.before(container)
        }
        const li = document.createElement('li')
        container.append(li)
        li.append(el)
      }
    }
  }
  if (!doc.textContent.trim() && !doc.querySelector('img,table')) return null
  return root.innerHTML
}
