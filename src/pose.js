import * as T from 'three'

const { sin, cos } = Math
const vec = (...args) => new T.Vector3(...args)

// All targets are in sword space. Convert a change in orientation there into
// the joint's local bind frame, compensating for its animated parent.
export function fitRig(body, person) {
  person.rotation.y = Math.PI
  person.position.set(-0.008, 0.036, -0.04)
  body.add(person)
  body.updateMatrixWorld(true)
  let rig
  person.traverse((node) => {
    if (node.isSkinnedMesh) {
      node.frustumCulled = false
      rig = node.skeleton
    }
  })
  const bones = rig.bones
  const skeleton = new T.Skeleton(bones)
  const joints = {}
  for (const [index, bone] of bones.entries()) {
    const parent = bone.parent.getWorldQuaternion(new T.Quaternion())
    joints[bone.name] = {
      bone,
      index,
      origin: bone.getWorldPosition(vec()),
      parent,
      inv: parent.clone().invert(),
      bind: bone.quaternion.clone(),
      delta: new T.Quaternion(),
    }
  }
  const hips = joints.Hips,
    origin = hips.bone.position.clone()
  const hipScale = 1 / hips.bone.parent.getWorldScale(vec()).y
  const identity = new T.Quaternion(),
    tmp = new T.Quaternion(),
    euler = new T.Euler()
  function rotate(joint, change, parent = identity) {
    joint.delta.copy(change)
    joint.bone.quaternion
      .copy(joint.inv)
      .multiply(tmp.copy(parent).invert())
      .multiply(change)
      .multiply(joint.parent)
      .multiply(joint.bind)
    return joint.delta
  }
  const q = new T.Quaternion()
  const angle = (x, y, z) => q.setFromEuler(euler.set(x, y, z, 'YXZ'))
  const offset = vec(),
    target = vec()
  const limbs = []
  for (const side of [-1, 1]) {
    const name = side < 0 ? 'Left' : 'Right'
    const [arm, elbow, wrist, thigh, knee, foot, toe] = [
      'Arm',
      'ForeArm',
      'Hand',
      'UpLeg',
      'Leg',
      'Foot',
      'ToeBase',
    ].map((key) => joints[name + key])
    const aim = (a, b) => {
      const dir = b.origin.clone().sub(a.origin).normalize()
      return (to, parent, base = identity) =>
        rotate(a, q.setFromUnitVectors(dir, to.normalize()).premultiply(base), parent)
    }
    const shoulder = aim(arm, elbow),
      forearm = aim(elbow, wrist)
    const fingers = vec(side * 0.025, -0.16, -0.064).normalize()
    const upper = aim(thigh, knee),
      lower = aim(knee, foot),
      sole = aim(foot, toe)
    const a = thigh.origin.distanceTo(knee.origin),
      b = knee.origin.distanceTo(foot.origin)
    const ankle = vec(),
      gesture = vec()
    const axis = vec(),
      bend = vec(),
      shin = vec(),
      direction = vec()
    const guard = side > 0
    const restingArm = vec(side * (guard ? 0.063 : 0.049), -0.236, guard ? 0.152 : 0.054)
    const restingElbow = guard ? vec(-0.236, -0.046, 0.085) : vec(-0.033, -0.234, -0.088)
    const restingHand = guard ? vec(-0.172, -0.041, 0.043) : vec(0.014, -0.174, -0.045)
    const rushArm = guard ? vec(0.108, -0.203, 0.105) : vec(-0.105, -0.145, -0.165)
    const rushElbow = guard ? vec(0.09, -0.18, 0.157) : vec(0.054, 0.025, -0.24)
    const rushHand = guard ? vec(0.061, -0.118, 0.132) : vec(0.036, 0.032, -0.17)
    limbs.push((t, wind, bank, chest, hip, lift, brake, dash, launch) => {
      // The outside arm opens for balance. Keep the elbow soft, with one
      // palm leading and the other following the turn.
      const s = side,
        outside = -bank * s
      const stride = launch ? s * sin(launch.stride) : 0
      const walk = launch?.walk ?? 0
      const run = launch?.run ?? 0
      const leap = launch?.leap ?? 0
      const reachBag = guard ? 0 : launch?.reach ?? 0
      const wave = 0.012 * sin(t * 1.64 + s) + 0.006 * cos(2.42 * t + s)
      const glide = T.MathUtils.smoothstep(wind, 0, 0.76)
      const spread = T.MathUtils.smoothstep(wind + 0.09 * brake, 0, guard ? 0.61 : 0.78)
      const reach = 0.181 + 0.032 * outside + 0.034 * brake - 0.041 * wind
      const height = 0.041 * outside + 0.063 * lift + 0.038 * brake + wave - 0.013 * s
      target.set(s * reach, -0.154 + height - 0.031 * wind, 0.037 + s * 0.063 + 0.094 * wind)
      target.lerp(rushArm, dash)
      direction.copy(restingArm).lerp(target, glide)
      direction.x += wave * (1 - glide)
      // Pump the arms opposite the leading knee, then open the sleeves in the air.
      direction.lerp(gesture.set(0.067 * s, -0.255, 0.052 - 0.104 * stride), walk)
      direction.lerp(gesture.set(0.068 * s, -0.21, 0.05 - 0.22 * stride), run)
      direction.lerp(gesture.set(0.225 * s, 0.078, 0.07), leap)
      direction.lerp(gesture.set(-0.176, -0.152, 0.09), reachBag)
      const armQ = shoulder(direction, chest, chest)
      target.set(0.222 * s, -0.032 + height + 0.018 * s, 0.011 + s * 0.05 + 0.116 * wind)
      target.lerp(rushElbow, dash)
      direction.copy(restingElbow).lerp(target, spread)
      direction.z += spread * (1 - spread) * (guard ? 0.54 : 0.2)
      direction.lerp(gesture.set(0.013 * s, -0.218 + 0.061 * stride, -0.138 - 0.1 * stride), walk)
      direction.lerp(gesture.set(0.046 * s, 0.025 + 0.15 * stride, -0.219), run)
      direction.lerp(gesture.set(0.194 * s, guard ? 0.1 : 0.015, -0.099), leap)
      direction.lerp(gesture.set(0.06, -0.179, -0.121), reachBag)
      const elbowQ = forearm(direction, armQ, chest)
      target.set(s * 0.172, -0.026 + wave + 0.019 * outside, 0.046 + 0.043 * wind)
      target.lerp(rushHand, dash)
      direction.copy(restingHand).lerp(target, spread)
      direction.z += 0.32 * spread * (1 - spread)
      direction.lerp(gesture.set(0.015 * s, -0.159, -0.054 - 0.063 * stride), walk)
      direction.lerp(gesture.set(0.033 * s, 0.04 + 0.113 * stride, -0.141), run)
      direction.lerp(gesture.set(0.149 * s, 0.068 * s, -0.076), leap)
      direction.lerp(gesture.set(0.117, -0.059, -0.037), reachBag)
      rotate(wrist, q.setFromUnitVectors(fingers, direction.normalize()).premultiply(chest), elbowQ)

      // Alternate stance and heel lift. Pull the ankles in over the blade
      // before contact so both feet stay planted through the landing.
      const loose = launch ? 1 - launch.sword : 0
      const swing = launch ? Math.max(0, -s * cos(launch.stride)) : 0
      const heel = swing * (run + 0.46 * walk)
      const step = walk * stride * (0.312 + 0.099 * wind)
      ankle.set(
        s * (0.056 + 0.077 * loose - 0.047 * walk),
        foot.origin.y -
          0.018 * loose +
          0.27 * heel +
          step * step * 0.36 +
          0.112 * stride * stride * run +
          (guard ? 0.28 : 0.19) * leap,
        s * (0.151 - 0.11 * loose) + step + 0.375 * stride * run + (guard ? 0.4 : -0.21) * leap
      )
      axis.copy(thigh.origin).sub(hips.origin).applyQuaternion(hip).add(hips.origin).add(offset)
      axis.subVectors(ankle, axis)
      const d = axis.length()
      axis.normalize()
      const along = (d * d + a * a - b * b) / (2 * d)
      bend.set(s * 0.25, 0, -1)
      bend
        .addScaledVector(axis, -bend.dot(axis))
        .normalize()
        .multiplyScalar(Math.sqrt(Math.max(0, a * a - along * along)))
      shin
        .copy(axis)
        .multiplyScalar(d - along)
        .sub(bend)
      bend.addScaledVector(axis, along)
      const thighQ = upper(bend, hip)
      const kneeQ = lower(shin, thighQ)
      sole(direction.set(s * 0.011, -0.087 - 0.085 * heel - 0.05 * leap, -0.1 + 0.071 * heel), kneeQ)
    })
  }
  function animate(t, bank, wind, lift, brake, dash = 0, launch) {
    const run = launch?.run ?? 0
    const impact = launch?.impact ?? 0
    const walk = launch?.walk ?? 0
    const swing = launch ? sin(launch.stride) * (run + 0.44 * walk) : 0
    const breath = sin(t * 1.82) + 0.31 * sin(t * 2.46)
    offset.set(
      -0.009 + 0.014 * sin(t * 0.94) + 0.047 * bank,
      -0.039 + 0.004 * breath - 0.056 * wind - 0.046 * brake - 0.041 * bank * bank - 0.115 * dash,
      -0.024 * wind + 0.046 * brake - 0.075 * dash
    )
    offset.y -= run * 0.095 - swing * swing * 0.061 + 0.17 * impact
    if (walk) {
      offset.x += 0.028 * walk * cos(launch.stride)
      offset.y -= walk * (0.025 + 0.021 * sin(launch.stride) ** 2)
    }
    offset.z -= run * 0.041 + 0.07 * impact
    hips.bone.position.copy(offset).applyQuaternion(hips.inv).multiplyScalar(hipScale).add(origin)
    const hip = rotate(
      hips,
      angle(-0.041 * wind, -0.151 - 0.18 * wind - 0.139 * bank, 0.018 * sin(t * 0.94) + bank * 0.083)
    )
    const bend =
      -0.02 -
      (0.165 + 0.305 * wind) * wind +
      0.157 * brake +
      0.09 * lift +
      0.019 * breath -
      0.38 * dash -
      0.25 * run -
      0.33 * impact
    const twist = 0.21 + 0.135 * wind - 0.31 * bank + 0.043 * sin(t * 1.07) + 0.26 * swing
    const lean = 0.025 * cos(t * 1.22) - 0.073 * bank
    const waist = rotate(joints.Spine02, angle(0.45 * bend, 0.12 * twist, 0.32 * lean), hip)
    const middle = rotate(joints.Spine01, angle(0.79 * bend, 0.6 * twist, 0.7 * lean), waist)
    const chest = rotate(joints.Spine, angle(bend, twist, lean), middle)
    const look = 0.175 * sin(t * 0.69) * cos(t * 0.32) - 0.51 * bank
    const neck = rotate(joints.neck, angle(bend * 0.56, 0.5 * (look + twist), lean * 0.85), chest)
    rotate(
      joints.Head,
      angle(0.25 * bend + 0.095 * dash + 0.038 * cos(t * 1.41) + lift * 0.17, look, 0.44 * lean),
      neck
    )
    for (const limb of limbs) limb(t, wind, bank, chest, hip, lift, brake, dash, launch)
  }
  return { skeleton, joints, animate }
}
