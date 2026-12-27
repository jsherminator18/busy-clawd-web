// Only the erased pointer type is needed by the shared click helpers.
declare module 'claude-code' {
  export interface ClientPointerEvent {
    type: string
    button: string
    x: number
    y: number
    fine?: { x: number; y: number }
  }
}
