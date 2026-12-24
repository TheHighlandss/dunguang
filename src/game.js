import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import traveler from './assets/traveler.glb'
import grove from './assets/grove.glb'
import { makeWorld } from './scenery.js'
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
  nearBridge,
  deckHeight,
} from './valley.js'
import { ferryLanding, ferryStop, legTime, stopTime, ferryPeriod } from './ferry.js'
import { waitTime } from './voyage.js'
import { aboveCourt, gladeWaypoint, inGlade, landingSite, piers, waypoints } from './courtyard.js'
import { altitudeHint, bearing, facingPlace } from './navigation.js'
import { Flight, dashDuration, dashCooldown, dashSpeed } from './flight.js'
import { Cruise } from './cruise.js'
import { makeMap } from './minimap.js'
import { dayLength, makeBulletins } from './almanac.js'
import { makeSoundscape } from './soundscape.js'
import { Tales, findSecret, secrets } from './tales.js'
import { makeOmens } from './omens.js'
import { makeFolio } from './folio.js'
import { makeTrails } from './sword.js'
import { makeRider, makeSpray } from './rider.js'

const $ = (id) => document.getElementById(id)
await valleyLoad.stage(88, '正在载入人物与林木')
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(58, 1, 0.08, 2800)
const context = $('sky').getContext('webgl2', {
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance',
})
if (!context) {
  valleyLoad.fail('请启用硬件加速，或使用支持 WebGL 2 的浏览器')
  throw new Error('WebGL 2 unavailable')
}
const renderer = new T.WebGLRenderer({ canvas: $('sky'), context, antialias: true })
const flight = new Flight()
const player = flight.position,
  heading = flight.heading
const loader = new GLTFLoader()
const [person, trees] = await Promise.all(
  [traveler, grove].map((data) => loader.parseAsync(data.buffer, ''))
).catch((error) => {
  valleyLoad.fail('模型载入失败，请重新加载')
  throw error
})
await valleyLoad.stage(92, '正在构建山谷')
const world = await makeWorld(scene, player, heading, renderer, trees.scene)
const storyKey = 'dunguang:tales'
let savedTales
try {
  savedTales = JSON.parse(localStorage.getItem(storyKey))
} catch {
  // Standalone pages can run with storage disabled.
}
const tales = new Tales(world.residents, savedTales)
const omens = makeOmens(scene, tales)
const folio = makeFolio(tales, closeFolio, saveTales)
const rider = makeRider(person.scene),
  trails = makeTrails(scene),
  spray = makeSpray(scene)
scene.add(rider.root)
const news = makeBulletins()
const cruise = new Cruise()
let firstPerson = false, freeLook = false, weather = 'auto'
let noticeUntil = 0
const keys = new Set()
const sky = $('sky')
const mouseLocked = () => document.pointerLockElement === sky
const touch = { x: 0, y: 0, boost: false, up: false, down: false, id: null }
const { clamp, damp } = T.MathUtils
let time = 0,
  distance = 0,
  paused = false,
  active = false,
  clearTrail = true
let motion = 0,
  bank = 0,
  pitch = 0,
  poseSpeed = 0,
  surge = 0,
  brake = 0
let yaw = 0,
  tilt = -0.082,
  roll = 0,
  stepLag = 0,
  boom = 7.35,
  lookPitch = -0.082,
  lastInput = 0,
  messageEnd = 0

const specks = new T.BufferGeometry(),
  points = []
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
scene.add(sparks)
const streaks = new T.BufferGeometry(),
  streakPos = new T.BufferAttribute(new Float32Array(84 * 6), 3)
streaks.setAttribute('position', streakPos)
const windLines = new T.LineSegments(
  streaks,
  new T.LineBasicMaterial({ color: 0xbffaff, transparent: true, opacity: 0, blending: T.AdditiveBlending })
)
windLines.frustumCulled = false
scene.add(windLines)

// Reduce only the backing resolution after sustained slow frames.
// Controls, collision steps and the DOM remain at their original resolution.
let quality = 1,
  windowSeconds = 0,
  samples = 0,
  recovery = 0
