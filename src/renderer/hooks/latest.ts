// A date change or a new command invalidates outstanding reads, including failures.
export function latestOnly<T>() {
  let revision = 0
  return {
    cancel() { revision++ },
    async run(read:() => Promise<T>, apply:(data:T) => void, fail:() => void) {
      const ticket = ++revision
      let value:T
      try {
        value = await read()
      } catch {
        if (ticket !== revision) return 'cancelled'
        fail()
        return 'failed'
      }
      if (ticket !== revision) return 'cancelled'
      apply(value)
      return 'applied'
    }
  }
}
