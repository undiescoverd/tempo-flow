import { LRUCache } from '../lruCache'

describe('LRUCache', () => {
  it('should store and retrieve values', () => {
    const cache = new LRUCache<string, number>(3)
    cache.set('a', 1)
    cache.set('b', 2)
    cache.set('c', 3)

    expect(cache.get('a')).toBe(1)
    expect(cache.get('b')).toBe(2)
    expect(cache.get('c')).toBe(3)
  })

  it('should evict least recently used item when at capacity', () => {
    const cache = new LRUCache<string, number>(3)
    cache.set('a', 1)
    cache.set('b', 2)
    cache.set('c', 3)
    cache.set('d', 4) // Should evict 'a'

    expect(cache.get('a')).toBeUndefined()
    expect(cache.get('b')).toBe(2)
    expect(cache.get('c')).toBe(3)
    expect(cache.get('d')).toBe(4)
  })

  it('should update access time on get', () => {
    const cache = new LRUCache<string, number>(3)
    cache.set('a', 1)
    cache.set('b', 2)
    cache.set('c', 3)

    // Access 'a' to make it most recently used
    cache.get('a')

    // Add new item, should evict 'b' (least recently used)
    cache.set('d', 4)

    expect(cache.get('a')).toBe(1)
    expect(cache.get('b')).toBeUndefined()
    expect(cache.get('c')).toBe(3)
    expect(cache.get('d')).toBe(4)
  })

  it('should update existing values', () => {
    const cache = new LRUCache<string, number>(3)
    cache.set('a', 1)
    cache.set('a', 10) // Update value

    expect(cache.get('a')).toBe(10)
    expect(cache.size).toBe(1)
  })

  it('should delete items', () => {
    const cache = new LRUCache<string, number>(3)
    cache.set('a', 1)
    cache.set('b', 2)

    expect(cache.delete('a')).toBe(true)
    expect(cache.get('a')).toBeUndefined()
    expect(cache.size).toBe(1)
  })

  it('should clear all items', () => {
    const cache = new LRUCache<string, number>(3)
    cache.set('a', 1)
    cache.set('b', 2)
    cache.set('c', 3)

    cache.clear()

    expect(cache.size).toBe(0)
    expect(cache.get('a')).toBeUndefined()
    expect(cache.get('b')).toBeUndefined()
    expect(cache.get('c')).toBeUndefined()
  })

  it('should report correct size and capacity', () => {
    const cache = new LRUCache<string, number>(5)
    expect(cache.size).toBe(0)
    expect(cache.capacity).toBe(5)

    cache.set('a', 1)
    cache.set('b', 2)
    expect(cache.size).toBe(2)
  })

  it('should return keys in order from most to least recently used', () => {
    const cache = new LRUCache<string, number>(3)
    cache.set('a', 1)
    cache.set('b', 2)
    cache.set('c', 3)

    // Access 'a' to make it most recently used
    cache.get('a')

    expect(cache.keys()).toEqual(['a', 'c', 'b'])
  })

  it('should throw error if maxSize is invalid', () => {
    expect(() => new LRUCache<string, number>(0)).toThrow()
    expect(() => new LRUCache<string, number>(-1)).toThrow()
  })

  it('should work with ArrayBuffer values', () => {
    const cache = new LRUCache<string, ArrayBuffer>(2)
    const buffer1 = new ArrayBuffer(8)
    const buffer2 = new ArrayBuffer(16)
    const buffer3 = new ArrayBuffer(24)

    cache.set('audio1', buffer1)
    cache.set('audio2', buffer2)

    expect(cache.get('audio1')).toBe(buffer1)
    expect(cache.get('audio2')).toBe(buffer2)

    // Add third buffer, should evict first
    cache.set('audio3', buffer3)

    expect(cache.get('audio1')).toBeUndefined()
    expect(cache.get('audio2')).toBe(buffer2)
    expect(cache.get('audio3')).toBe(buffer3)
  })
})
