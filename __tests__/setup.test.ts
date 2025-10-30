/**
 * Smoke test to verify Jest and React Testing Library setup
 */

describe('Jest Setup', () => {
  it('should run a basic test', () => {
    expect(true).toBe(true)
  })

  it('should have access to jest-dom matchers', () => {
    const element = document.createElement('div')
    element.textContent = 'Hello World'
    document.body.appendChild(element)

    expect(element).toBeInTheDocument()
    expect(element).toHaveTextContent('Hello World')
  })

  it('should support TypeScript', () => {
    const add = (a: number, b: number): number => a + b
    expect(add(2, 3)).toBe(5)
  })

  it('should have Web Audio API mocked', () => {
    expect(global.AudioContext).toBeDefined()
    const ctx = new AudioContext()
    expect(ctx.state).toBe('running')
    expect(ctx.sampleRate).toBe(44100)
  })

  it('should have IndexedDB mocked', () => {
    expect(global.indexedDB).toBeDefined()
    expect(typeof global.indexedDB.open).toBe('function')
  })

  it('should have matchMedia mocked', () => {
    const mediaQuery = window.matchMedia('(min-width: 768px)')
    expect(mediaQuery).toBeDefined()
    expect(typeof mediaQuery.matches).toBe('boolean')
  })
})
