// 固定的虛構資料，測試不讀取使用者的資料表。
export function rows(count) {
  return Array.from({ length: count }, (_, i) => ({
    secret: (i + 10).toString(16).padStart(40, '0'), name: '示範', alias:'測試' + (i + 1)
  }))
}

export function table(authenticators = [], offset_ms = 0) {
  return JSON.stringify({ service_time_sync: { battlenet: { offset_ms } }, authenticators })
}