function budgetFrame(dt) {
  if (dt <= 0 || dt > 0.32 || time < 1) return
  windowSeconds += dt
  samples++
  if (windowSeconds < 1.5) return
  const fps = samples / windowSeconds
  const before = quality
  if (fps < 48) {
    quality = Math.max(0.62, quality - 0.12)
    recovery = 0
  } else if (fps > 57 && quality < 1) {
    if (++recovery > 6) {
      quality = Math.min(1, quality + 0.06)
      recovery = 0
    }
  } else recovery = 0
  if (quality !== before) resize()
  samples = windowSeconds = 0
}
function resize() {
  camera.aspect = innerWidth / innerHeight
  renderer.setPixelRatio(
    quality * Math.min(devicePixelRatio, 1.65, Math.sqrt(2400000 / (innerWidth * innerHeight)))
  )
  renderer.setSize(innerWidth, innerHeight, false)
  camera.updateProjectionMatrix()
  if (paused) world.render(renderer, camera, time, flight.speed, weather, flight.visit?.phase === 'walking' && !flight.visit.onDeck, talking)
}
addEventListener('resize', resize)
resize()

let audio, muted = true
function toggleSound() {
  audio ??= makeSoundscape()
  muted = !muted
  $('soundIcon').setAttribute('d', muted ? 'm17 10 5 5m0-5-5 5' : 'M16 8q4 4 0 8m3-11q6 7 0 14')
  $('sound').ariaLabel = $('sound').title = muted ? '开启声音' : '静音'
  syncVolume()
  sound(622)
}
function syncVolume() {
  audio?.volume(!muted && !paused)
}
function sound(f, rushing = false) {
  if (!muted) audio.sword(f, rushing)
}
function switchView() {
  firstPerson = !firstPerson
  $('view').textContent = firstPerson ? '第一人称' : '第三人称'
  if (!paused) {
    $('prompt').textContent = $('view').textContent + (flight.airborne ? '' : ' · 御剑时生效')
    messageEnd = time + 1.6
  }
}
$('view').onclick = switchView
$('weather').onchange = () => (weather = $('weather').value)
function notify(source, text) {
  $('sender').textContent = source
  $('dispatch').textContent = text
  noticeUntil = time + 6.5
  const li = document.createElement('li')
  li.textContent = source + '　' + text
  $('history').prepend(li)
  if ($('history').childElementCount > 3) $('history').lastChild.remove()
}
function announce() {
  const item = news(time)
  if (item) notify(...item)
  $('bulletin').classList.toggle('show', time < noticeUntil)
}
let wasPaused, hiddenHud, talking
function saveTales() {
  try {
    localStorage.setItem(storyKey, JSON.stringify(tales.snapshot()))
  } catch {
    $('saveNote').hidden = false
  }
}
function openFolio(book = !tales.nearby(flight)) {
  wasPaused = paused
  hiddenHud = $('hud').hidden
  if (!paused) pause(true)
  $('screen').hidden = $('hud').hidden = true
  talking = book ? null : tales.actor
  folio.open(book)
  if (talking) draw(0)
}
function closeFolio(advanced = false) {
  $('folio').hidden = true
  $('hud').hidden = hiddenHud
  talking = null
  pause(wasPaused)
  if (advanced) {
    if (tales.stage === 'choice') world.bloom(time)
    notify(tales.finished && !tales.revisited ? '一年之约 · 了却' : '游历手记', tales.hint)
    sound(659)
  }
}
$('readBook').onclick = () => openFolio(true)
$('taleAction').onclick = () => openFolio()
let lastSecret, lastOmen = -100
function explore() {
  tales.update(flight)
  const id = findSecret(flight, world.weather)
  if (id && lastSecret !== id && (time - lastOmen > 8 || !tales.found.has(id))) {
    omens.trigger(id, flight)
    lastOmen = time
    if (!muted) audio.chimes()
    if (!tales.found.has(id)) {
      tales.found.add(id)
      saveTales()
      const [title, line] = secrets[id]
      notify(title, line)
    }
  }
  lastSecret = id
}
function reset() {
  release()
  flight.startOnCliff()
  if ($('map').getAttribute('aria-expanded') === 'true') map.toggle()
  setScouting(false)
  fieldView = deckView = groundTilt = 0
  world.bloom(-100)
  distance = messageEnd = yaw = roll = motion = bank = pitch = poseSpeed = surge = brake = 0
  discoveryUntil = 0
  stepLag = 0
  boom = 7.35
  tilt = lookPitch = -0.082
  clearTrail = true
  active = false
  $('hud').hidden = false
  pause(false)
}
function pause(value) {
  const resume = paused && !value
  paused = value
  release()
  if (resume && active) captureMouse()
  $('date').textContent = '入谷第 ' + (1 + Math.floor(time / dayLength)) + ' 日'
  $('screen').hidden = !paused
  $('play').textContent = flight.visit ? '继续游历' : '继续飞行'
  $('summary').textContent = '黄枫谷　·　' + (flight.visit?.court.name ?? '自由御剑')
  syncVolume()
}
function release(keepMouse = false) {
  cruise.stop()
  if (!keepMouse) {
    freeLook = false
    if (mouseLocked()) document.exitPointerLock()
  }
  keys.clear()
  Object.assign(touch, { id: null, x: 0, y: 0, boost: false, up: false, down: false })
  $('stick').hidden = true
}
function dash() {
  if (paused) return
  if (flight.dashRemaining) {
    flight.endDash()
    sound(494)
    return
  }
  if (flight.dash()) {
    sound(330, true)
    active = true
  }
}
$('pause').onclick = () => pause(true)
$('play').onclick = () => pause(false)
$('reset').onclick = reset
$('sound').onclick = toggleSound
$('dash').onclick = dash
function beginSwordChange() {
  setScouting(false)
  active = true
  messageEnd = 0
  release(true)
  lookPitch = -0.082
}
function toggleSword() {
  if (paused) return
  if (flight.enterMeadow()) {
    active = true
    clearTrail = true
    release()
    captureMouse()
    return
  }
  if (flight.toggleSword()) {
    beginSwordChange()
    captureMouse()
  } else if (!flight.visit || flight.visit.phase === 'walking') {
    const nearby = places.find(({ site }) => aboveCourt(site, player))
    let hint = '请降低高度，靠近可落地的场所'
    if (flight.visit) hint = '请到露天处再召剑'
    else if (flight.dashRemaining) hint = '请先收势，再落地'
    else if (nearby) {
      const advice = altitudeHint(player, nearby)
      hint = scouting && advice.overhead ? '松开方向键，按 Q 下降' : nearby.name + ' · ' + advice.text
    }
    $('prompt').textContent = hint
    messageEnd = time + 1.9
  }
}
$('mount').onclick = toggleSword
function ferry() {
  if (paused || !flight.ferry()) return
  release(true)
  captureMouse()
  active = clearTrail = true
  stepLag = messageEnd = 0
  time = flight.time
  if (flight.visit.phase !== 'disembarking') yaw = flight.yaw
  tilt = lookPitch = -0.105
  sound(494)
}
$('board').onclick = ferry
function takeOff() {
  if (paused || !flight.launch || flight.launch.requested) return
  flight.launch.requested = true
  captureMouse()
  active = true
}
$('leave').onclick = takeOff
if (!document.fullscreenEnabled) $('full').hidden = true
$('full').onclick = () =>
  document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
