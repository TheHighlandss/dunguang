import type { Resident, Topic } from './disciples.ts'
import { type Vector4, Vector3 } from 'three'
import { ferryPeriod, legTime, stopTime } from '../ferry/ferry.ts'

// Lines alternate between two neighbours. The gardeners work out of earshot
// of one another, so each gets a separate set of short asides.
interface Group {
  topic: Topic
  actors: Resident[]
  center: Vector3
  used: Set<string[]>
  last?: string[]
}

const conversations: Record<Topic, string[][]> = {
  forge: [
    ['这回该轮到我的剑了吧？', '你那把昨儿就修好了。', '那怎么还没给我？', '师兄说，等你把上回的灵石结了。'],
    ['飞舟左舷那声响，你听见没？', '听见了。吴师兄一靠岸就把我拎上去了。'],
    ['先别收火，里头还有一炉。', '你不是说只炼三枚？', '碎了两枚。'],
  ],
  lesson: [
    ['你也来听这堂？', '上回听懂了，回去一试，没成。'],
    ['方才师伯说，行气到哪儿要停一停？', '你低头抄的那会儿，他给咱们比划过了。'],
    ['给我留个位子。', '还是后排？', '前排那位师兄，昨日又被叫上去了。'],
  ],
  well: [
    ['我的外衫呢？', '风一吹，挂隔壁檐上了。', '……难怪他一早来问我姓什么。'],
    ['谁在屋里摆了聚灵阵？', '我倒盼着有呢。那是井绳没收，夜里刮得响。'],
    ['明早替我去一趟百机堂成不成？', '又让我去催？你陪我把这两桶水提回去。'],
  ],
  pier: [
    ['上回在山门，谁的纸鹤绕着石碑飞了半日？', '秦禾的。师叔两个字，满山都是，叫它找哪一位？'],
    ['……上来时我可没往下看。', '瞧出来了。你攥的是我的袖子。', '弄皱了？我给你抻抻。'],
    ['娘给我缝的银子还在衣襟里。', '谷里用的是灵石。', '我知道。拆了，她那几针就没了。'],
    ['还能在家住一个月？早知我就……', '是让你在谷里认认路。你还想回家？'],
    ['那片青叶，咱们也能领一件？', '嗯。你那件若飞得快，咱俩换换。', '想得美。'],
    ['在家时，街坊们也叫我一声仙师。', '刚才那位，瞧着比你还小呢。', '那也得老老实实叫人家师叔。'],
    ['方才在舟上，你说你会种什么来着？', '麦子。怎么，仙家也吃麦子？'],
    ['我去问过了。新来的，石屋自己挑。', '靠山根那间给我留着。', '那间背阴。', '清静就好。'],
  ],
  hall: [
    ['这趟回去，家里还认得你么？', '我娘一眼就认得。', '那就好。', '倒是我，险些没认出她。'],
    ['这月的灵石，先匀我一块。', '上月你也是这句话。', '……那就连上月的，一并记着。'],
    ['他在太岳山里挑了三个月，才把洞府定下。', '换了我，筑基那天就搬出石屋。', '你那屋朝阳，走时记得先同我说。'],
    ['嘘，石阶上那位，还坐着呢？', '嗯。你我换了两回值，他连地方都没挪。'],
    ['方才那一式，你瞧清了？', '瞧清了。他袖口那块补丁，还是我缝的。'],
    ['再有两年，我就回乡一趟。', '上回你说，等到第十层。', '嗯。不等了。'],
    ['上回去血色禁地，咱们那排石屋就去了三个。', '回来几个？', '……你搬来之前，那间屋子空了两年。'],
  ],
  register: [
    ['于执事把竹简递过来，我只瞧见个「参」字。', '火云参？', '三百年的。手一哆嗦，我又递回去了。'],
    ['我把那一亩月梅草接下了。', '一季百斤，你算过没有？', '算过。', '人家要的是晒干了的。'],
    ['早知那天就该说，我家开过药铺。', '你不是只在柜上管账么？', '……于执事也问了这一句。'],
    ['吴师兄把那两句口诀，又给我讲了一遍。', '这回懂了？', '你别出声，容我背到石阶下头。'],
    ['这个月轮到我守夜。', '你上月不也守了？', '替人顶了三晚，换了半打符纸。'],
    ['方才那位怎么就能挑差事？', '人家认得满园子的药草。你呢？', '我认得药园的路。'],
  ],
  books: [
    ['岳麓殿那趟，花了几块？', '两块。头一个时辰，光找那卷竹简了。'],
    ['你替我记着，白鹤芝三钱，后头是……', '别瞧我。我记的是火候。'],
    ['十块灵石，才肯给我拓一份。', '所以你就这么一路背回来的？', '……糟了。你方才问我什么来着？'],
    ['坊市那人又把价钱往下让了一成。', '你上回不是说，那把剑有道暗纹？', '嗯。今日去看，连纹都磨没了。'],
    ['师兄，若是给你一颗筑基丹……', '别往下问了。去年我服过一颗。', '……师兄。', '走吧，快轮到咱们当值了。'],
    ['你还在找那张丹方？', '方子找着了。', '那还愁什么？', '第一味药，我就买不起。'],
  ],
  beds: [
    ['子夜花、黄球草……咦，这儿怎的多了一株？'],
    ['轻些。上回就是这么碰断的。'],
    ['这两畦谁都别动，老夫还等着收种呢。'],
    ['又把好好的望月草当杂草拔了。百机堂这回送来的人，唉……'],
  ],
  basket: [
    ['白鹤芝另包。可别又混到一处去了。'],
    ['三十七，三十八……方才数到哪儿了？'],
    ['师伯那本手记，偏偏这页叫药汁糊住了。'],
    ['这一篓交上去，这个月就算齐了。'],
  ],
}

