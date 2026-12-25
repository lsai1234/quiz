import { readFileSync } from 'node:fs'

/**
 * The member hub's own look (`app/hub.css`): the shop's, on the hub's pages
 * only. The primitives are shared with the Founders and Partners hubs, so the
 * one thing this file must never do is reach them.
 */
const CSS = readFileSync('src/app/hub.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const TOKENS = readFileSync('src/app/tokens.css', 'utf8')

const value = (name: string) => CSS.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1].trim()
const lum = (hex: string) => {
  const n = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * n[0] + 0.7152 * n[1] + 0.0722 * n[2]
}
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

describe('the member hub’s look', () => {
  it('stays on the hub: every rule is inside it', () => {
    expect(CSS).not.toMatch(/:root/)
    const rules = CSS.replace(/@font-face\s*\{[^}]*\}/g, '').replace(/@media[^{]*\{/g, '')
    const selectors = [...rules.matchAll(/([^{}]+)\{/g)].flatMap((m) => m[1].split(/,(?![^(]*\))/)).map((x) => x.trim())
    expect(selectors.length).toBeGreaterThan(10)
    for (const sel of selectors) expect(sel).toMatch(/^body.*\.hub-app/)
    // Never on every page.
    expect(readFileSync('src/app/myhub/layout.tsx', 'utf8')).toContain("import '../hub.css'")
    expect(readFileSync('src/app/layout.tsx', 'utf8')).not.toContain('hub.css')
  })

  it('has no light on anything: no bloom, grain, glow or gradient fills', () => {
    for (const t of ['--bloom-1-alpha', '--bloom-2-alpha', '--bloom-3-alpha', '--grain-opacity', '--specular-strength']) expect(value(t)).toBe('0')
    for (const t of ['--glow-accent', '--glow-accent-strong', '--shadow-card', '--inset-highlight']) expect(value(t)).toBe('0 0 transparent')
    expect(value('--fill-accent')).toBe('var(--accent)')
    expect(CSS).not.toMatch(/backdrop-filter:\s*blur/)
  })

  it('never sets type under 13px, or labels in capitals', () => {
    for (const m of CSS.matchAll(/--text-[a-z-]+:\s*(\d+)px/g)) expect(Number(m[1])).toBeGreaterThanOrEqual(13)
    expect(value('--case-label')).toBe('none')
  })

  it('keeps every ink readable on every surface', () => {
    const surfaces = ['--ground-base', '--surface-1', '--surface-2', '--surface-3', '--surface-solid'].map((t) => value(t)!)
    for (const s of surfaces) expect(s).toMatch(/^#[0-9a-f]{6}$/)
    for (const ink of ['--ink-1', '--ink-2', '--ink-3']) {
      const hex = TOKENS.match(new RegExp(`${ink}:\\s*(#[0-9a-fA-F]{6})`))![1]
      for (const s of surfaces) expect(contrast(hex, s)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('is worn by the pages around the hub too', () => {
    const plain = readFileSync('src/components/hub/PlainPage.tsx', 'utf8')
    expect(plain).toContain("import '@/app/hub.css'")
    expect(plain).toContain('my-hub hub-app')
    for (const page of [
      'src/app/stack-guide/[token]/page.tsx',
      'src/app/checkin/[token]/page.tsx',
      'src/app/reorder/[token]/page.tsx',
      'src/components/order/OrderConfirmation.tsx',
      'src/components/hub/join/JoinPage.tsx',
    ]) {
      const src = readFileSync(page, 'utf8')
      expect(src).toContain('<PlainPage')
      // The old look's colours and capitals.
      expect(src).not.toMatch(/--color-|'uppercase'|tracking-\[/)
    }
    // An ad's page and the Quick quiz share the quiz's frame.
    expect(readFileSync('src/components/entry/GoalLanding.tsx', 'utf8')).toContain('<Frame')
    expect(readFileSync('src/components/quiz/quick/Frame.tsx', 'utf8')).toContain('my-hub hub-app')
    // The results page keeps its own.
    expect(readFileSync('src/components/stack-review/StackReviewPage.tsx', 'utf8')).not.toContain('hub.css')
  })
})
