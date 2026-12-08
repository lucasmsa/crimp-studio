/** Binary min heap; insertion sequence breaks equal priorities without locale dependence. */
export class MinHeap<T extends { priority: number; sequence: number }> {
  private items: T[] = []
  get size() { return this.items.length }
  private before(a: T, b: T) { return a.priority < b.priority || (a.priority === b.priority && a.sequence < b.sequence) }
  push(item: T) {
    let i = this.items.length
    this.items.push(item)
    while (i > 0) {
      const parent = Math.floor((i - 1) / 2)
      if (!this.before(item, this.items[parent])) break
      this.items[i] = this.items[parent]
      i = parent
    }
    this.items[i] = item
  }
  pop(): T {
    const first = this.items[0], last = this.items.pop()!
    if (this.items.length) {
      let i = 0
      while (2 * i + 1 < this.items.length) {
        let child = 2 * i + 1
        if (child + 1 < this.items.length && this.before(this.items[child + 1], this.items[child])) child++
        if (!this.before(this.items[child], last)) break
        this.items[i] = this.items[child]
        i = child
      }
      this.items[i] = last
    }
    return first
  }
}
