import * as T from 'three'
import { loadValleyAssets } from './core/assets.ts'
import { makeWorld } from './world/scenery.ts'
import { lecture, workshop, quarters } from './world/peaks.ts'
import { ravineBank, wooded } from './world/ravine.ts'
import { herb, isRetreat, nursery, chess } from './world/sky-crags.ts'
import {
  assembly,
  ceiling,
  mainHall,
  glade,
  ancientTree,
  herbs,
  meadow,
  random,
  ground,
  floorAt,
  atGate,
  cameraReach,
  bridgeDeck,
} from './world/valley.ts'
import { noviceChest, ferryLanding, ferryStop, legTime, stopTime, ferryPeriod } from './ferry/ferry.ts'
import { waitTime } from './ferry/voyage.ts'
import { type Waypoint, abodeWaypoint, aboveCourt, gladeWaypoint, inGlade, landingSite, piers, waypoints } from './world/courtyard.ts'
import { altitudeHint, bearing, facingPlace } from './flight/navigation.ts'
import { Flight, cliffWarning, dashDuration, dashCooldown, dashSpeed } from './flight/flight.ts'
import { gameViewport, MovementInput } from './core/input.ts'
import { FrameMonitor } from './core/performance.ts'
import { disposeScene } from './core/dispose.ts'
import { FrameClock } from './core/clock.ts'
import { loadTales, saveTales, hasFoundGlade, markGladeFound } from './core/progress.ts'
import { makeMap } from './ui/minimap.ts'
import { dayLength, makeBulletins } from './world/environment/almanac.ts'
import { makeSoundscape } from './world/environment/soundscape.ts'
import { type TalkTarget, type Secret, Tales, chenGift, findSecret, secrets, summitAction, summitActions } from './story/tales.ts'
import { makeChen } from './npc/chen.ts'
import { makeOmens } from './story/omens.ts'
import { type GameEvent, type Weather, createGameChannel, defaultFirstPerson } from './core/channel.ts'
import { mountInterface } from './ui/mount.ts'
import { makeFolio } from './story/folio.ts'
import { makeTrails } from './character/sword.ts'
import { makeRider, makeSpray } from './character/rider.ts'
import { traveler } from './character/rig.ts'

const sky = document.getElementById('sky') as HTMLCanvasElement
let phase: 'loading' | 'selecting' | 'playing' = 'loading'
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(58, 1, 0.08, 2800)
const context = sky.getContext('webgl2', {
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance',
})
if (!context) {
  valleyLoad.fail('请启用硬件加速，或使用支持 WebGL 2 的浏览器')
  throw new Error('WebGL 2 unavailable')
}
const renderer = new T.WebGLRenderer({ canvas: sky, context, antialias: true })
const flight = new Flight()
const player = flight.position,
  heading = flight.heading
const assets = await loadValleyAssets(valleyLoad).catch((error) => {
  valleyLoad.fail('场景资源载入失败，请重新加载')
  throw error
})
await valleyLoad.stage(92, '正在构建山谷')
const world = makeWorld(scene, player, heading, renderer, assets)
const { person, heroHead, chenHead } = assets
const tales = new Tales(world.residents, loadTales())
if (tales.found.has('orchid')) world.flower(-10)
const omens = makeOmens(scene, tales)
const rider = makeRider(person, heroHead, world.weather, { ...traveler, skirt: assets.skirt, environment: assets.skyMap }),
  trails = makeTrails(scene),
  spray = makeSpray(scene)
scene.add(rider.root)
rider.setRobe(tales.robe)
const chen = tales.robe ? null : makeChen(scene, chenHead, tales.chen.point, world.weather)
const news = makeBulletins()
const movement = new MovementInput()
const { keys, touch, cruise } = movement
const touchDevice = matchMedia('(pointer: coarse)')
const portrait = matchMedia('(pointer: coarse) and (orientation: portrait)')
let viewport = gameViewport(innerWidth, innerHeight, portrait.matches)
let lookTouch: { id: number, x: number, y: number } | null = null
let firstPerson = defaultFirstPerson, freeLook = false, weather: Weather = 'auto'
let sensitivity = 100, invertY = false
let arrivalUntil = 0
let noticeUntil = 0, showRobeUntil = 0, giftNoticeUntil = 0
const mouseLocked = () => document.pointerLockElement === sky
const { clamp, damp } = T.MathUtils
let time = 0,
  distance = 0,
  paused = false,
  active = false,
  clearTrail = true
let yaw = 0,
  tilt = -0.082,
  roll = 0,
  stepLag = 0,
  boom = 7.35,
  lookPitch = -0.082,
  lastInput = 0,
  messageEnd = 0

const specks = new T.BufferGeometry(),
  points: number[] = []
for (let i = 0; i < 750; i++) points.push((random() - 0.5) * 150, (random() - 0.5) * 100, -random() * 134)
specks.setAttribute('position', new T.Float32BufferAttribute(points, 3))
const sparks = new T.Points(
  specks,
  new T.PointsMaterial({
    size: 0.046,
    color: 0xffeda9,
    transparent: true,
    opacity: 0.62,
    blending: T.AdditiveBlending,
  })
)
// Keep particle seeds on the GPU. Only two wrapped travel distances and
// the changing streak length cross the bus each frame.
const airflow = { value: new T.Vector3() }
sparks.material.onBeforeCompile = shader => {
  shader.uniforms.airflow = airflow
  shader.vertexShader = 'uniform vec3 airflow;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    transformed.z = -128. + mod(position.z + airflow.x, 134.);
  `)
}
scene.add(sparks)
const streaks = new T.BufferGeometry()
const streakPos = new T.BufferAttribute(new Float32Array(84 * 6), 3)
for (let i = 0; i < 84; i++) {
  const a = points[i * 3], r = 2.3 + Math.abs(points[i * 3 + 1]) * 0.106
  const x = r * Math.cos(a), y = r * Math.sin(a) + 1.2
  streakPos.setXYZ(i * 2, x, y, i * 5.61 % 24)
  streakPos.setXYZ(i * 2 + 1, x, y, i * 5.61 % 24)
}
streaks.setAttribute('position', streakPos)
const windLines = new T.LineSegments(
  streaks,
  new T.LineBasicMaterial({ color: 0xbffaff, transparent: true, opacity: 0, blending: T.AdditiveBlending })
)
windLines.material.onBeforeCompile = shader => {
  shader.uniforms.airflow = airflow
  shader.vertexShader = 'uniform vec3 airflow;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    transformed.z = -19. + mod(position.z + airflow.y, 24.) - float(gl_VertexID % 2) * airflow.z;
  `)
}
windLines.frustumCulled = false
scene.add(windLines)

