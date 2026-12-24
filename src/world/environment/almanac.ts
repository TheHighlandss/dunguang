import type { Weather } from '../../core/channel.ts'
import { MathUtils, Vector4 } from 'three'
import { arrivalTime, newcomers, ferryPeriod } from '../../ferry/ferry.ts'

// One valley day starts at dawn. A weather override changes the light only.
export const dayLength = 300
const { smoothstep } = MathUtils
const band = (t: number, a: number, b: number, c: number, d: number) => smoothstep(t, a, b) - smoothstep(t, c, d)
export function weatherAt(time: number, mode: Weather, out = new Vector4()) {
  const t = time % dayLength
  if (mode !== 'auto')
    return out.set(+(mode === 'dawn'), +(mode === 'sunset'), +(mode === 'night'), +(mode === 'rain'))
  const rainStart = 66 + 19 * Math.sin(4.25 * Math.floor(time / dayLength))
  return out.set(
    1 - smoothstep(t, 5, 43) + smoothstep(t, 265, dayLength),
    band(t, 132, 169, 179, 209),
    band(t, 177, 209, 254, 287),
    band(t - rainStart, 0, 17, 41, 61)
  )
}

const daysPerYear = 365
const trialLetters = [
  '禁制已破。七派炼气弟子今日入了血色禁地。',
  '试炼第二日。七派长老仍守在禁地外，谷中尚无音讯。',
  '试炼第三日。丹房来人，问山里可有消息。',
  '试炼第四日。百药园送去一批玉匣，留待封存灵药。',
  '今日是试炼末日。七派长老将再开通道，接应弟子。',
  '血色禁地已封。归谷弟子的名册，掌门仍在等。',
]

function trialSchedule(random: () => number) {
  const years = 1 + Math.floor(random() * 3)
  const letters = new Map<number, string>()
  for (let i = 0; i < years; i++) {
    const remaining = ['一年', '两年', '三年'][years - i - 1]
    const message = i === 0
      ? '据七派推算，血色禁地试炼将于' + remaining + '后开启。'
      : '禁制渐有松动之兆。照往年推算，' + remaining + '后便是血禁试炼之期。'
    letters.set(i * daysPerYear, message)
  }
  trialLetters.forEach((line, i) => letters.set(years * daysPerYear + i, line))
  return letters
}

const notices: [string, string][] = [
  ['百机堂', '月梅草按干重交验。昨日送来的那几篓，还得再晒一晒。'],
  ['谷中传闻', '听说有人把照料火云参的差事退了。三百年的参，谁敢接手？'],
  ['百药园', '药园外的禁制已合。来取药的，劳烦在谷口稍候。'],
  ['谷中传闻', '坊市有人拿一叠符纸换旧丹方，在摊前坐了两日。'],
  ['百机堂', '新入门的弟子，头一个月不必急着来领差事。'],
  ['谷中传闻', '有个师弟在岳麓殿抄方子，灵石花光了，药名还差两味。'],
  ['山门值守', '渡口拾得一只旧储物袋，袋口缠着红线。失主来认一认。'],
  ['谷中传闻', '传功阁那位师兄今日得闲，石阶上倒坐满了人。'],
  ['百药园', '送来的白鹤芝，根须还留着泥。往后也照这个样子送。'],
  ['谷中传闻', '有人循着花香进山，绕了半日，又回到原先那道山梁上。'],
  ['山门值守', '昨日借走青叶法器的两位师弟，走时把腰牌落在渡口了。'],
  ['谷中传闻', '坊市里那支秃了尖的符笔，竟真有人肯拿灵石换。'],
]
const welcomes = [
  '名新弟子随舟抵达主殿，今日拜入黄枫谷。',
  '名弟子自山外归来，已在主殿前下舟。',
  '名同门捎回了山外的家书，已交给渡口值守的师兄。',
  '名弟子从坊市归来，替各房采买的物件已送到廊下。',
  '名轮值弟子已抵主殿。守了夜的几位，且回去歇歇。',
]

// Fast-forwarding at a pier skips stale notices. No wall clock runs while paused.
export function makeBulletins(random = Math.random) {
  const letters = trialSchedule(random)
  const count = newcomers.toLocaleString('zh-CN-u-nu-hanidec')
  let last = -1, next = 0, nextArrival = 0
  let previous: [string, string] | undefined, lastReport = -1
  const deck: [string, string][] = []
  return (time: number): [string, string] | undefined => {
    const from = last
    last = time
    const day = Math.floor(time / dayLength)
    const letter = day * dayLength + 6
    if (time >= letter && from < letter && letters.has(day)) {
      next = time + 25
      return ['七派传书', letters.get(day)!]
    }
    const trip = Math.floor(time / ferryPeriod)
    const arrival = trip * ferryPeriod + arrivalTime
    const nextLetter = time < letter ? letter : letter + dayLength
    if (nextLetter - time < 12 && letters.has(time < letter ? day : day + 1)) return
    if (trip >= nextArrival && time >= arrival && from < arrival && time - arrival < 5) {
      // The boat is a shuttle. Most trips carry ordinary traffic.
      nextArrival = trip + 4 + Math.floor(random() * 4)
      if (letters.has(day) && time - letter < 12) return
      next = time + 36 + random() * 24
      let report = lastReport < 0 ? 0 : 1 + Math.floor(random() * (welcomes.length - 1))
      if (report === lastReport) report = 1 + (report % (welcomes.length - 1))
      lastReport = report
      return ['接引堂', count + welcomes[report]]
    }
    if (time < next || (trip >= nextArrival && arrival > time && arrival - time < 18)) return
    next = time + 48 + random() * 37
    if (!deck.length) deck.push(...notices)
    let i = Math.floor(random() * deck.length)
    if (deck[i] === previous) i = (i + 1) % deck.length
    previous = deck.splice(i, 1)[0]
    return previous
  }
}
