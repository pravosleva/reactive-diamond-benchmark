declare module 'svelte/internal/client' {
  export interface SvelteSource<T> {
    v: T
  }
  export const state: <T>(initial: T) => SvelteSource<T>
  export const source: <T>(initial: T) => SvelteSource<T>
  export const derived: <T>(fn: () => T) => SvelteSource<T>
  export const effect: (fn: () => void) => void
  export const effect_root: (fn: () => void) => () => void
  export const get: <T>(signal: SvelteSource<T>) => T
  export const set: <T>(signal: SvelteSource<T>, value: T) => void
  export const flush: () => void
}
