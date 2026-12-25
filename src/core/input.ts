import { Cruise } from '../flight/cruise.ts'

const axis = (value: number) => Math.abs(value) > 0.13 ? value : 0
const clamp = (value: number) => Math.max(-1, Math.min(1, value))

// When the browser stays in portrait, mobile.css rotates the game clockwise.
// Pointer coordinates and drag deltas need the inverse transform.
export function gameViewport(width: number, height: number, rotated: boolean) {
  return {
    width: rotated ? height : width,
    height: rotated ? width : height,
    rotated,
    point(x: number, y: number) {
      return rotated ? { x: y, y: width - x } : { x, y }
    },
    delta(x: number, y: number) {
      return rotated ? { x: y, y: -x } : { x, y }
    },
  }
}

// Events update device state. Only the simulation step consumes a movement intent.
export class MovementInput {
  readonly keys = new Set<string>()
  readonly cruise = new Cruise()
  readonly touch = {
    id: null as number | null, ox: 0, oy: 0, radius: 1,
    x: 0, y: 0, boost: false, up: false, down: false,
  }

  startStick(id: number, ox: number, oy: number, radius: number) {
    Object.assign(this.touch, { id, ox, oy, radius, x: 0, y: 0 })
  }

  moveStick(x: number, y: number) {
    const { ox, oy, radius } = this.touch
    const dx = x - ox, dy = oy - y
    const scale = Math.max(radius, Math.hypot(dx, dy))
    this.touch.x = dx / scale
    this.touch.y = dy / scale
  }

  endStick() {
    this.touch.id = null
    this.touch.x = this.touch.y = 0
  }

  clear() {
    this.keys.clear()
    this.cruise.stop()
    this.endStick()
    this.touch.boost = this.touch.up = this.touch.down = false
  }

  read(canStrafe: boolean, dashing: boolean) {
    const { keys, touch, cruise } = this
    const side = Number(keys.has('KeyD')) - Number(keys.has('KeyA'))
    const forward = clamp(
      Number(cruise.active || keys.has('KeyW') || keys.has('ArrowUp')) -
      Number(keys.has('KeyS') || keys.has('ArrowDown')) + axis(touch.y)
    )
    const strafe = clamp((canStrafe ? side : 0) + axis(touch.x))
    const trim = !forward && !strafe && !dashing
    return {
      forward,
      turn: clamp(
        Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft')) +
        (canStrafe ? 0 : side)
      ),
      strafe,
      up: Number((trim && keys.has('KeyE')) || touch.up) - Number((trim && keys.has('KeyQ')) || touch.down),
      boost: keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.boost,
    }
  }
}

export type FlightInput = ReturnType<MovementInput['read']>
