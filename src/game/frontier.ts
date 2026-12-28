// Fixed-capacity indexed min-heap for the synchronous grid search. One slot
// per cell, including when a cheaper route to an open cell is found. No list
// of stale duplicates to allocate and collect during a chase.
export class Frontier {
  private heap: Uint16Array
  private rank: Float64Array
  private slot: Int32Array
  private end = 0
  constructor(cells: number) {
    this.heap = new Uint16Array(cells + 1)
    this.slot = new Int32Array(cells)
    this.rank = new Float64Array(cells)
  }
  reset() {
    this.slot.fill(0)
    this.end = 0
  }
  closed(i: number) {
    return this.slot[i] < 0
  }
  private move(slot: number, i: number) {
    this.slot[i] = slot
    this.heap[slot] = i
  }
  lower(i: number, priority: number) {
    this.rank[i] = priority
    let at = this.slot[i] || ++this.end
    while (at > 1) {
      const parent = at >> 1
      if (this.rank[this.heap[parent]] <= priority) break
      this.move(at, this.heap[parent])
      at = parent
    }
    this.move(at, i)
  }
  next() {
    if (!this.end) return -1
    const first = this.heap[1],
      last = this.heap[this.end--]
    this.slot[first] = -1
    if (this.end) {
      let at = 1
      while (at * 2 <= this.end) {
        let child = at * 2
        if (child < this.end && this.rank[this.heap[child + 1]] < this.rank[this.heap[child]]) child++
        if (this.rank[last] <= this.rank[this.heap[child]]) break
        this.move(at, this.heap[child])
        at = child
      }
      this.move(at, last)
    }
    return first
  }
}
