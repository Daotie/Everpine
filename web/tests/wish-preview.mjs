import assert from 'node:assert/strict'
import { letterLength, previewFields, visibleLength } from '../src/wishPreview.ts'
assert.equal(letterLength('你a🎄\r\n B'), 6)
assert.equal(letterLength('::style align=center\n# <b>你</b>**a**🎄\r\n>  B', 'rich'), 6)
assert.equal(letterLength('🎄'.repeat(300000)), 300000)
assert.deepEqual(previewFields('你好', 'plain', 'hidden', true), {countMode:'hidden'})
assert.deepEqual(previewFields('你好', 'plain', 'exact', true), {countMode:'exact', visibleChars:2})
assert.deepEqual(previewFields('你好', 'plain', 'exact', false), {countMode:'exact'})
assert.deepEqual(previewFields('雪'.repeat(55), 'plain', 'range', true), {countMode:'range',charBand:100})
assert.equal(visibleLength({charBand:100}), '51–100 字')
assert.equal(visibleLength({}), '未显示字数')
console.log('9 preview checks passed')