const moments: Record<Topic, { docked?: string[], rain?: string[], night?: string[] }> = {
  forge: { rain: ['炉边那堆木炭盖好没有？', '早搬进去了。倒是你那双靴子，还搁外头呢。'] },
  lesson: { night: ['你还等师伯？', '不等了。借这儿的灯，把白天漏的两行补上。'] },
  well: { rain: ['还愣着做什么？快收衣裳！', '我手里这桶……你倒是接一下呀。'] },
  pier: {
    docked: ['慢些，船还在。', '我知道。我想站船头。'],
    rain: ['把包袱往里挪挪。', '衣裳湿了晾晾就是。', '你娘托我捎的信也在里头。'],
  },
  hall: {
    docked: ['枫帆靠岸了。穿灰衫的下来了么？', '你自己去接吧。都往那边瞧了几回了。'],
    night: ['往灯下站些。', '怎么？', '两年不见，叫我好好瞧瞧。'],
  },
  register: { rain: ['你那几篓月梅草还在外头？', '……坏了。'] },
  books: { night: ['还不回去？', '屋里那位在冲关。我再坐会儿。'] },
  beds: { rain: ['水漫上来了……得把这条沟再挖深些。'] },
  basket: { night: ['再摘两株，就收灯。'] },
}

function choose(group: Group, time: number, sky: Vector4, random: () => number) {
  const { topic, used } = group
  const t = time % ferryPeriod
  const docked = (topic === 'pier' && t < stopTime) ||
    (topic === 'hall' && t >= legTime && t < legTime + stopTime)
  const special = moments[topic]
  const local = (docked && special.docked) || (sky.w > 0.65 && special.rain) || (sky.z > 0.7 && special.night)
  const options = conversations[topic]
  if (options.every((lines) => used.has(lines))) used.clear()
  const available = options.filter((lines) => !used.has(lines) && lines !== group.last)
  const lines = local && !used.has(local) && local !== group.last
    ? local : available[Math.floor(random() * available.length)]
  used.add(lines)
  group.last = lines
  return lines
}

export function makeDialogue(residents: Resident[], random = Math.random) {
  const groups = new Map<Topic, Group>()
  for (const actor of residents) {
    const topic = actor.topic
    if (!topic) continue
    if (!groups.has(topic)) groups.set(topic, { topic, actors: [], center: new Vector3(), used: new Set() })
    const group = groups.get(topic)!
    group.actors.push(actor)
    group.center.add(actor.sample(0, new Vector3()))
  }
  for (const group of groups.values()) group.center.divideScalar(group.actors.length)

  let current: Group | null, lines: string[] | null, index: number, start: number
  const speaker = { actor: null as Resident | null, text: '', emphasis: 0 }
  return (time: number, listener: Vector3 | null, sky: Vector4) => {
    // Give the current speakers a little room before handing off to another pair.
    if (!listener || (current && current.center.distanceToSquared(listener) > 81)) current = null
    if (!listener) return
    if (!current) {
      let nearest = 49
      for (const group of groups.values()) {
        const distance = group.center.distanceToSquared(listener)
        if (distance >= nearest) continue
        nearest = distance
        current = group
      }
      if (!current) return
      start = time + 0.35 + random() * 0.6
      lines = null
    }
    if (time < start) return
    if (!lines) {
      lines = choose(current, time, sky, random)
      index = 0
    }
    const elapsed = time - start
    const length = 1.6 + lines[index].length * 0.14
    if (elapsed >= length) {
      index++
      if (index === lines.length || elapsed - length > 2) {
        lines = null
        start = time + 19 + random() * 21
      } else {
        start = time + 0.32 + random() * 0.53
      }
      return
    }
    speaker.actor = current.actors[index % current.actors.length]
    speaker.text = lines[index]
    speaker.emphasis = Math.sin(Math.PI * Math.min(elapsed / 1.65, 1))
    return speaker
  }
}