// Keep gesture-sensitive commands synchronous and shared with the keyboard.
const channel = createGameChannel({
  enterValley() {
    if (phase !== 'selecting') return
    phase = 'playing'
    emit({ type: 'sceneSelect', open: false })
    document.getElementById('opening')!.hidden = true
    document.getElementById('ui')!.inert = false
    active = true
    captureMouse()
    clock.start(performance.now())
    animation = requestAnimationFrame(loop)
  },
  pause, reset, switchView, toggleSound, toggleSword, changeMount, ferry, dash,
  setLook(value, inverted) {
    sensitivity = clamp(value, 50, 180)
    invertY = inverted
    settingsChanged()
  },
  setWeather(value) {
    weather = value
    settingsChanged()
  },
  toggleMap() {
    hud.mapExpanded = !hud.mapExpanded
    flush()
  },
  toggleScout() {
    if (flight.airborne) setScouting(!hud.scouting)
  },
  hold(button, down) {
    touch[button] = down
    if (down) active = true
  },
  dragBoost(dx, dy) {
    if (touch.boost && !lookTouch) steerTouch(dx, dy)
  },
  interact() {
    const action = !paused && localAction()
    if (action === 'chest') {
      changeMount()
      notify('入门行装', hud.onLeaf ? '木匣里压着张小笺。叶尖朝前，莫把叶梗当剑柄握了。' : '青叶收回腰间，飞剑应声轻鸣。')
      return
    }
    if (action === 'fireflies') {
      world.callFireflies(time)
      lastCall = time
      if (!muted) audio?.chimes()
      notify('一溪流萤', '星星点点的微光逆流而上，果树那头传来窸窣声。')
      return
    }
    const id = !paused && summitAction(flight, tales.found)
    if (!id) return openFolio()
    if (id === 'orchid') world.flower(time)
    if (id === 'dew') places.push(makePlace(abodeWaypoint))
    discoverSecret(id)
    giftNoticeUntil = noticeUntil
  },
  readBook: () => openFolio(true),
  reply: (index) => folio.reply(index),
  closeFolio: () => folio.dismiss(),
})
const { commands, emit } = channel
const { frame: hud, flush, overlay, unmount } = mountInterface(channel)
const unsubscribe = channel.subscribe((event) => {
  if (event.type === 'progress' && event.change === 'robe') rider.setRobe(true)
})
const folio = makeFolio(tales, closeFolio, recordTales, emit, touchDevice.matches)
const clock = new FrameClock()
let monitor: FrameMonitor | null = null
const events = new AbortController()
const { signal } = events
function resize() {
  const next = gameViewport(innerWidth, innerHeight, portrait.matches)
  const { width, height } = next
  const ratio = clock.pixelRatio(width, height, devicePixelRatio)
  if (phase !== 'loading' && viewport.rotated === portrait.matches && viewport.width === width &&
      viewport.height === height && renderer.getPixelRatio() === ratio) return
  if (viewport.rotated !== portrait.matches && phase === 'playing') {
    release()
    monitor?.reset()
    clock.start(performance.now())
  }
  viewport = next
  camera.aspect = width / height
  renderer.setDrawingBufferSize(width, height, ratio)
  camera.updateProjectionMatrix()
  // Resizing clears the back buffer even while the simulation is stopped.
  if (phase === 'selecting') draw(0)
  if (paused) world.render(renderer, camera, time, flight.speed, weather, flight.visit?.phase === 'walking' && !flight.visit.onDeck, talking)
}
addEventListener('resize', resize, { signal })
portrait.addEventListener('change', () => {
  if (viewport.rotated !== portrait.matches) resize()
}, { signal })
resize()

