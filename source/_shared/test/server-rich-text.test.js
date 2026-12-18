import test from 'node:test'
import assert from 'node:assert/strict'
import {
  richTextValue,
  imageIds,
  richTextSummary,
  sanitizeRichText,
} from '../server/shared/base/content.js'

test('rich text keeps table spans and widths while removing executable content', () => {
  const id = '00000000-0000-0000-0000-000000000001'
  const result = sanitizeRichText(
    `<script>alert(1)</script><h2 style="text-align:center" onclick="bad()">标题</h2><table><colgroup><col style="width:180px"></colgroup><tbody><tr><td colspan="2" rowspan="2" colwidth="180,180">内容</td></tr></tbody></table><img src="/api/editor-images/${id}" onerror="bad()"><a href="javascript:bad()">链接</a>`,
  )
  assert.doesNotMatch(result, /script|onclick|onerror|javascript:/i)
  assert.match(result, /colspan="2"/)
  assert.match(result, /rowspan="2"/)
  assert.match(result, /colwidth="180,180"/)
  assert.match(result, /width:180px/)
  assert.deepEqual([...imageIds(result)], [id])
  assert.equal(richTextSummary(result), '标题内容链接')
})

test('中文正文和图片尺寸可回读，超出范围的样式会丢弃', () => {
  const result = sanitizeRichText(
    '<p style="line-height:1.75;text-indent:2em"><span style="font-family:宋体;font-size:18px">课程</span></p>',
  )
  for (const value of ['line-height:1.75', 'text-indent:2em', 'font-family:宋体', 'font-size:18px'])
    assert.ok(result.includes(value))
  const img = richTextValue(
    '<img src="/api/editor-images/00000000-0000-0000-0000-000000000001" width="50%" align="right">',
    '正文',
  )
  assert.match(img, /width="50%"/)
  assert.match(img, /align="right"/)
  assert.doesNotMatch(
    sanitizeRichText(
      '<img width="500%" align="other" src="https://example.org/a"><p style="font-size:290px;line-height:9">abc</p>',
    ),
    /500%|other|290px|line-height/,
  )
  assert.throws(() => richTextValue('<p><br></p>', '正文'), /不能为空/)
})
