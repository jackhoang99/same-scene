import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clock, isAhead, nowAt } from '../shared/time.ts'
import { videoFromUrl } from '../shared/video.ts'

test('clock', () => {
  assert.equal(clock(5), '0:05')
  assert.equal(clock(75.9), '1:15')
  assert.equal(clock(3675), '1:01:15')
})

test('nowAt moves only while playing', () => {
  assert.equal(nowAt({ time: 10, playing: true }, 1000, 3000), 12)
  assert.equal(nowAt({ time: 10, playing: false }, 1000, 3000), 10)
})

test('isAhead hides only what is still to come', () => {
  assert.equal(isAhead(60, 10), true)
  assert.equal(isAhead(12, 10), false)
  assert.equal(isAhead(null, 10), false)
})

test('videoFromUrl', () => {
  const yt = (videoId: string) => ({ platform: 'youtube', videoId })
  assert.deepEqual(videoFromUrl('https://www.youtube.com/watch?v=aqz-KE-bpKQ&t=3s'), yt('aqz-KE-bpKQ'))
  assert.deepEqual(videoFromUrl('https://www.youtube.com/shorts/abc_123'), yt('abc_123'))
  assert.deepEqual(videoFromUrl('https://www.netflix.com/watch/80100172?trackId=1'), { platform: 'netflix', videoId: '80100172' })
  assert.equal(videoFromUrl('https://www.youtube.com/'), null)
  assert.equal(videoFromUrl('https://notyoutube.com/watch?v=x'), null)
})
