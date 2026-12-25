import type { GameChannel, FolioPage } from '../core/channel.ts'
import { type Tales, type Conversation, type Secret, chenGift, secrets } from './tales.ts'

// The story owns the current question. Vue receives only printable pages, and
// both a keyboard selection and a tapped reply use the same option index.
export function makeFolio(
  tales: Tales, close: (advanced?: boolean) => void,
  save: (change: 'robe' | 'chapter' | 'companion') => void, emit: GameChannel['emit'],
  coarse: boolean
) {
  let chapter: Conversation, page: number
  let answer: ReturnType<Tales['answer']> | null, current: FolioPage | null = null

  function show(value: FolioPage | null) {
    current = value
    emit({ type: 'folio', page: value })
  }

  function book() {
    const entries = []
    if (tales.robe) {
      entries.push({
        known: true, title: '花间赠衣',
        text: '陈师姐御剑走了。临走还叮嘱我，袖子若再破了，别又拖上半年。',
      })
    }
    for (const [id, [title, line, clue]] of Object.entries(secrets)) {
      const known = tales.found.has(id as Secret)
      entries.push({ known, title: known ? title : '耳闻', text: known ? line : clue })
    }
    const choices = ['合上手记']
    if (tales.finished) choices.unshift(tales.companion ? '收起纸鹤' : '放出纸鹤')
    show({
      kind: 'book',
      title: tales.finished ? '一年之约　·　已了' : '一年之约',
      passage: tales.hint,
      entries,
      choices,
      help: '奇遇　' + tales.found.size + ' / ' + Object.keys(secrets).length +
        (tales.destination && !tales.revisited ? '　·　舆图上金圈所示为此行去处' : ''),
    })
  }

  function talk() {
    const { pages, speaker, answers, confirm } = chapter
    let choices
    if (answer?.next === null) choices = ['再辨一回']
    else if (page < pages.length - 1) choices = ['继续']
    else if (answers && !answer) choices = answers.map((label, i) => coarse ? label : (i + 1) + '　' + label)
    else choices = [confirm || (tales.stage === 'exam' ? '接过手记' : '收下纸鹤')]
    show({
      kind: chapter === chenGift ? 'flowers' : chapter.casual ? 'garden' : 'talk',
      title: speaker,
      passage: answer ? answer.text : pages[page],
      entries: [],
      choices,
      help: coarse ? '' : choices.length === 1 ? 'J 继续　·　Esc 暂别' : '按数字键选择　·　Esc 暂别',
    })
  }

  function open(journal: boolean, conversation: Conversation = tales.chapter) {
    chapter = conversation
    page = 0
    answer = null
    if (journal) book()
    else talk()
  }
  function dismiss(advanced = false) {
    if (!current) return
    show(null)
    close(advanced)
  }
  function reply(index: number) {
    if (!current || !Number.isInteger(index) || index < 0 || index >= current.choices.length) return
    if (current.kind === 'book') {
      if (!tales.finished || index !== 0) return dismiss()
      tales.companion = !tales.companion
      save('companion')
      return book()
    }
    if (answer?.next === null) answer = null
    else if (page < chapter.pages.length - 1) page++
    else if (chapter.answers && !answer) answer = tales.answer(index)
    else {
      if (chapter.casual) return dismiss()
      if (chapter === chenGift) tales.robe = true
      else tales.complete(answer?.next ?? chapter.next)
      save(chapter === chenGift ? 'robe' : 'chapter')
      return dismiss(true)
    }
    talk()
  }
  function key(code: string) {
    if (!current) return
    if (code === 'Escape' || code === 'KeyP') return dismiss()
    if (current.kind === 'book') {
      if (code === 'KeyJ') dismiss()
      return
    }
    if (['KeyJ', 'Space', 'Enter'].includes(code) && current.choices.length === 1) reply(0)
    else if (['Digit1', 'Digit2', 'Digit3'].includes(code) && current.choices.length > 1)
      reply(Number(code.at(-1)) - 1)
  }
  return { open, key, reply, dismiss, get isOpen() { return !!current } }
}
