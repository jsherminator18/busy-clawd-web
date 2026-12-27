// The one type of the desktop client that the reused code needs. The client itself isn't part of this project.
declare module 'claude-code' {
  export type ClientPointerEvent = {
    type: 'down' | 'up' | 'move'
    button?: 'left' | 'right' | 'middle'
    x: number
    y: number
    fine?: { x: number; y: number }
  }
}
