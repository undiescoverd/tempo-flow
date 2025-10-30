/**
 * LRU (Least Recently Used) Cache Implementation
 *
 * This cache automatically evicts the least recently used items when the maximum
 * size is reached. Useful for caching expensive computations like arrayBuffer conversions.
 */

interface CacheNode<K, V> {
  key: K
  value: V
  prev: CacheNode<K, V> | null
  next: CacheNode<K, V> | null
}

export class LRUCache<K, V> {
  private maxSize: number
  private cache: Map<K, CacheNode<K, V>>
  private head: CacheNode<K, V> | null
  private tail: CacheNode<K, V> | null

  constructor(maxSize: number) {
    if (maxSize <= 0) {
      throw new Error('LRU cache maxSize must be greater than 0')
    }
    this.maxSize = maxSize
    this.cache = new Map()
    this.head = null
    this.tail = null
  }

  /**
   * Get a value from the cache. Updates access time.
   */
  get(key: K): V | undefined {
    const node = this.cache.get(key)
    if (!node) {
      return undefined
    }

    // Move accessed node to head (most recently used)
    this.moveToHead(node)
    return node.value
  }

  /**
   * Set a value in the cache. Evicts LRU item if at capacity.
   */
  set(key: K, value: V): void {
    const existingNode = this.cache.get(key)

    if (existingNode) {
      // Update existing node
      existingNode.value = value
      this.moveToHead(existingNode)
      return
    }

    // Create new node
    const newNode: CacheNode<K, V> = {
      key,
      value,
      prev: null,
      next: null,
    }

    this.cache.set(key, newNode)
    this.addToHead(newNode)

    // Evict LRU item if over capacity
    if (this.cache.size > this.maxSize) {
      this.evictLRU()
    }
  }

  /**
   * Check if a key exists in the cache
   */
  has(key: K): boolean {
    return this.cache.has(key)
  }

  /**
   * Remove a specific key from the cache
   */
  delete(key: K): boolean {
    const node = this.cache.get(key)
    if (!node) {
      return false
    }

    this.removeNode(node)
    this.cache.delete(key)
    return true
  }

  /**
   * Clear all items from the cache
   */
  clear(): void {
    this.cache.clear()
    this.head = null
    this.tail = null
  }

  /**
   * Get current cache size
   */
  get size(): number {
    return this.cache.size
  }

  /**
   * Get maximum cache size
   */
  get capacity(): number {
    return this.maxSize
  }

  /**
   * Move node to head of list (most recently used)
   */
  private moveToHead(node: CacheNode<K, V>): void {
    if (node === this.head) {
      return
    }

    this.removeNode(node)
    this.addToHead(node)
  }

  /**
   * Add node to head of list
   */
  private addToHead(node: CacheNode<K, V>): void {
    node.next = this.head
    node.prev = null

    if (this.head) {
      this.head.prev = node
    }

    this.head = node

    if (!this.tail) {
      this.tail = node
    }
  }

  /**
   * Remove node from list
   */
  private removeNode(node: CacheNode<K, V>): void {
    if (node.prev) {
      node.prev.next = node.next
    } else {
      this.head = node.next
    }

    if (node.next) {
      node.next.prev = node.prev
    } else {
      this.tail = node.prev
    }
  }

  /**
   * Evict least recently used item (tail)
   */
  private evictLRU(): void {
    if (!this.tail) {
      return
    }

    const lruNode = this.tail
    this.removeNode(lruNode)
    this.cache.delete(lruNode.key)
  }

  /**
   * Get all keys in order from most to least recently used
   */
  keys(): K[] {
    const keys: K[] = []
    let current = this.head

    while (current) {
      keys.push(current.key)
      current = current.next
    }

    return keys
  }
}
