import { mkdtempDisposable } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export async function sandbox(t, base = tmpdir()) {
  const dir = await mkdtempDisposable(join(base, 'qqbot-test-'))
  t.after(() => dir.remove())
  return dir.path
}

// 1 × 1 黑白兩影格，讀圖和 SDK 傳送使用同一份資料。
export const animatedGif = 'R0lGODlhAQABAIAAAAAAAP///yH5BAAUAAAALAAAAAABAAEAAAICRAEAIfkEABQAAAAsAAAAAAEAAQAAAgJMAQA7'
