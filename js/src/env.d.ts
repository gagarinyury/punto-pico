// import.meta as the made games use it (Vite's shape in Punto; here the host passes a stand-in, live.ts)
interface ImportMeta {
  readonly hot?: { data: Record<string, unknown>; accept(): void; prune(): void; dispose(undo: () => void): void };
}
