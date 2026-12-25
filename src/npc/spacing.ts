import { MathUtils, type Object3D, Vector3 } from 'three'
import { type Site, meadow, mainHall } from '../world/valley.ts'
import { local, surface, world } from '../world/courtyard.ts'
import { deckHeightAt, deckPosition, hallPier, valleyPier } from '../ferry/ferry.ts'

// Pick a side on approach and keep it while the player crosses the actor's
// route. Recomputing a radial push on every frame flips it at zero distance.
export function makeSidestep() {
  const side = new Vector3(), candidate = new Vector3()
  function fit(site: Site | Object3D, origin: Vector3, distance: number) {
    candidate.copy(origin).addScaledVector(side, distance)
    if ('isObject3D' in site) {
      deckPosition(site, candidate, candidate)
      const height = deckHeightAt(candidate.x, candidate.z)
      if (height != null && Math.abs(height - candidate.y) < .42) {
        candidate.y = height + .04
        origin.copy(candidate).applyQuaternion(site.quaternion).add(site.position)
        return true
      }
      // New arrivals start on the pier and finish on the main square.
      if (origin.distanceToSquared(valleyPier) < 22 ** 2) site = meadow
      else if (origin.distanceToSquared(hallPier) < 28 ** 2) site = mainHall
      else return false
      candidate.copy(origin).addScaledVector(side, distance)
    }
    local(site, candidate, candidate)
    const floor = surface(site, candidate.x, candidate.z)
    if (floor == null || Math.abs(floor - candidate.y) > .26) return false
    candidate.y = floor
    world(site, candidate, origin)
    return true
  }
  return (site: Site | Object3D, origin: Vector3, player: Vector3) => {
    const dx = origin.x - player.x, dz = origin.z - player.z
    const d2 = dx * dx + dz * dz
    if (Math.abs(origin.y - player.y) > .65 || d2 >= 1.8 ** 2) {
      side.setScalar(0)
      return
    }
    const d = Math.sqrt(d2)
    if (!side.lengthSq()) {
      if (d > .01) side.set(dz / d, 0, -dx / d)
      else {
        const yaw = 'isObject3D' in site ? site.rotation.y : site.angle
        side.set(Math.cos(yaw), 0, -Math.sin(yaw))
      }
    }
    const distance = .93 * (1 - MathUtils.smoothstep(d, .33, 1.8))
    if (fit(site, origin, distance)) return
    if (fit(site, origin, -distance)) side.negate()
    else fit(site, origin, .4 * distance)
  }
}
