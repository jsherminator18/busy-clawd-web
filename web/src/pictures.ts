import type { Everyone, Look } from '../../types'
import { ARRIVE } from '../../hooks/arrivals'
import { IDLE } from '../../hooks/idles'
import { STILL_PAGE } from '../../hooks/nap'
import { miniLegs, ownHat, worn } from '../../hooks/minis'
import { BLUE, body, CLAY, clicked, eyes, GOLD, GREEN, HEIGHT, INK, LEFT, legs, miniEyes, paint, pick, r, RED, stub } from '../../hooks/pixels'
import type { Part } from '../../hooks/pixels'
import type { Kind, Turn } from '../../hooks/repertoire'
import { CHEER, COMPUTER, frame } from '../../hooks/scenes'
import { SPENT } from '../../hooks/spent'
import { SILLY } from '../../hooks/thoughts'
import { dress, sew } from '../../hooks/wardrobe'
import { wintry } from './options'

/** The pictures in his menu, drawn with the same pieces as he is. */
export type Picture = { parts: readonly Part[]; view: readonly [x: number, y: number, w: number, h: number]; scale: number }

/** He is drawn with these as well, and may be in the middle of something, such as smiling at whoever clicked him. */
function aside(draw: () => void): readonly Part[] {
  const [painting, greeting] = [{ ...paint }, { ...clicked }]
  for (const key in clicked) delete clicked[key as keyof typeof clicked]
  Object.assign(paint, {
    parts: [], origin: 0, drop: 0, isBlinking: false, window: undefined, into: 1, lean: 0, shrug: 0, raised: [0, 0], dip: 0,
    turned: 0, lid: undefined, fit: undefined, wider: 0,
  })
  draw()
  const { parts } = paint
  Object.assign(paint, painting)
  Object.assign(clicked, greeting)
  return parts
}

/** Someone just standing there with this on, him or a mini from 1, drawn around the middle of the feet. */
function standing(look: Look, who: number): readonly Part[] {
  const [feet, parts] = who === 0 ? [36, aside(() => {
    paint.origin = LEFT
    dress(look)
    legs(12, 44)
    stub(8, 36)
    stub(35, 36, true)
    body(12, 28)
    eyes(16, 32, 'open', 14)
    sew()
    dress()
  })] as const : [7, aside(() => {
    const has = worn(look)
    miniLegs(0)
    for (const x of [0, 12]) {
      r(x, 41, 2, 2, CLAY)
      has?.arm(x, 41, x > 0)
    }
    r(1, 37, 12, 9, CLAY)
    if (has) has.body(1, 37, 46)
    else ownHat(1, 37, pick([GOLD, GREEN, BLUE, RED, '#ee8fb4'], who - 1))
    has?.face(4, 39)
    for (const x of miniEyes()) r(x, 39, 1, 2, INK)
  })] as const
  return parts.map(([x, y, w, h, color]) => [x - feet, y - HEIGHT, w, h, color])
}

/** What there is to see of someone: all of him, or for his hats only his head, and for the rest what is under it. */
export const views = { all: [-18, -31.5, 36, 31.5], wide: [-22, -31.5, 44, 31.5], head: [-18, -31, 36, 24], rest: [-18, -21, 36, 21] } as const
/** One of them alone. A mini is shown at twice its size to fill the same place, and whoever reaches out of it from further away. */
export function portrait(look: Look, who: number, view: keyof typeof views, size: number): Picture {
  const parts = standing(look, who)
  const [x, top, w, down] = views[view]
  const [scale, more] = who === 0 ? [1, 0] : [2, 2]
  const [y, h] = [top - more, down + more]
  const wide = Math.max(...parts.map(([left, , width]) => Math.max(-left, left + width)))
  const high = Math.max(...parts.map(([, at]) => -at))
  const by = (wide * scale > w / 2 || high * scale > -y ? 4 / 3 : 1) / scale
  return { parts, view: [x * by, y * by, w * by, h * by], scale: size / by }
}

/** All six: him, and his minis in front of him. */
export function photo({ him, minis }: Everyone, size: number): Picture {
  const team = minis.flatMap((look, i) => standing(look, i + 1).map(([x, y, w, h, color]): Part => [x + (i - 2) * 17, y + 16, w, h, color]))
  return { parts: [...standing(him, 0), ...team], view: [-44, -31.5, 88, 47.5], scale: size }
}