const controls = [
  'KeyW',
  'KeyC',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyF',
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
]
addEventListener('keydown', (e) => {
  if (!$('loading').hidden) return
  if (!$('folio').hidden) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.code === 'Tab') return
    if ((e.code === 'Enter' || e.code === 'Space') && e.target.tagName === 'BUTTON') return
    e.preventDefault()
    if (!e.repeat) folio.key(e.code)
    return
  }
  if (paused && e.target === $('weather') && !['Escape', 'KeyP'].includes(e.code)) return
  if (e.ctrlKey || e.metaKey || e.altKey || !controls.includes(e.code)) return
  e.preventDefault()
  if (e.repeat) return
  if (e.code === 'Escape' && freeLook) return release()
  if (e.code === 'Escape' || e.code === 'KeyP') return pause(!paused)
  if (e.code === 'KeyJ') return openFolio(paused || !tales.nearby(flight))
  if (e.code === 'KeyR') return reset()
  if (paused) return
  if (e.code === 'KeyM') return map.toggle()
  if (e.code === 'KeyB') return switchView()
  if (e.code === 'KeyN') return toggleSound()
  if (flight.airborne && cruise.press(e.code, e.timeStamp)) return
  if (e.code === 'KeyC' && flight.airborne) return flight.level()
  if (e.code === 'KeyG') return ferry()
  if (e.code === 'KeyF') return toggleSword()
  if (e.code === 'KeyV' && flight.airborne) return setScouting(!scouting)
  if (e.code === 'KeyH') {
    $('hud').hidden = !$('hud').hidden
    return
  }
  keys.add(e.code)
  active = true
  if (e.code === 'Space') dash()
  if (e.code === 'KeyW' || e.code === 'ArrowUp') takeOff()
})
addEventListener('keyup', (e) => keys.delete(e.code))
addEventListener('blur', () => {
  release()
  if (active && !paused) pause(true)
})
// Request lock in the initiating key/click gesture, while the launch is still
// playing. If denied, plain mouse motion within the canvas still steers.
function captureMouse() {
  if (paused || !matchMedia('(any-pointer:fine)').matches || touch.id !== null) return
  if (flight.launch && !flight.launch.requested) return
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
  $('prompt').textContent = '移鼠控向 · 单击画面可重试锁定'
  messageEnd = time + 2.4
}
document.addEventListener('pointerlockerror', lockFailed)
document.addEventListener('pointerlockchange', () => {
  if (mouseLocked()) {
    if (!freeLook || paused) document.exitPointerLock()
  } else {
    freeLook = false
    cruise.stop()
  }
})
function steerMouse(dx, dy) {
  if (flight.airborne) flight.aim(dx * 0.0038, -dy * 0.0031)
  else if (flight.visit?.phase === 'walking') {
    flight.yaw += dx * 0.005
    lookPitch = clamp(lookPitch - dy * 0.003, -0.68, 0.38)
  }
}
document.addEventListener('mousemove', (e) => {
  if (freeLook && !paused && (mouseLocked() || e.target === sky)) steerMouse(e.movementX, e.movementY)
})
sky.onpointerdown = (e) => {
  if (touch.id !== null || paused || mouseLocked()) return
  if (e.pointerType === 'mouse') return captureMouse()
  touch.id = e.pointerId
  touch.ox = e.clientX
  touch.oy = e.clientY
  sky.setPointerCapture(e.pointerId)
  $('stick').hidden = false
  $('stick').style.left = touch.ox - 46 + 'px'
  $('stick').style.top = touch.oy - 46 + 'px'
  $('stick').firstChild.style.transform = 'none'
}
sky.onpointermove = (e) => {
  if (e.pointerId !== touch.id) return
  active = true
  const x = e.clientX - touch.ox,
    y = touch.oy - e.clientY
  touch.x = clamp(x / 60, -1, 1)
  touch.y = clamp(y / 60, -1, 1)
  if (touch.y > 0.3) takeOff()
  $('stick').firstChild.style.transform = 'translate(' + touch.x * 28 + 'px,' + -touch.y * 28 + 'px)'
}
sky.onlostpointercapture = (e) => {
  if (e.pointerId === touch.id) {
    touch.id = null
    touch.x = touch.y = 0
    $('stick').hidden = true
  }
}
for (const id of ['boost', 'up', 'down']) {
  $(id).onpointerdown = (e) => {
    $(id).setPointerCapture(e.pointerId)
    touch[id] = true
    active = true
  }
  $(id).onlostpointercapture = () => (touch[id] = false)
}
const held = (a, b) => Number(keys.has(a) || keys.has(b))
const axis = (x) => (Math.abs(x) > 0.13 ? x : 0)
function update(dt) {
  const walking = flight.visit?.phase === 'walking'
  const side = Number(keys.has('KeyD')) - Number(keys.has('KeyA'))
  const forward = clamp((cruise.active ? 1 : held('KeyW', 'ArrowUp')) - held('KeyS', 'ArrowDown') + axis(touch.y), -1, 1)
  const mouseFlight = flight.airborne && freeLook
  const strafe = walking || mouseFlight ? side : 0
  const trim = !forward && !strafe && !flight.dashRemaining
  const input = {
    forward,
    turn: clamp(
      Number(keys.has('ArrowRight')) -
        Number(keys.has('ArrowLeft')) +
        (walking || mouseFlight ? 0 : side) +
        axis(touch.x),
      -1,
      1
    ),
    strafe,
    up: Number((trim && keys.has('KeyE')) || touch.up) - Number((trim && keys.has('KeyQ')) || touch.down),
    boost: held('ShiftLeft', 'ShiftRight') || touch.boost,
  }
  const action = flight.launch ?? flight.visit
  const approach = action?.sword
  const oldHeight = player.y
  flight.update(dt, input)
  time = flight.time
  if (!action && flight.visit?.phase === 'landing') beginSwordChange()
  if (action) {
    if (!approach && action.sword > 0) sound(370, true)
    if (approach < 1 && action.sword === 1) sound(740)
    if (approach > 0 && !action.sword) sound(494)
  }
  if (!walking && flight.visit?.phase === 'walking' && flight.visit.court.site === herbs) {
    world.bloom(time)
  }
  if (walking && !action.onDeck) stepLag += oldHeight - player.y
  stepLag = damp(stepLag, 0, 15, dt)
  distance += flight.speed * dt
  if (cruise.active && (flight.limit || !flight.airborne)) cruise.stop()
  if (!muted) audio.update(time, player, flight.speed, world.weather, world.startled)
  announce()
  explore()
  if (flight.limit && !flight.destination) {
    $('prompt').textContent = flight.limit + (flight.pitch > 0.12 && player.y >= ceiling ? ' · 按 C 平飞' : '')
    messageEnd = time + 1.4
  }
  if (flight.speed > 1) lastInput = time
}
function makePlace({ site, name, point }) {
  const element = document.createElement('div')
  element.className = 'place'
  const title = document.createElement('span')
  title.textContent = name
  const distance = document.createElement('small')
  element.append(title, distance)
  $('hud').append(element)
  const height = site === mainHall ? 69 : site === assembly ? 30 : site === meadow ? 9 : 8
  return { site, name, point, element, height, distance }
}
const gladeKey = 'dunguang:glade'
const places = waypoints.map(makePlace)
let foundGlade = false, discoveryUntil = 0, discoveryText = ''
try {
  foundGlade = localStorage.getItem(gladeKey) === '1'
} catch {
  // Browsers may deny storage for standalone files.
}
if (foundGlade) places.push(makePlace(gladeWaypoint))
const map = makeMap($('map'), places)
function discoverGlade() {
  foundGlade = true
  places.push(makePlace(gladeWaypoint))
  discoveryUntil = time + 3
  discoveryText = '初见听风坪 · 已记入舆图'
  try {
    localStorage.setItem(gladeKey, '1')
  } catch {
    discoveryText = '初见听风坪 · 仅本次游历可见'
  }
}
const point = new T.Vector3()
let fieldView = 0,
  deckView = 0,
  groundTilt = 0
