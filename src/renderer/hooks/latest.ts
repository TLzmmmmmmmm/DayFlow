// A date change or a new command invalidates all outstanding reads, including failures.
export function latestOnly<T>() {
  let revision = 0
  return {
    cancel() { revision++ },
    async run(read:() => Promise<T>, apply:(data:T) => void, fail:() => void) {
      const ticket = ++revision
      try {
        const value = await read()
        if (ticket === revision) apply(value)
      } catch {
        if (ticket === revision) fail()
      }
    }
  }
}
