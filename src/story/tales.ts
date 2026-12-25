import type { Flight } from '../flight/flight.ts'
import { type Vector4, Vector3 } from 'three'
import { ancientTree, assembly, cliff, deckHeight, falls, flowerPatch, glade, ground, herbs, mainHall, meadow, nearBridge } from '../world/valley.ts'
import { type Resident, type Topic, apprenticePost } from '../npc/disciples.ts'
import { ferryStop } from '../ferry/ferry.ts'
import { abode, furnace, herb, kiln, nursery, pool } from '../world/sky-crags.ts'

type ChapterId = 'letter' | 'record' | 'exam' | 'choice' | 'garden' | 'lecture'
export interface Conversation {
  speaker: string
  pages: string[]
  answers?: string[]
  confirm?: string
  next?: ChapterId
  casual?: boolean
}

interface Chapter extends Conversation {
  hint: string
  action?: string
  topic?: Topic
}

export type TalkTarget = Resident | { point: Vector3 } | null | undefined

// Only a finished exchange advances the story. Closing a page leaves the
// conversation available, including the herb test and the final decision.
export const chapters: Record<ChapterId, Chapter> = {
  letter: {
    speaker: '秦禾的传书', action: '拆开纸鹤', hint: '山门石碑旁，有只纸鹤迟迟不走。',
    pages: [
      '师叔，我想进岳麓殿瞧一眼丹方。替马师伯白看一年药圃，他就肯作保。这买卖，做得么？',
      '我爹说，地里的活儿我闭着眼也会。可那是麦子啊。\n议事殿石阶下的程砚翻过旧卷，一听我要去管园，连连摆手。您替我问问，他到底瞧见了什么？',
    ],
    next: 'record', confirm: '替他问问',
  },
  record: {
    speaker: '程砚', topic: 'register', hint: '去议事殿石阶下，找程砚打听管园的旧卷。',
    pages: [
      '我哪是拦他！您看这三卷，头一个说山雾重，第二个怨虫多。最后这位倒老实，认了四个字，浇水太勤。',
      '秦禾就看见「一年」两个字。进了岳麓殿，看一个时辰还得一块灵石，拓一份得十块。他攒了多少？',
      '咦，卷里还夹着张叶子。背面泛银，旁边画了弯月。\n这是马师伯考人的老花样。您拿去百药园，问问他还认不认得。',
    ],
    next: 'exam', confirm: '收起夹叶',
  },
  exam: {
    speaker: '马师兄', topic: 'beds', hint: '把银背的叶子带去百药园。过了木门，马师兄就在右手边。',
    pages: [
      '那张叶子还在？我年轻时夹进去的。那会儿一见苗打蔫，就舀水浇。赔了三块灵石，才学会蹲下来摸摸土。',
      '怎么，你也替秦禾来讨答案？好，你先认给我听。叶背银白，月一上来，叶子就慢慢舒开……',
    ],
    answers: ['子夜花', '望月草', '黄球草'],
  },
  choice: {
    speaker: '秦禾', hint: '到黄枫主殿前的广场，找等在石阶右边的秦禾。',
    pages: [
      '师叔，马师伯把旧手记借我了。第一页上，居然写着「浇水太勤」。您说程砚见的最后那卷，是不是……',
      '我攒了两块灵石。若守园，就用它们进藏室看两个时辰。若先去传功阁听课，还能跟程砚合买些符纸。\n您刚入门时，怎么舍得拿一年去赌的？',
    ],
    answers: ['守园。先把这一味种活。', '先听课。手记留着慢慢读。'],
  },
  garden: {
    speaker: '秦禾', hint: '秦禾接下了差事。回百药园，看看他种活了什么。',
    pages: ['嘘，师叔您瞧，叶子底下有个小芽。\n我足足蹲了一炷香，忍着没给它浇水。'],
    confirm: '替他扶正药锄',
  },
  lecture: {
    speaker: '秦禾', hint: '秦禾去听课了。去议事殿石阶上，听听他学会了什么。',
    pages: ['头一堂学的是御风诀。我回来时一步跨过了五级石阶。\n程砚？他还在下边替我捡鞋呢。'],
    confirm: '忍住笑意',
  },
}

export const chenGift = {
  speaker: '陈师姐',
  pages: [
    '韩师弟，脚下留神。你再往前一步，我等了半个时辰的那滴花露，可就落到你靴子上了。',
    '好了，总算凑够一瓶。咦，你袖口怎么还破着？上回在坊市见你，你就说回去缝。忙着炼丹，给忘了吧？',
    '这件青衫，和我身上这件是同一匹料子裁的。试试，袖子我特意放宽了些，免得你掐诀时又绷坏了。',
    '哎，你摸储物袋做什么，谁跟你讨灵石了？下回路过百药园，替我捎两包花种来，就算扯平了。',
  ],
  confirm: '谢过师姐，换上青衫',
}

