import type { WatchSource } from 'vue'

/** Runs the top progress bar while `source` is true. */
export function useProgressWhile(source: WatchSource<boolean>) {
  const { start, finish } = useLoadingIndicator()
  watch(source, (busy) => (busy ? start() : finish()))
}
