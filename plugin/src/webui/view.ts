import type { Group } from '../contracts.js'

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') {
  const node = document.createElement(tag)
  node.textContent = text
  if (className) node.className = className
  return node
}

export function icon(name: string, className = '') {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('class', ('i ' + className).trim())
  svg.setAttribute('aria-hidden', 'true')
  const use = document.createElementNS(ns, 'use')
  use.setAttribute('href', '#' + name)
  svg.append(use)
  return svg
}

export function portrait(group: Group) {
  const blank = el('span', '', 'portrait placeholder')
  blank.setAttribute('aria-hidden', 'true')
  if (!group.avatar || !/^https?:\/\//i.test(group.avatar)) return blank
  const img = el('img', '', 'portrait')
  img.alt = ''
  img.loading = 'lazy'
  img.referrerPolicy = 'no-referrer'
  img.onerror = () => img.replaceWith(blank)
  img.src = group.avatar
  return img
}

function pad(n: number) { return String(n).padStart(2, '0') }

export function clock(at: number, full = false) {
  const d = new Date(at)
  const date = full ? [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-') + ' ' : ''
  return date + [d.getHours(), d.getMinutes(), d.getSeconds()].map(pad).join(':')
}

const collator = new Intl.Collator('en', { numeric: true })
export const byNumber = collator.compare

/** 避免同名群組在選單中無法分辨。 */
export function options(menu: HTMLSelectElement, ids: string[], names: Map<string, string>, all = false) {
  const seen = new Set<string>()
  const repeated = new Set<string>()
  for (const id of ids) {
    const text = names.get(id) || id
    if (seen.has(text)) repeated.add(text)
    seen.add(text)
  }
  const old = menu.value
  const items = ids.map(id => {
    const text = names.get(id) || id
    return new Option(repeated.has(text) ? text + ' · ' + id : text, id)
  })
  if (all) items.unshift(new Option('全部群組', ''))
  menu.replaceChildren(...items)
  if (ids.includes(old)) menu.value = old
}

export type Find = <T extends HTMLElement = HTMLElement>(selector: string) => T
