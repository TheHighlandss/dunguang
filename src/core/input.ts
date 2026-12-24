import { Cruise } from '../flight/cruise.ts'

const axis = (value: number) => Math.abs(value) > 0.13 ? value : 0
const clamp = (value: number) => Math.max(-1, Math.min(1, value))

// Events update device state. Only the simulation step consumes a movement intent.
export class MovementInput {
  readonly keys = new Set<string>()
  readonly cruise = new Cruise()
  readonly touch = {
    id: null as number | null, ox: 0, oy: 0,
    x: 0, y: 0, boost: false, up: false, down: false,
  }

  clear() {
    this.keys.clear()
    this.cruise.stop()
    Object.assign(this.touch, { id: null, x: 0, y: 0, boost: false, up: false, down: false })
  }

  read(canStrafe: boolean, dashing: boolean) {
    const { keys, touch, cruise } = this
    const side = Number(keys.has('KeyD')) - Number(keys.has('KeyA'))
    const forward = clamp(
      Number(cruise.active || keys.has('KeyW') || keys.has('ArrowUp')) -
      Number(keys.has('KeyS') || keys.has('ArrowDown')) + axis(touch.y)
    )
    const strafe = canStrafe ? side : 0
    const trim = !forward && !strafe && !dashing
    return {
      forward,
      turn: clamp(
        Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft')) +
        (canStrafe ? 0 : side) + axis(touch.x)
      ),
      strafe,
      up: Number((trim && keys.has('KeyE')) || touch.up) - Number((trim && keys.has('KeyQ')) || touch.down),
      boost: keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.boost,
    }
  }
}

export type FlightInput = ReturnType<MovementInput['read']>