let audio: ReturnType<typeof makeSoundscape> | undefined, muted = true
function settingsChanged() {
  emit({ type: 'settings', weather, firstPerson, muted, sensitivity, invertY })
}
function toggleSound() {
  audio ??= makeSoundscape()
  muted = !muted
  settingsChanged()
  syncVolume()
  sound(622)
}
function syncVolume() {
  audio?.volume(!muted && !paused)
}
function sound(f: number, rushing = false) {
  if (!muted) audio?.sword(f, rushing)
}
function switchView() {
  firstPerson = !firstPerson
  settingsChanged()
  if (!paused) {
    hud.prompt = firstPerson ? '第一人称' : '第三人称'
    messageEnd = time + 1.6
  }
}
function notify(source: string, text: string) {
  noticeUntil = time + 6.5
  emit({ type: 'notice', source, text })
}
function announce() {
  const item = time >= giftNoticeUntil ? news(time) : null
  if (item) notify(...item)
  hud.showBulletin = time >= showRobeUntil && time < noticeUntil
}
let wasPaused: boolean, talking: TalkTarget, saved = true
function recordTales(change: Extract<GameEvent, { type: 'progress' }>['change']) {
  saved = saveTales(tales.snapshot())
  emit({ type: 'progress', change, saved })
}
function openFolio(book: boolean = paused || !(tales.nearChen(flight) || tales.nearKeeper(flight) || tales.nearby(flight))) {
  wasPaused = paused
  if (!paused) pause(true)
  talking = book ? null : tales.nearChen(flight) ? tales.chen : tales.nearKeeper(flight) ? tales.keeper : tales.actor
  folio.open(book, talking === tales.chen ? chenGift : talking === tales.keeper ? tales.gardenTalk(world.weather,time) : tales.chapter)
  if (talking) draw(0)
}
function closeFolio(advanced = false) {
  const gifted = advanced && talking === tales.chen
  talking = null
  pause(wasPaused)
  if (gifted && chen && flight.visit) {
    showRobeUntil = time + (matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 2.1)
    chen.depart(showRobeUntil, player)
    flight.visit.facing = 0
    discoveryUntil = messageEnd = 0
    hud.prompt = ''
    yaw = flight.yaw = Math.atan2(tales.chen.point.x - player.x, player.z - tales.chen.point.z)
    lookPitch = tilt = -0.04
    notify('花间赠衣', saved ? '已换上陈师姐所赠青衫，记入游历手记。' : '青衫已穿上。浏览器无法保存，刷新后会丢失。')
    giftNoticeUntil = noticeUntil
    sound(784)
  } else if (advanced) {
    if (tales.stage === 'choice') world.bloom(time)
    notify(tales.finished && !tales.revisited ? '一年之约 · 了却' : '游历手记', tales.hint)
    sound(659)
  }
}
let lastSecret: Secret | undefined, lastOmen = -100
function discoverSecret(id: Secret) {
  omens.trigger(id, flight)
  lastOmen = time
  if (!muted) audio?.chimes()
  if (!tales.found.has(id)) {
    tales.found.add(id)
    recordTales('secret')
    const [title, line] = secrets[id]
    notify(title, line)
  }
}
function explore() {
  tales.update(flight)
  const id = findSecret(flight, world.weather)
  if (id && lastSecret !== id && (time - lastOmen > 8 || !tales.found.has(id))) {
    discoverSecret(id)
  }
  lastSecret = id
}
function reset() {
  showRobeUntil = 0
  flight.startAtGate()
  // Turn a little towards the inscription on tall screens, keeping the
  // forward route safely between the two lanterns.
  if (firstPerson && camera.aspect < 0.78) {
    flight.yaw = -0.115 * (1 - T.MathUtils.smoothstep(camera.aspect, 0.5, 0.78))
    flight.heading.set(Math.sin(flight.yaw), 0, -Math.cos(flight.yaw))
  }
  arrivalUntil = time + 12
  hud.mapExpanded = false
  setScouting(false)
  fieldView = deckView = groundTilt = 0
  world.bloom(-100)
  distance = messageEnd = roll = 0
  yaw = flight.yaw
  rider.motion.clear()
  discoveryUntil = 0
  stepLag = 0
  boom = 7.35
  tilt = lookPitch = -0.082
  clearTrail = true
  active = phase === 'playing'
  hud.hidden = false
  pause(false)
}
function pause(value: boolean) {
  const resume = paused && !value
  paused = value
  monitor?.reset()
  release(!paused)
  if (!paused && active && (resume || !freeLook)) captureMouse()
  emit({ type: 'pause', paused, day: 1 + Math.floor(time / dayLength), court: flight.visit?.court.name })
  syncVolume()
}
function release(keepMouse = false) {
  movement.clear()
  lookTouch = null
  if (!keepMouse) {
    freeLook = false
    if (mouseLocked()) document.exitPointerLock()
  }
  overlay.resetStick()
}
function dash() {
  if (paused) return
  if (flight.dashRemaining) {
    flight.endDash()
    sound(494)
    return
  }
  if (flight.dash()) {
    if (!muted) audio?.dash()
    active = true
  }
}
function beginSwordChange() {
  setScouting(false)
  active = true
  messageEnd = 0
  // A thumb still on the stick should carry the player forward after takeoff.
  if (flight.visit?.phase === 'rising' && touch.id !== null) {
    keys.clear()
    cruise.stop()
  } else release(true)
  lookPitch = -0.082
}
let lastCall = -Infinity
function localAction() {
  const visit = flight.visit
  if (visit?.phase !== 'walking') return
  const { x, z } = visit.point
  if (visit.onDeck && (x-noviceChest.x)**2 + (z-noviceChest.z)**2 < 3.85**2) return 'chest'
  if (visit.court.site === ravineBank && Math.abs(x-26) < 4 && Math.abs(z) < 23 && time-lastCall > 19)
    return 'fireflies'
}
function changeMount() {
  if (flight.visit?.phase !== 'walking') {
    hud.prompt = '落地后可更换飞行法器'
    messageEnd = time + 1.8
    return
  }
  hud.onLeaf = !hud.onLeaf
  rider.useLeaf(hud.onLeaf)
  clearTrail = true
  hud.prompt = hud.onLeaf ? '青叶法器 · 踏叶御风' : '飞剑 · 御剑凌空'
  messageEnd = time + 2
  hud.command = hud.onLeaf ? '踏叶起飞' : '召剑起飞'
  flush()
  sound(hud.onLeaf ? 830 : 494)
}
function toggleSword() {
  if (paused) return
  if (flight.toggleSword()) {
    beginSwordChange()
    captureMouse()
  } else if (!flight.visit || flight.visit.phase === 'walking') {
    const nearby = places.find(({ site }) => aboveCourt(site, player))
    let hint = '请降低高度，靠近可落地的场所'
    if (flight.visit) hint = '请到露天处再起飞'
    else if (flight.dashRemaining) hint = '请先收势，再落地'
    else if (nearby) {
      const advice = altitudeHint(player, nearby)
      hint = hud.scouting && advice.overhead
        ? touchDevice.matches ? '松开摇杆，按住「降」' : '松开方向键，按 Q 下降'
        : nearby.name + ' · ' + advice.text
    }
    hud.prompt = hint
    messageEnd = time + 1.9
  }
}
function ferry() {
  if (paused || !flight.ferry()) return
  release(true)
  captureMouse()
  active = clearTrail = true
  stepLag = messageEnd = 0
  time = flight.time
  if (flight.visit?.phase !== 'disembarking') yaw = flight.yaw
  tilt = lookPitch = -0.105
  sound(494)
}
const controls = [
  'KeyW',
  'KeyC',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyF',
  'KeyL',
  'KeyG',
  'KeyE',
  'KeyQ',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ShiftLeft',
  'ShiftRight',
  'Space',
  'KeyR',
  'Escape',
  'KeyP',
  'KeyH',
  'KeyV',
  'KeyM',
  'KeyB',
  'KeyN',
  'KeyJ',
  'F3',
]
addEventListener('keydown', (e) => {
  if (phase !== 'playing') return
  if (folio.isOpen) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.code === 'Tab') return
    if ((e.code === 'Enter' || e.code === 'Space') && e.target instanceof HTMLElement && e.target.tagName === 'BUTTON') return
    e.preventDefault()
    if (!e.repeat) folio.key(e.code)
    return
  }
  if (paused && e.target instanceof HTMLElement && !['Escape', 'KeyP'].includes(e.code)) {
    if (e.target.matches('select, input') || (e.target.matches('button') && e.code === 'Space')) return
  }
  if (e.ctrlKey || e.metaKey || e.altKey || !controls.includes(e.code)) return
  e.preventDefault()
  if (e.repeat) return
  if (e.code === 'Escape' && freeLook) return release()
  if (e.code === 'Escape' || e.code === 'KeyP') return commands.pause(!paused)
  if (e.code === 'KeyJ') return commands.interact()
  if (e.code === 'KeyR') return commands.reset()
  if (paused) return
  if (e.code === 'F3') {
    monitor = monitor ? null : new FrameMonitor()
    if (!monitor) emit({ type: 'performance', sample: null })
    return
  }
  if (e.code === 'KeyM') return commands.toggleMap()
  if (e.code === 'KeyB') return commands.switchView()
  if (e.code === 'KeyN') return commands.toggleSound()
  if (flight.airborne && cruise.press(e.code, e.timeStamp)) return
  if (e.code === 'KeyC' && flight.airborne) return flight.level()
  if (e.code === 'KeyG') return commands.ferry()
  if (e.code === 'KeyF') return commands.toggleSword()
  if (e.code === 'KeyL') return commands.changeMount()
  if (e.code === 'KeyV' && flight.airborne) return commands.toggleScout()
  if (e.code === 'KeyH') {
    hud.hidden = !hud.hidden
    flush()
    return
  }
  keys.add(e.code)
  active = true
  if (e.code === 'Space') commands.dash()
}, { signal })
addEventListener('keyup', (e) => keys.delete(e.code), { signal })
addEventListener('blur', () => {
  release()
  if (active && !paused) pause(true)
}, { signal })
// Request lock in the scene selection gesture. A denied request still
// leaves ordinary mouse motion over the canvas available for looking around.
function captureMouse() {
  if (paused || touchDevice.matches || !matchMedia('(any-pointer:fine)').matches || touch.id !== null) return
  freeLook = true
  if (mouseLocked() || !sky.requestPointerLock) return
  try {
    sky.requestPointerLock()?.catch(lockFailed)
  } catch {
    lockFailed()
  }
}
function lockFailed() {
  if (paused || !freeLook || mouseLocked()) return
  hud.prompt = '移鼠控向 · 单击画面可重试锁定'
  messageEnd = time + 2.4
}
document.addEventListener('pointerlockerror', lockFailed, { signal })
document.addEventListener('pointerlockchange', () => {
  if (mouseLocked()) {
    if (!freeLook || paused) document.exitPointerLock()
  } else {
    freeLook = false
    cruise.stop()
  }
}, { signal })
function steerView(dx: number, dy: number) {
  dx *= sensitivity / 100
  dy *= sensitivity / (invertY ? -100 : 100)
  if (Math.abs(dx) + Math.abs(dy) > 1) showRobeUntil = 0
  if (flight.airborne) flight.aim(dx * 0.0038, -dy * 0.0031)
  else if (flight.visit?.phase === 'walking') {
    flight.yaw += dx * 0.005
    lookPitch = clamp(lookPitch - dy * 0.003, -1.36, 1.36)
  }
}
function steerTouch(dx: number, dy: number) {
  const { x, y } = viewport.delta(dx, dy)
  steerView(x * 1.65, y * 1.8)
}
document.addEventListener('mousemove', (e) => {
  if (freeLook && !paused && (mouseLocked() || e.target === sky)) steerView(e.movementX, e.movementY)
}, { signal })
sky.onpointerdown = (e) => {
  if (phase !== 'playing' || paused || mouseLocked()) return
  if (e.pointerType === 'mouse') return captureMouse()
  const point = viewport.point(e.clientX, e.clientY)
  if (point.x >= viewport.width / 2) {
    if (lookTouch) return
    lookTouch = { id: e.pointerId, x: e.clientX, y: e.clientY }
    sky.setPointerCapture(e.pointerId)
    return
  }
  if (touch.id !== null) return
  const pad = overlay.stickBounds()
  const center = viewport.point(pad.left + pad.width / 2, pad.top + pad.height / 2)
  // A press on the rim moves immediately. Elsewhere on the left, drag from the contact point.
  const onPad = pad.width > 0 && Math.hypot(point.x - center.x, point.y - center.y) <= pad.width / 2 + 12
  const origin = onPad ? center : point
  movement.startStick(e.pointerId, origin.x, origin.y, pad.width * 0.3 || 48)
  sky.setPointerCapture(e.pointerId)
  moveStick(e)
}
function moveStick(e: PointerEvent) {
  const { x, y } = viewport.point(e.clientX, e.clientY)
  movement.moveStick(x, y)
  overlay.moveStick(touch.x, touch.y)
}
sky.onpointermove = (e) => {
  if (e.pointerId === lookTouch?.id) {
    steerTouch(e.clientX - lookTouch.x, e.clientY - lookTouch.y)
    lookTouch.x = e.clientX
    lookTouch.y = e.clientY
    return
  }
  if (e.pointerId === touch.id) moveStick(e)
}
sky.onpointerup = sky.onpointercancel = sky.onlostpointercapture = (e) => {
  if (e.pointerId === lookTouch?.id) lookTouch = null
  if (e.pointerId === touch.id) {
    movement.endStick()
    overlay.resetStick()
  }
}
function update(dt: number) {
  const visit = flight.visit
  const walking = visit?.phase === 'walking'
  const input = movement.read(walking || (flight.airborne && freeLook), flight.dashRemaining > 0)
  const action = flight.launch ?? visit
  const approach = action?.sword
  if (!walking || input.forward || input.turn || input.strafe) showRobeUntil = 0
  const oldHeight = player.y
  flight.update(dt, input)
  time = flight.time
  if (!action && flight.visit?.phase === 'landing') beginSwordChange()
  if (action && approach !== undefined) {
    if (!approach && action.sword > 0) sound(370, true)
    if (approach < 1 && action.sword === 1) sound(740)
    if (approach > 0 && !action.sword) sound(494)
  }
  if (!walking && flight.visit?.phase === 'walking' && flight.visit.court.site === herbs) {
    world.bloom(time)
  }
  if (walking && !visit.onDeck) stepLag += oldHeight - player.y
  stepLag = damp(stepLag, 0, 15, dt)
  distance += flight.speed * dt
  if (cruise.active && (flight.limit || !flight.airborne)) cruise.stop()
  if (!muted) audio?.update(time, player, flight.speed, world.weather, world.startled)
  announce()
  explore()
  if (flight.warning && !flight.destination) {
    hud.prompt = flight.warning
    if (flight.pitch > 0.12 && player.y >= ceiling)
      hud.prompt += touchDevice.matches ? ' · 右侧下滑降低仰角' : ' · 按 C 平飞'
    messageEnd = time + (flight.warning === cliffWarning ? 1.2 : 1.4)
  } else if (!flight.blockedTime && hud.prompt === cliffWarning) {
    messageEnd = 0
    hud.prompt = ''
  }
  if (flight.speed > 1) lastInput = time
}
function makePlace({ site, name, point }: Waypoint) {
  const height = site === mainHall ? 43 : site === assembly || site === lecture ? 30 :
    site === workshop ? 22 : site === quarters ? 15 : site === meadow ? 9 : 8
  return { site, name, point, height, marker: overlay.marker(name) }
}
const places = waypoints.map(makePlace)
let foundGlade = hasFoundGlade(), discoveryUntil = 0, discoveryText = ''
if (foundGlade) places.push(makePlace(gladeWaypoint))
if (tales.found.has('dew')) places.push(makePlace(abodeWaypoint))
const map = makeMap(overlay.mapCanvas, places)
function discoverGlade() {
  foundGlade = true
  places.push(makePlace(gladeWaypoint))
  discoveryUntil = time + 3
  discoveryText = markGladeFound() ? '初见听风坪 · 已记入舆图' : '初见听风坪 · 仅本次游历可见'
}
const point = new T.Vector3()
let fieldView = 0,
  deckView = 0,
  groundTilt = 0