const answers = [
  '子夜花开在夜里，你再瞧瞧，这张叶子背后画的是什么？',
  '望月草。认得就好。小禾早认出来了，问我能不能先借手记，再定这一年。倒比我当年机灵。\n替我把这册子捎给他吧。他在主殿前接人。',
  '黄球草的根圆得像颗小珠子。这一株，得仰头瞧天上的那一轮。',
]
const endings = [
  '那我去守园。等这株草结了籽，头一包给您。\n这只青翅鹤也送您。它认路，往后您一御剑，它就跟得上。',
  '我这就找程砚去！省下的两块灵石，先分他一块。\n这只朱翅鹤给您。飞得再快也不用等它，它最爱追人。',
]

export const secrets = {
  bridge: ['桥下闻铃', '索桥上没挂铃。贴着水面穿过去，倒听见了三声。', '两座楼阁之间，索桥底下可容一剑。'],
  bow: ['纸鹤还乡', '三只纸鹤从船头飞起，最小的一只，翅膀是拿旧家书折的。', '掌舟人说，开船后，去船头站一站。'],
  spring: ['金鳞逆水', '潭里那尾金鱼跃了三回。最后一回，差点衔走我的剑穗。', '西山飞瀑下，贴近深潭，瞧瞧水里。'],
  moon: ['叶背藏月', '药畦里先亮起一线银白，过了半晌，月亮才从墙头露出来。', '入夜后，到百药园的田埂间走走。'],
  tree: ['花间旧痕', '树根下有一小圈浅痕，恰好放得下一只玉瓶。旁边的草叶上，还凝着几滴花露。', '北岭的风里，偶尔有一缕极淡的菊香。'],
  dew: ['灵眼之泉', '泉边一串湿爪印。那只双瞳鼠又溜回来了？带瓶泉水，去传功堂东北那座最高的悬峰试试。', '从古木涧往东北飞。青山半腰有片林间空地，几面小旗掩在松枝后头。'],
  ashes: ['炉底残笺', '炉盖下压着半张丹方。药名早叫火燎没了，只剩一行小字，山巅紫萼，得泉而开。', '传功堂东北有几座悬峰。最东边那座的断垣里，似乎还有一点炉火。'],
  orchid: ['隔年花', '一滴水落下去，花竟开了。拨开去年枯掉的叶子，根旁还藏着一株小的。', '最高处的石圃里，一株灵草枯了许久。寻些灵泉来试试。'],
}

export type Secret = keyof typeof secrets

export const summitActions = { dew: '取一瓶灵泉', ashes: '查看丹炉', orchid: '浇灌灵草' }

export function summitAction(flight: Flight, found: ReadonlySet<Secret>) {
  const visit = flight.visit
  if (visit?.phase !== 'walking') return
  const { x, z } = visit.point
  const site = visit.court.site
  if (site === abode && !found.has('dew') && Math.hypot((x - pool.x) / pool.rx, (z - pool.z) / pool.rz) < 3.35)
    return 'dew'
  if (site === kiln && !found.has('ashes') && Math.hypot(x, z - furnace.z) < 4) return 'ashes'
  if (site === nursery && found.has('dew') && !found.has('orchid') && Math.hypot(x, z - herb.z) < 4.3) return 'orchid'
}

export function findSecret(flight: Flight, sky: Vector4): Secret | undefined {
  const { visit, position: p } = flight
  if (flight.airborne) {
    if (nearBridge(p.x, p.z) && p.y < deckHeight(p.x) - 2) return 'bridge'
    if (p.y < 19 && Math.hypot(p.x - falls.x - 70, p.z - falls.z) < 61) return 'spring'
  }
  if (visit?.phase !== 'walking') return
  if (visit.onDeck && visit.point.x > 15 && !ferryStop(flight.time)) return 'bow'
  const site = visit.court.site
  if (site === herbs && sky.z > 0.65 && visit.point.z < 9) return 'moon'
  if (site === glade && Math.hypot(p.x - ancientTree.x, p.z - ancientTree.z) < 15) return 'tree'
}

export class Tales {
  readonly keeper: Resident
  readonly keeperPoint: Vector3
  readonly apprentice: Resident
  readonly residents: Resident[]
  readonly found: Set<Secret>
  readonly chen: { point: Vector3 }
  readonly anchor: Vector3
  companion: boolean
  robe: boolean
  stage: ChapterId
  revisited: boolean
  actor: Resident | null | undefined