type Timed = Turn & { lasts?: number }
/** `least` is how wide there has to be room for each of its pictures. */
type Shelf = { kind: Kind<Timed>; picture: (which: number) => Picture; least?: number }
const middleOf = ({ still, lasts = 0 }: Timed) => still ?? lasts / 2
const alone = [LEFT, 2, 46, 46] as const
/** Seen from the front, with his work beside him left out, a desk takes no more room than he does. */
const fromTheFront = COMPUTER.turns.findIndex(({ id }) => id === 'behind')
const nobody = { helpers: [], room: 0 }
type Frame = Parameters<typeof frame>
/** One moment of a scene, with nobody beside him. */
const moment = (scene: Frame[0], t: number, { computer = 0, shown, idle, between }: { computer?: number; shown?: Frame[3]; idle?: Frame[6]; between?: Frame[8] } = {}) =>
  aside(() => frame(scene, t, computer, shown, nobody, 0, idle, false, between))
const code = { act: 'code', t: 45 } as const
/** What he does that can be ticked here. The desktop plugin has more, for things that the page doesn't tell. */
export const shelves: readonly Shelf[] = [
  {
    kind: { ...ARRIVE, when: 'When you open a session, or reload' },
    picture: which => ({
      parts: moment('idle', 0, { between: { arriving: { which, t: middleOf(ARRIVE.turns[which]) } } }),
      view: alone, scale: 2,
    }),
  },
  {
    kind: COMPUTER,
    least: 116,
    picture: which => ({
      parts: moment('code', code.t, { computer: which, shown: code, between: { isResting: true } }),
      view: [LEFT, 0, 84, 48], scale: 4 / 3,
    }),
  },
  {
    kind: SILLY,
    picture: which => {
      const { isAtDesk } = SILLY.turns[which]
      const t = middleOf(SILLY.turns[which])
      const parts = moment(isAtDesk ? 'think' : 'ponder', t, { computer: fromTheFront, shown: code, between: { silly: { which, t, into: 1 } } })
      return { parts: parts.filter(([x]) => !isAtDesk || x < LEFT + 42), view: alone, scale: 2 }
    },
  },
  {
    kind: CHEER,
    picture: which => ({
      parts: moment('done', middleOf(CHEER.turns[which]), { between: { cheer: which } }),
      view: alone, scale: 2,
    }),
  },
  {
    kind: { ...IDLE, turns: IDLE.turns.map(turn => turn.id === wintry ? { ...turn, name: `${turn.name} (in winter)` } : turn) },
    picture: which => ({
      parts: moment('idle', 0, { idle: { which, t: middleOf(IDLE.turns[which]) } }),
      view: [LEFT + 5, 16, 44, 32], scale: 2,
    }),
  },
  {
    kind: SPENT,
    least: 132,
    picture: which => {
      const { id } = SPENT.turns[which]
      return {
        parts: moment(id === 'slump' ? 'nap' : id === 'bar' ? 'bar' : 'spent', middleOf(SPENT.turns[which]), { computer: 2, shown: { act: 'zeds', t: STILL_PAGE }, between: { cap: 1, cocoa: 1 } }),
        view: [0, 0, 96, 48], scale: 4 / 3,
      }
    },
  },
]

export function paintPicture(canvas: HTMLCanvasElement, { parts, view: [x, y, w, h], scale }: Picture) {
  const by = scale * (canvas.ownerDocument.defaultView?.devicePixelRatio || 1)
  canvas.width = Math.round(w * by)
  canvas.height = Math.round(h * by)
  Object.assign(canvas.style, { width: `${w * scale}px`, height: `${h * scale}px` })
  const context = canvas.getContext('2d')
  if (!context) return
  for (const [left, top, width, height, color] of parts) {
    // Rounding both ends leaves no gaps between pieces that touch.
    const [from, high] = [Math.round((left - x) * by), Math.round((top - y) * by)]
    context.fillStyle = color
    context.fillRect(from, high, Math.round((left + width - x) * by) - from, Math.round((top + height - y) * by) - high)
  }
}