let targetPlace: Waypoint | null = null, nextHint = 0
function setScouting(value: boolean) {
  hud.scouting = value
  targetPlace = null
}
function scout(destination: Flight['destination']) {
  hud.airborne = flight.airborne
  hud.showScout = hud.scouting && flight.airborne && !destination
  if (!hud.showScout) return
  const target = facingPlace(player, flight.yaw, targetPlace, places)
  if (!target) return
  const angle = bearing(player, flight.yaw, target)
  overlay.bearing(angle)
  if (target === targetPlace && time < nextHint) return
  targetPlace = target
  nextHint = time + 0.1
  const distance = Math.round(player.distanceTo(target.point))
  const advice =
    flight.dashRemaining && landingSite(player)?.site === target.site
      ? { text: '收势后可落地', overhead: true }
      : altitudeHint(player, target)
  const side = Math.abs(angle) < 0.08 ? '正前方' : angle < 0 ? '向左转' : '向右转'
  hud.scoutName = target.name
  hud.scoutRange = distance + ' m'
  hud.scoutHint = (advice.overhead ? '下方' : side) + ' · ' + advice.text
  hud.overhead = !!advice.overhead
}
// Predict a landing opportunity without changing the player's heading or speed.
function approachHint(available: Flight['destination']) {
  if (available?.onDeck) return touchDevice.matches ? '贴近甲板自动降落 · 也可点击落上飞舟' : '贴近甲板自动降落 · 按 F 提前落舟'
  if (available?.onBridge) return touchDevice.matches ? '点击落在悬桥上' : '按 F 落在悬桥上'
  if (flight.launch || flight.visit || flight.dashRemaining || flight.drive < 8 || Math.abs(flight.turn) > 0.24)
    return ''
  if (available) return touchDevice.matches ? '贴地自动降落 · 也可点击落地' : '贴地自动降落 · 按 F 提前落地'
  for (const seconds of [0.5, 1, 1.5]) {
    point.copy(player).addScaledVector(heading, flight.drive * seconds)
    point.y += flight.lift * seconds
    if (ferryLanding(time + seconds, point)) return '接引飞舟 · 靠近后可落上甲板'
    const court = landingSite(point)
    if (court && !court.onBridge && (court.site !== glade || foundGlade)) return court.name + ' · 贴地自动降落'
  }
  return ''
}
function revealPlaces(destination: Flight['destination']) {
  // Reveal only known landmarks with a clear line of sight.
  for (const { site, height, marker, point: entry } of places) {
    const dx = site.x - player.x,
      dz = site.z - player.z
    let visible: boolean =
      flight.airborne &&
      !flight.dashRemaining &&
      Math.hypot(dx, dz) < (site === mainHall ? 280 : 185) &&
      !hud.scouting &&
      !destination
    for (let i = 1; visible && i < 16; i++) {
      const u = i / 16
      visible =
        ground(player.x + dx * u, player.z + dz * u) < T.MathUtils.lerp(player.y + 2, site.y + height, u)
    }
    if (visible) point.set(site.x, site.y + height, site.z).project(camera)
    const show =
      visible &&
      point.z < 1 &&
      point.z > 0 &&
      Math.abs(point.x) < 0.85 &&
      point.y < 0.7 &&
      point.y > -0.68
    if (show) marker(point, player.distanceTo(entry))
    else marker(null)
  }
}
function draw(dt: number) {
  const { dashRemaining, cooldown, speed, launch, visit } = flight
  const action = launch ?? visit
  const follow = action?.follow ?? 1
  const walking = visit?.phase === 'walking'
  const dashing = dashRemaining > 0
  const { mounted, speedBlend: motion, bank, dash: surge, boost, trail } =
    rider.motion.advance(flight, time, dt, yaw, clearTrail)
  const burst = Math.sin(Math.PI * rider.motion.shock) * surge
  const y = player.y + mounted * 0.035 * Math.sin(time * 2)
  rider.root.position.set(player.x, y + stepLag * 0.49, player.z)
  rider.root.rotation.order = 'YXZ'
  rider.root.rotation.y = -flight.yaw - (visit?.facing ?? 0)
  rider.update()
  spray(player, -flight.yaw, time, flight.drive > 0 || dashing ? speed : 0)
  trails(rider.blade, time, clearTrail || !rider.blade.visible, trail, surge, hud.onLeaf)
  clearTrail = false
  yaw = damp(yaw, flight.yaw, action ? 9 : 19, dt)
  // Sight and flight share pitch, with the rider framed just below the
  // direction marker. Keep room behind the rider when climbing off water.
  const sight = action ? clamp(lookPitch, -0.68, 0.38) : clamp(flight.pitch - 0.13, -1.55, 1.36)
  tilt = damp(tilt, sight, action ? 5 : 19, dt)
  roll = damp(roll, -bank * 0.096, 4, dt)
  // Track the jump from the side, then settle into the normal chase camera.
  const arc = launch ? T.MathUtils.smoothstep(launch.airTime, -0.56, 0.96) * (1 - follow) : 0
  const farewell = walking && visit.court.site === glade ? chen?.frame(time) ?? 0 : 0
  const viewYaw = yaw + arc * 0.72 - (visit?.focus ?? 0) * 0.48 + farewell
  // Lift the gaze towards the sails while keeping the player's boots in frame.
  let fieldTarget =
    visit?.court.site === mainHall
      ? (1 - follow) *
        T.MathUtils.smoothstep(visit.point.z, 14, 50) *
        T.MathUtils.smoothstep(Math.cos(viewYaw + mainHall.angle), 0.62, 1)
      : visit?.court.site === meadow
      ? (1 - follow) *
        T.MathUtils.smoothstep(Math.cos(viewYaw), 0.35, 0.99) *
        T.MathUtils.smoothstep(visit.point.x, -37, -13)
      : 0
  if (visit?.court.site === glade) {
    const toTree = Math.atan2(ancientTree.x - player.x, player.z - ancientTree.z)
    fieldTarget = (1 - follow) * T.MathUtils.smoothstep(Math.cos(viewYaw - toTree), 0.43, 0.97)
  }
  fieldView = damp(fieldView, fieldTarget, 5, dt)
  const tiltTarget = visit?.onDeck
    ? -0.062
    : visit?.court.site === mainHall
    ? 0.124
    : visit?.court.site === herbs
    ? -0.132
    : 0.027 + 0.092 * fieldView
  // Blend the deck and shore framing without interrupting mouse steering.
  groundTilt = damp(groundTilt, tiltTarget, 10, dt)
  deckView = damp(deckView, visit?.onDeck ? 1 : 0, 10, dt)
  let viewTilt = visit
    ? Math.min(tilt + groundTilt * (1 - follow) - 0.075 * visit.focus, 0.11 + 0.33 * follow)
    : tilt - 0.109 * (1 - follow) - 0.2 * arc
  if (visit?.onDeck && visit.phase === 'landing')
    viewTilt -= 0.52 * follow * T.MathUtils.smoothstep(visit.elapsed, 0, 0.38)
  // At steep angles keep a side profile of the sword. The camera looks
  // past the rider's shoulder instead of swinging directly under the blade.
  const steep = action ? 0 : T.MathUtils.smoothstep(viewTilt, 0.66, 1.36)
  viewTilt -= steep * 0.31
  let radius =
    steep * 1.55 +
    (camera.aspect < 0.9 ? 8.15 : 7.35) +
    0.42 * burst - 0.66 * boost - 0.38 * rider.motion.gather -
    (visit ? 2.13 : 1.91) * (1 - follow) +
    arc * 0.95 -
    1.64 * (launch?.focus ?? 0) -
    1.33 * (visit?.focus ?? 0)
  let rise = 0
  if (visit && follow < 1) {
    const limit = visit.cameraLimit(viewYaw, radius)
    const zoom = damp(boom, limit.radius, limit.radius < boom ? 20 : 7, dt)
    const reach = isRetreat(visit.court.site) || visit.court.site === ravineBank ? Math.min(zoom, limit.radius) : zoom
    radius = T.MathUtils.lerp(reach, radius, follow)
    rise = limit.rise * (1 - follow)
  }
  if (!action && viewTilt > 0) {
    const clearance = y + 1.59 - floorAt(player.x, player.z)
    viewTilt = Math.min(viewTilt, Math.asin(clamp(clearance / radius, 0, 1)))
  }
  // Walking uses the carved chamber and the tunnel lintel. The solid
  // envelope used in flight would push the camera inside the rider.
  if (walking && isRetreat(visit.court.site)) {
    const site = visit.court.site
    const headroom = site === nursery || site === chess ? 12 : (visit.point.z < -5 ? 5.2 : 3.7) * site.scale
    if (viewTilt < 0) radius = Math.min(radius, (headroom - 1.4) / -Math.sin(viewTilt))
  } else if (!action) {
    const room = cameraReach(player.x, y + 1.59, player.z, viewYaw, viewTilt, radius)
    radius = Math.min(room, damp(boom, radius, 7, dt))
  }
  boom = radius
  // Pull back to reveal the painted sails before tracking the player
  // through the boarding gate. End the push-in before the deck turn.
  const pierView = visit?.onDeck ? visit.approachView : 0
  radius += pierView * (camera.aspect < 0.9 ? 42 : 21)
  const offset = Math.cos(viewTilt) * radius
  const cx = player.x - Math.sin(viewYaw) * offset,
    cz = player.z + Math.cos(viewYaw) * offset
  const targetY =
    y + stepLag + 1.59 + (0.23 * deckView - (visit ? 0.34 : 0.42)) * (1 - follow)
  let cameraY = targetY - Math.sin(viewTilt) * radius
  cameraY += 1.33 * pierView
  if (rise > 0) cameraY = Math.max(cameraY, targetY + offset * rise)
  if (!action) {
    for (let i = 1; i <= 5; i++) {
      const a = i / 5
      const x = player.x + (cx - player.x) * a
      const z = player.z + (cz - player.z) * a
      // Keep the view on the rider's side of the span when pitching the camera.
      const deck = bridgeDeck(x, z)
      if (deck !== undefined) {
        const gap = deck - targetY
        if (gap > 1) cameraY = Math.min(cameraY, targetY + (gap - 1) / a)
        if (gap < -3) cameraY = Math.max(cameraY, targetY + (gap + 3) / a)
      }
    }
  }
  camera.position.set(cx, cameraY, cz)
  camera.rotation.set(
    Math.atan2(targetY - cameraY, offset) + fieldView * 0.12 + 0.31 * pierView + steep * 0.16,
    -viewYaw,
    roll - 0.052 * arc,
    'YXZ'
  )
  camera.fov =
    52 +
    12 * fieldView +
    7 * steep +
    10 * pierView +
    motion * 4 +
    boost * 7 +
    surge * 4 + 2.7 * burst - 2 * rider.motion.gather +
    (visit ? 2 : -4) * (1 - follow) +
    7 * arc
  const eyes = firstPerson && !(walking && time < showRobeUntil)
  rider.root.visible = !eyes
  if (eyes) {
    const pitch = action ? lookPitch * (1 - follow) : flight.pitch
    camera.position.set(player.x, y + 1.59 + stepLag * 0.49, player.z)
    camera.rotation.set(pitch, -flight.yaw, roll * 0.45, 'YXZ')
    const portrait = 1 - T.MathUtils.smoothstep(camera.aspect, 0.45, 0.92)
    camera.fov = 72 + 26 * portrait * (1 - follow) + 6 * boost + 5 * surge + 2 * burst
  }
  if (camera.view?.enabled) camera.clearViewOffset()
  if (time < showRobeUntil && walking) {
    const angle = flight.yaw - 0.32 + (showRobeUntil - time) * 0.11
    const range = camera.aspect < 0.7 ? 2.86 : 2.44
    camera.position.set(player.x + Math.sin(angle) * range, y + 1.34, player.z - Math.cos(angle) * range)
    camera.lookAt(player.x, y + 1.075, player.z)
    camera.fov = 48
  } else if (chen && talking === tales.chen) {
    const target = tales.chen.point
    const angle = chen.angle(player) - (camera.aspect < 0.65 ? 0.08 : 0.32)
    const sidePanel = viewport.height <= 480 && camera.aspect >= 1.5
    const range = sidePanel ? 1.11 : camera.aspect < 0.8 ? Math.max(1.63, 0.8 / camera.aspect) : 1.34
    camera.position.set(target.x - Math.sin(angle) * range, target.y + 2.124, target.z - Math.cos(angle) * range)
    camera.lookAt(target.x, target.y + (sidePanel ? 1.316 : 1.133), target.z)
    if (sidePanel) camera.setViewOffset(viewport.width, viewport.height, viewport.width * .245, 0, viewport.width, viewport.height)
    camera.fov = 44
    rider.root.visible = false
  } else if (talking === tales.keeper) {
    // Stay inside the gate even if the player starts the conversation from
    // outside. A fixed reverse shot keeps the branch screens out of frame.
    const target = tales.keeperPoint
    const sidePanel = viewport.height <= 480 && camera.aspect >= 1.5 && tales.stage !== 'exam'
    const angle = herbs.angle - .62
    const range = sidePanel ? 1.4 : 1.78
    camera.position.set(target.x + Math.sin(angle)*range, target.y + 1.63, target.z + Math.cos(angle)*range)
    camera.lookAt(target.x, target.y + (sidePanel ? 1.32 : 1.19), target.z)
    if (sidePanel) camera.setViewOffset(viewport.width, viewport.height, viewport.width * .245, 0, viewport.width, viewport.height)
    camera.fov = 44
    rider.root.visible = false
  } else if (talking) {
    const target = tales.anchor
    point.subVectors(player, target).setY(0)
    if (point.lengthSq() < 0.01) point.set(0, 0, 1)
    point.normalize()
    camera.position.set(target.x + point.x * 3.5 - point.z * 0.95, target.y + 1.74,
      target.z + point.z * 3.5 + point.x * 0.95)
    camera.lookAt(target.x, target.y + 0.73, target.z)
    camera.fov = 47
    rider.root.visible = false
  }
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  const destination = flight.destination
  if (!foundGlade && inGlade(player)) discoverGlade()
  if (!hud.hidden && !folio.isOpen)
    map.draw(time, player, flight.yaw, !tales.revisited && tales.destination, hud.mapExpanded)
  hud.cruising = cruise.active
  scout(destination)
  revealPlaces(destination)
  const guided = !action && (eyes || freeLook || Math.abs(flight.pitch) > 0.01)
  if (guided) {
    point.copy(player).addScaledVector(heading, 120)
    point.y += 1.59
    point.project(camera)
  }
  overlay.aim(guided ? point : null)
  sparks.position.set(player.x, player.y, player.z)
  sparks.rotation.set(flight.pitch, -flight.yaw, 0, 'YXZ')
  airflow.value.set((distance + time * 0.35) % 134, (distance + time * 1.5) % 24,
    0.15 + boost * 1.3 + surge * 1.8 + burst * 3.2)
  windLines.position.copy(player)
  windLines.quaternion.copy(camera.quaternion)
  windLines.material.opacity = motion * 0.036 + boost * 0.14 + surge * 0.08 + burst * 0.24
  windLines.visible = windLines.material.opacity > 0
  const transitioning = visit && !walking
  const entrance = walking && visit.court.site === meadow && !visit.onDeck && atGate(player.x, player.z)
  const nearChen = tales.nearChen(flight)
  const nearKeeper = tales.nearKeeper(flight)
  const summit = summitAction(flight, tales.found)
  const local = localAction()
  const nearby = local || summit || nearChen || nearKeeper || tales.nearby(flight)
  hud.taleLabel = local === 'chest' ? (hud.onLeaf ? '换回飞剑' : '取用青叶') :
    local === 'fireflies' ? '轻叩溪石' : summit ? summitActions[summit] : nearChen ? '与陈师姐交谈' : nearKeeper ? '与马师兄交谈' :
    nearby ? tales.chapter.action || '与' + tales.chapter.speaker + '交谈' : '游历手记'
  hud.showTale = !transitioning && !launch
  hud.nearTale = !!nearby
  hud.launch = !!launch || !!transitioning
  hud.walking = walking
  hud.showRobe = walking && time < showRobeUntil
  hud.aboard = !!visit?.onDeck
  hud.showMount = !!(destination || (walking && (!isRetreat(visit.court.site) || visit.openSky)))
  const shore = flight.boardingSite
  const aboard = walking && visit.onDeck
  const stop = ferryStop(time)
  const mayLeave = aboard && visit.canLeave(time)
  hud.showBoard = !!(shore || mayLeave)
  hud.passage = mayLeave
    ? stop === mainHall
      ? '主殿下船'
      : '山门下船'
    : visit?.waiting
    ? '等到靠岸'
    : shore === mainHall
    ? '乘舟回山门'
    : '乘舟去主殿'
  hud.command = walking
    ? hud.onLeaf ? '踏叶起飞' : '召剑起飞'
    : destination?.onDeck
    ? '落上飞舟'
    : destination
    ? destination.name + ' · 落地'
    : ''
  hud.location = entrance ? '黄枫谷 · 山门' : visit ? '黄枫谷 · ' + visit.court.name :
    wooded(player.x, player.z) ? '黄枫谷 · 古木涧' : '黄枫谷'
  hud.arriving = !!entrance && time < arrivalUntil
  hud.freeLook = freeLook
  hud.dimHelp = active && time - lastInput < 3 && (walking || freeLook)
  hud.speed = Math.round(speed)
  hud.height =
    aboard && speed < 0.05
      ? '随舟'
      : walking
      ? speed > 3
        ? '疾行'
        : '步行'
      : '高度 ' + Math.round(player.y) + ' m'
  let hint = (destination?.onDeck || time >= messageEnd) && approachHint(destination)
  if (walking && shore) {
    const pier = piers.get(shore)!
    const nearPier = Math.hypot(visit.point.x - pier.x, visit.point.z - pier.edge) < 12
    if (stop === shore && nearPier)
      hint = '沿栈桥走上飞舟 · ' + Math.ceil(stopTime - (time % legTime)) + ' 秒后启程'
    else if (nearPier || visit.waiting)
      hint = '飞舟还有 ' + Math.ceil(waitTime(time, shore)) + ' 秒靠岸' + (visit.waiting ? ' · 移动取消候船' : '')
  }
  if (aboard) {
    const left = Math.ceil((stop ? stopTime : legTime) - (time % legTime))
    const toHall = time % ferryPeriod < legTime
    hint = stop
      ? (toHall ? '迎仙渡' : '黄枫主殿') + ' · 可沿栈桥下船 · ' + left + ' 秒后启程'
      : (toHall ? '前往黄枫主殿' : '返回迎仙渡') + '　·　' + left + ' 秒后靠岸'
  }
  if (local === 'fireflies')
    hint = '汀步石缝间，隐隐透出一点微光。'
  if (time < discoveryUntil) hint = discoveryText
  if (walking && visit.court.site===nursery && !tales.found.has('dew') &&
      Math.hypot(visit.point.x,visit.point.z-herb.z)<4.3) hint='叶尖尚有一丝青意。古木涧东北，那座青山的半山腰有口灵泉。'
  if (walking && visit.court.site === glade && !tales.robe) {
    const angle = bearing(player, flight.yaw, tales.chen)
    const side = Math.abs(angle) < 0.32 ? '前方' : Math.abs(angle) > 2.62 ? '身后' : angle < 0 ? '左侧' : '右侧'
    const meters = Math.round(player.distanceTo(tales.chen.point))
    if (nearChen) hint = '白菊丛中，陈师姐正俯身收集花露。'
    else if (meters < 90 && time >= discoveryUntil) hint = side + '花丛中有一抹青影 · ' + meters + ' m'
  }
  if (hint) hud.prompt = hint
  overlay.opacity(hint ? 1 : clamp((messageEnd - time) * 4, 0, 1), surge + burst * 0.64)
  hud.dashing = dashing
  hud.cooling = cooldown > 0
  const remaining = dashRemaining || cooldown
  hud.timer = remaining ? (Math.ceil(remaining * 10) / 10).toFixed(1) : ''
  flush()
  const fraction = dashing ? dashRemaining / dashDuration : 1 - cooldown / dashCooldown
  overlay.meters(clamp(speed / dashSpeed, 0, 1), fraction)
  omens.update(flight, eyes, !!talking)
  chen?.update(time, player, talking === tales.chen, time < showRobeUntil)
  const listening = walking && !aboard && (!nearby || tales.revisited || (nearKeeper && tales.stage !== 'exam')) && !talking
  renderer.info.reset()
  const speaker = world.render(renderer, camera, time, speed, weather, listening, talking)
  if (walking && speaker.text) overlay.speech(point.copy(speaker.position).project(camera), speaker.text)
  else overlay.speech(null, '')
}
reset()
await valleyLoad.stage(97, '正在准备光影')
await world.prepare(camera)
renderer.info.autoReset = false
await valleyLoad.stage(99, '正在绘制山门')
draw(0)
let animation = 0, lastGesture = 0
phase = 'selecting'
await valleyLoad.finish()
emit({ type: 'sceneSelect', open: true })

function loop(now: number) {
  const previousQuality = clock.quality
  const dt = clock.tick(now, time, paused)
  if (clock.quality !== previousQuality) resize()
  if (!paused) {
    const start = monitor ? performance.now() : 0
    update(dt)
    draw(dt)
    if (monitor) {
      const sample = monitor.sample(now, performance.now() - start, renderer.info, clock.quality, world.stats, world.visitors)
      if (sample) emit({ type: 'performance', sample })
    }
  } else if (talking && !document.hidden && now - lastGesture >= 1000 / 30) {
    // Character gestures use real time while the valley and ferry stay paused.
    lastGesture = now
    draw(0)
  }
  animation = requestAnimationFrame(loop)
}
document.addEventListener('visibilitychange', () => monitor?.reset(), { signal })
addEventListener('pagehide', (event) => {
  if (event.persisted) return
  cancelAnimationFrame(animation)
  events.abort()
  sky.onpointerdown = sky.onpointermove = sky.onpointerup = sky.onpointercancel = sky.onlostpointercapture = null
  unsubscribe()
  unmount()
  audio?.dispose()
  world.dispose()
  disposeScene(scene, assets.trees)
  renderer.dispose()
}, { signal })