  constructor(residents: Resident[], data: unknown = {}) {
    const saved: Partial<Record<keyof ReturnType<Tales['snapshot']>, unknown>> =
      data && typeof data === 'object' ? data : {}
    const apprentice = residents.find((actor) => actor.apprentice)
    if (!apprentice) throw new Error('未找到支线弟子秦禾')
    this.apprentice = apprentice
    const keeper = residents.find(actor => actor.topic === 'beds')
    if (!keeper) throw new Error('未找到百药园的马师兄')
    this.keeper = keeper
    this.keeperPoint = keeper.sample(0, new Vector3())
    this.residents = residents
    this.found = new Set((Object.keys(secrets) as Secret[]).filter((id) => Array.isArray(saved.found) && saved.found.includes(id)))
    this.companion = saved.companion !== false
    this.robe = saved.robe === true
    const { x, z } = flowerPatch
    this.chen = { point: new Vector3(x, ground(x, z), z) }
    this.stage = typeof saved.stage === 'string' && Object.hasOwn(chapters, saved.stage) ? saved.stage as ChapterId : 'letter'
    this.revisited = this.finished && saved.revisited === true
    this.anchor = new Vector3()
    this.setTarget()
  }
  get finished() {
    return this.stage === 'garden' || this.stage === 'lecture'
  }
  get chapter() {
    return chapters[this.stage]
  }
  get moving() {
    return this.finished && this.apprentice.site === mainHall
  }
  get destination() {
    if (this.moving) return this.stage === 'garden' ? herbs : assembly
    return this.actor?.site
  }
  get hint() {
    if (!this.revisited) return this.chapter.hint
    return this.stage === 'garden' ? '秦禾留在了百药园，青翅鹤认你为主。' : '秦禾跟着程砚听课，朱翅鹤认你为主。'
  }
  snapshot() {
    return { stage: this.stage, found: [...this.found], companion: this.companion, revisited: this.revisited, robe: this.robe }
  }
  setTarget() {
    if (this.finished) Object.assign(this.apprentice, apprenticePost(this.stage))
    this.actor = this.chapter.topic
      ? this.residents.find((actor) => actor.topic === this.chapter.topic)
      : this.stage === 'letter' ? null : this.apprentice
    if (this.actor) this.actor.sample(0, this.anchor)
    else this.anchor.set(cliff.x + 1.67, cliff.y, cliff.z + 5.35)
  }
  nearChen(flight: Flight) {
    return !this.robe && flight.visit?.phase === 'walking' && flight.visit.court.site === glade &&
      flight.position.distanceToSquared(this.chen.point) <= 9 ** 2
  }
  nearKeeper(flight: Flight) {
    if (flight.visit?.phase !== 'walking' || flight.visit.court.site !== herbs) return false
    const d = flight.position.distanceToSquared(this.keeperPoint)
    return d <= 9 ** 2 && (this.actor !== this.apprentice || !this.nearby(flight) ||
      d < flight.position.distanceToSquared(this.anchor))
  }
  gardenTalk(sky: Vector4, time: number): Conversation {
    if (this.stage === 'exam') return this.chapter
    const lines = [
      '韩师弟？哼，这回倒知道在门口收剑了。上回你从这儿掠过去，我那一匾才晒干的种子，捡了足足半日。',
      '当年百机堂领你来，我还嫌你年纪小。如今换了人看园子，倒常想起你那三年。你是怎么把那几株月梅草养得那样好的？',
      '要问丹方，改日再来。……哎，等等。灶上那壶水正好滚了，你去屋檐下拿两个碗来。',
    ]
    const line = sky.w > .45 ? '下了这半日雨，潭里都快满了。韩师弟，搭把手，把下头那条水沟里的枫叶捞一捞。'
      : sky.z > .5 ? '别点灯。低头，从这边看过去。瞧见叶背那一层银光了么？这东西比我那只更漏还准。'
      : this.stage === 'garden' ? '秦禾那小子，天没亮就来摸一遍土。前几日我说他手太勤，如今只敢蹲着瞧了。'
      : this.stage === 'choice' ? '手记送到了没有？那上头有好几张丹方，可别叫那小子拿去垫了药篓。'
      : this.robe ? '这身青衫倒眼熟。来替人讨花种的吧？先说好，只许拿花种，药苗可动不得。'
      : lines[Math.floor(time/32) % lines.length]
    return {speaker:'马师兄', pages:[line], confirm:'告辞', casual:true}
  }
  nearby(flight: Flight) {
    if (this.moving) return false
    if (this.stage === 'letter' && flight.launch) return !flight.launch.requested && !flight.launch.elapsed
    const visit = flight.visit
    return visit?.phase === 'walking' && visit.court.site === (this.actor?.site ?? meadow) &&
      flight.position.distanceToSquared(this.anchor) <= 9 ** 2
  }
  // Keep the apprentice on the plaza until the player has actually left it.
  update(flight: Flight) {
    if (this.moving && flight.position.distanceToSquared(this.anchor) > 95 ** 2)
      this.setTarget()
  }
  answer(i: number): { text: string, next: ChapterId | null } {
    if (this.stage === 'exam') return { text: answers[i], next: i === 1 ? 'choice' : null }
    return { text: endings[i], next: i === 0 ? 'garden' : 'lecture' }
  }
  complete(next?: ChapterId) {
    if (this.finished) this.revisited = true
    else {
      if (!next) throw new Error('缺少下一段剧情')
      this.stage = next
      if (!this.finished) this.setTarget()
    }
  }
}