let scouting = false,
  targetPlace,
  nextHint = 0
function setScouting(value) {
  scouting = value
  targetPlace = null
  $('scout').setAttribute('aria-pressed', String(value))
}
$('scout').onclick = () => setScouting(!scouting)

function scout(destination) {
  $('scout').hidden = !flight.airborne
  $('scoutInfo').hidden = !scouting || !flight.airborne || !!destination
  if ($('scoutInfo').hidden) return
  const target = facingPlace(player, flight.yaw, targetPlace, places)
  const angle = bearing(player, flight.yaw, target)
  $('needle').style.transform = 'rotate(' + angle + 'rad)'
  if (target === targetPlace && time < nextHint) return
  targetPlace = target
  nextHint = time + 0.1
  const distance = Math.round(player.distanceTo(target.point))
  const advice =
    flight.dashRemaining && landingSite(player)?.site === target.site
      ? { text: '收势后可落地', overhead: true }
      : altitudeHint(player, target)
  const side = Math.abs(angle) < 0.08 ? '正前方' : angle < 0 ? '向左转' : '向右转'
  $('scoutName').textContent = target.name
  $('scoutRange').textContent = distance + ' m'
  $('scoutHint').textContent = (advice.overhead ? '下方' : side) + ' · ' + advice.text
  $('compass').classList.toggle('overhead', !!advice.overhead)
}
// Predict a landing opportunity without changing the player's heading or speed.
function approachHint(available) {
  if (available?.onDeck) return touch.id !== null ? '贴近甲板自动收剑 · 也可点击落上飞舟' : '贴近甲板自动收剑 · 按 F 提前落舟'
  if (flight.launch || flight.visit || flight.dashRemaining || flight.drive < 8 || Math.abs(flight.turn) > 0.24)
    return ''
  const touchMode = touch.id !== null
  if (available) return touchMode ? '贴地自动收剑 · 也可点击落地' : '贴地自动收剑 · 按 F 提前落地'
  for (const seconds of [0.5, 1, 1.5]) {
    point.copy(player).addScaledVector(heading, flight.drive * seconds)
    point.y += flight.lift * seconds
    if (ferryLanding(time + seconds, point)) return '接引飞舟 · 靠近后可落上甲板'
    const court = landingSite(point)
    if (court && (court.site !== glade || foundGlade)) return court.name + ' · 贴地自动收剑'
  }
  return ''
}
function revealPlaces(destination) {
  // Reveal only known landmarks with a clear line of sight.
  for (const { site, height, element, point: entry, distance } of places) {
    const dx = site.x - player.x,
      dz = site.z - player.z
    let visible =
      flight.airborne &&
      !flight.dashRemaining &&
      Math.hypot(dx, dz) < (site === mainHall ? 280 : 185) &&
      !scouting &&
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
    element.style.opacity = show ? 1 : 0
    if (show) {
      const range = Math.round(player.distanceTo(entry)) + ' m'
      if (distance.textContent !== range) distance.textContent = range
      const anchor = Math.abs(point.x) < 0.14 ? Math.max(point.y, 0.32) : point.y
      element.style.left = 50 + 50 * point.x + '%'
      element.style.top = 'max(' + (innerHeight < 521 ? 111 : 152) + 'px, ' + (50 - 50 * anchor) + '%)'
    }
  }
}
function draw(dt) {
  const { turn, lift, dashRemaining, cooldown, power, speed, launch, visit } = flight
  const action = launch ?? visit
  const follow = action?.follow ?? 1
  const mounted = action?.mounted ?? 1
  const walking = visit?.phase === 'walking'
  // Smooth the pose and lens independently of the immediate flight stop.
  const target = clamp(speed / 44, 0, 1) * mounted
  motion = damp(motion, target, 7.8, dt)
  const dashing = dashRemaining > 0
  const intensity = dashing ? T.MathUtils.smoothstep(speed, 18, dashSpeed) : 0
  surge = damp(surge, intensity, 14, dt)
  const boost = Math.max(power * motion, surge)
  const gust = visit
    ? 0.12 * visit.walk + 0.25 * visit.run + 0.28 * visit.leap
    : launch
    ? 0.27 * launch.run + 0.45 * launch.leap + 0.49 * launch.sword * (1 - follow)
    : 0
  const airflow = clamp(0.73 * target + 0.3 * power * target + surge + gust, 0, 1)
  poseSpeed = damp(poseSpeed, airflow, 6, dt)
  brake = damp(brake, Math.max(0, poseSpeed - airflow), 13, dt)
  const y = player.y + mounted * 0.035 * Math.sin(time * 2)
  rider.root.position.set(player.x, y + stepLag * 0.49, player.z)
  rider.root.rotation.order = 'YXZ'
  rider.root.rotation.y = -flight.yaw - (visit?.facing ?? 0)
  const steer = action ? turn : clamp((flight.yaw - yaw) * 7, -1, 1)
  bank = damp(bank, steer * (0.25 + 0.75 * motion) * (visit ? mounted : 1), 10, dt)
  const climb = action || !dt ? 0 : (player.y - flight.previous.y) / dt
  const slope = clamp(climb / Math.max(30, speed), -1, 1)
  const hoverAngle = Math.sin(flight.pitch) * (flight.pitch > 0 ? 0.55 : 0.25)
  const inclination = T.MathUtils.lerp(hoverAngle, slope * 0.94, T.MathUtils.smoothstep(speed, 0, 28))
  pitch = damp(pitch, lift ? lift * 0.011 : inclination, 9, dt)
  rider.animate(time, bank, pitch, poseSpeed, surge, brake, dt, clearTrail, action)
  spray(player, -flight.yaw, time, flight.drive > 0 || dashing ? speed : 0)
  const light = action ? Math.max(poseSpeed * mounted, action.sword * (1 - follow)) : poseSpeed
  trails(rider.blade, time, clearTrail || !rider.blade.visible, light, surge)
  clearTrail = false
  yaw = damp(yaw, flight.yaw, action ? 9 : 19, dt)
  // Sight and flight share pitch, with the rider framed just below the
  // direction marker. Keep room behind the rider when climbing off water.
  const sight = action ? lookPitch : clamp(flight.pitch - 0.13, -1.55, 1.36)
  tilt = damp(tilt, sight, action ? 5 : 19, dt)
  roll = damp(roll, -bank * 0.096, 4, dt)
  // Track the jump from the side, then settle into the normal chase camera.
  const arc = launch ? T.MathUtils.smoothstep(launch.airTime, -0.56, 0.96) * (1 - follow) : 0
  const viewYaw = yaw + arc * 0.72 - (visit?.focus ?? 0) * 0.48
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
    boost * 0.78 -
    (visit ? 2.13 : 1.91) * (1 - follow) +
    arc * 0.95 -
    1.64 * (launch?.focus ?? 0) -
    1.33 * (visit?.focus ?? 0)
  let rise = 0
  if (visit && follow < 1) {
    const limit = visit.cameraLimit(viewYaw, radius)
    const zoom = damp(boom, limit.radius, limit.radius < boom ? 20 : 7, dt)
    radius = T.MathUtils.lerp(zoom, radius, follow)
    rise = limit.rise * (1 - follow)
  }
  boom = radius
  // Pull back to reveal the painted sails before tracking the player
  // through the boarding gate. End the push-in before the deck turn.
  const pierView = visit?.approachView ?? 0
  radius += pierView * (camera.aspect < 0.9 ? 42 : 21)
  if (!action && viewTilt > 0) {
    const clearance = y + 1.59 - floorAt(player.x, player.z)
    viewTilt = Math.min(viewTilt, Math.asin(clamp(clearance / radius, 0, 1)))
  }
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
      cameraY = Math.max(cameraY, targetY + (floorAt(x, z) - targetY) / a)
      // Keep the view on the rider's side of the span when pitching the camera.
      if (nearBridge(x, z)) {
        const gap = deckHeight(x) - targetY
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
    surge * 5 +
    (visit ? 2 : -4) * (1 - follow) +
    7 * arc
  const eyes = firstPerson && flight.airborne
  rider.root.visible = !eyes
  if (eyes) {
    camera.position.set(player.x, y + 1.59, player.z)
    camera.rotation.set(flight.pitch, -flight.yaw, roll * 0.45, 'YXZ')
    camera.fov = 72 + 6 * boost + 5 * surge
  }
  if (talking) {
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
  if (!$('hud').hidden) map.draw(time, player, flight.yaw, !tales.revisited && tales.destination)
  $('cruise').hidden = !cruise.active
  scout(destination)
  revealPlaces(destination)
  const guide = $('guide')
  const guided = !action && (eyes || freeLook || Math.abs(flight.pitch) > 0.01)
  guide.hidden = !guided
  if (guided) {
    point.copy(player).addScaledVector(heading, 120)
    point.y += 1.59
    point.project(camera)
    guide.hidden = point.z > 1 || point.z < 0
    guide.style.left = 50 + 50 * clamp(point.x, -0.94, 0.94) + '%'
    guide.style.top = 50 - 50 * clamp(point.y, -0.75, 0.75) + '%'
  }
  sparks.position.set(player.x, player.y, player.z)
  sparks.rotation.set(flight.pitch, -flight.yaw, 0, 'YXZ')
  const p = specks.attributes.position
  for (let i = 0; i < p.count; i++) p.setZ(i, -128 + ((points[3 * i + 2] + 134 + distance + time * 0.35) % 134))
  p.needsUpdate = true
  windLines.position.copy(player)
  windLines.quaternion.copy(camera.quaternion)
  windLines.material.opacity = motion * 0.036 + boost * 0.29 + surge * 0.06
  for (let i = 0; i < 84; i++) {
    const a = points[i * 3],
      r = 2.3 + Math.abs(points[i * 3 + 1]) * 0.106
    const z = -19 + ((distance + time * 1.5 + i * 5.61) % 24)
    const x = r * Math.cos(a),
      height = r * Math.sin(a) + 1.2
    streakPos.setXYZ(i * 2, x, height, z)
    streakPos.setXYZ(i * 2 + 1, x, height, z - 0.15 - boost * 2 - surge * 1.45)
  }
  streakPos.needsUpdate = true
  const transitioning = visit && !walking
  const gate = launch && !launch.elapsed
  const nearby = tales.nearby(flight)
  const labelText = nearby ? tales.chapter.action || '与' + tales.chapter.speaker + '交谈' : '游历手记'
  $('taleAction').hidden = !!transitioning || !!(launch && !gate)
  $('taleAction').classList.toggle('ready', !!nearby)
  if ($('taleLabel').textContent !== labelText) $('taleLabel').textContent = labelText
  $('hud').classList.toggle('launch', !!launch || !!transitioning)
  $('hud').classList.toggle('walking', walking)
  $('hud').classList.toggle('aboard', !!visit?.onDeck)
  $('mount').hidden = !destination && !walking && !gate
  const shore = flight.boardingSite
  const aboard = walking && visit.onDeck
  const stop = ferryStop(time)
  const mayLeave = aboard && visit.canLeave(time)
  $('board').hidden = !shore && !mayLeave
  const passage = mayLeave
    ? stop === mainHall
      ? '主殿下船'
      : '山门下船'
    : visit?.waiting
    ? '等到靠岸'
    : shore === mainHall
    ? '乘舟回山门'
    : '乘舟去主殿'
  if ($('passage').textContent !== passage) $('passage').textContent = passage
  const command = gate
    ? '步行入谷'
    : walking
    ? '召剑起飞'
    : destination?.onDeck
    ? '落上飞舟'
    : destination
    ? destination.name + ' · 落地'
    : ''
  if ($('command').textContent !== command) $('command').textContent = command
  const location = visit ? '黄枫谷 · ' + visit.court.name : '黄枫谷'
  if ($('location').textContent !== location) $('location').textContent = location
  $('leave').hidden = !launch || launch.elapsed > 0
  const mouseHint = freeLook ? (walking ? '移鼠环顾 · Esc 释放' : '移鼠控向 · Esc 释放') : '单击画面 · 鼠标控向'
  if ($('mouseHint').textContent !== mouseHint) $('mouseHint').textContent = mouseHint
  const lateral = freeLook ? '横移' : '转向'
  if ($('lateral').textContent !== lateral) $('lateral').textContent = lateral
  $('help').classList.toggle('dim', active && time - lastInput < 3 && (walking || freeLook))
  $('speed').textContent = Math.round(speed)
  $('velocity').style.strokeDasharray = clamp(speed / dashSpeed, 0, 1) * 184 + ' 245'
  $('height').textContent =
    aboard && speed < 0.05
      ? '随舟'
      : walking
      ? speed > 3
        ? '疾行'
        : '步行'
      : '高度 ' + Math.round(player.y) + ' m'
  let hint = (destination?.onDeck || time >= messageEnd) && approachHint(destination)
  if (walking && shore) {
    const pier = piers.get(shore)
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
  if (time < discoveryUntil) hint = discoveryText
  if (hint && $('prompt').textContent !== hint) $('prompt').textContent = hint
  $('prompt').style.opacity = hint ? 1 : clamp((messageEnd - time) * 4, 0, 1)
  $('rush').style.opacity = surge * 0.4
  $('dash').classList.toggle('active', dashing)
  $('dash').classList.toggle('wait', cooldown > 0)
  const remaining = dashRemaining || cooldown
  const label = dashing ? '收势' : cooldown > 0 ? '冷却' : '冲刺'
  if ($('dashName').textContent !== label) {
    $('dashName').textContent = label
    $('dash').ariaLabel = dashing ? '结束冲刺' : '御剑冲刺'
    $('dash').title = dashing ? '收势，结束冲刺 (空格)' : '御剑冲刺 5 秒 (空格)'
  }
  $('timer').textContent = remaining ? (Math.ceil(remaining * 10) / 10).toFixed(1) : ''
  const fraction = dashing ? dashRemaining / dashDuration : 1 - cooldown / dashCooldown
  $('progress').style.strokeDashoffset = (1 - fraction) * 100
  omens.update(flight, eyes, !!talking)
  const listening = walking && !aboard && (!nearby || tales.revisited) && !talking
  const speaker = world.render(renderer, camera, time, speed, weather, listening, talking)
  const line = $('dialogue')
  if (walking && speaker.text) {
    point.copy(speaker.position).project(camera)
    line.hidden = point.z > 1 || point.z < 0 || Math.abs(point.x) > 0.94 || Math.abs(point.y) > 0.88
    if (line.textContent !== speaker.text) line.textContent = speaker.text
    line.style.setProperty('--speaker-x', 50 + 50 * point.x + '%')
    line.style.top = clamp(50 - 50 * point.y, 33, 70) + '%'
  } else line.hidden = true
}
reset()
// Warm the forest shaders before the first close pass through the trees.
await valleyLoad.stage(97, '正在准备光影')
await renderer.compileAsync(scene, camera)
await valleyLoad.stage(99, '正在绘制山门')
draw(0)
let last = performance.now()
function loop(now) {
  const seconds = (now - last) / 1000
  if (!paused) budgetFrame(seconds)
  const dt = clamp(seconds, 0, 0.06)
  last = now
  if (!paused) {
    update(dt)
    draw(dt)
  }
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
