import { secrets } from './tales.js'

const $ = (id) => document.getElementById(id)

export function makeFolio(tales, close, save) {
  const panel = $('folio')
  const replies = $('replies')
  const coarse = matchMedia('(pointer:coarse)').matches
  let page, answer
  function option(label, onClick, multiple = false) {
    const button = document.createElement('button')
    const index = replies.childElementCount + 1
    button.textContent = (multiple && !coarse ? index + '　' : '') + label
    button.onclick = onClick
    replies.append(button)
  }
  function book() {
    $('chapterTitle').textContent = '黄枫谷　·　游历手记'
    $('folioTitle').textContent = tales.finished ? '一年之约　·　已了' : '一年之约'
    $('passageText').textContent = tales.hint
    const entries = $('entries')
    entries.replaceChildren()
    const seen = tales.found
    for (const [id, [title, line, clue]] of Object.entries(secrets)) {
      const li = document.createElement('li')
      const name = document.createElement('b')
      const known = seen.has(id)
      name.textContent = known ? title : '耳闻'
      li.classList.toggle('rumor', !known)
      li.append(name, known ? line : clue)
      entries.append(li)
    }
    replies.replaceChildren()
    if (tales.finished) option(tales.companion ? '收起纸鹤' : '放出纸鹤', () => {
      tales.companion = !tales.companion
      save()
      book()
    })
    option('合上手记', () => close())
    $('folioHelp').textContent = '奇遇　' + seen.size + ' / ' + Object.keys(secrets).length +
      (tales.destination && !tales.revisited ? '　·　舆图上金圈所示为此行去处' : '')
  }
  function talk() {
    const { pages, speaker, answers, confirm, next } = tales.chapter
    $('chapterTitle').textContent = '谷中轶事　·　一年之约'
    $('folioTitle').textContent = speaker
    $('passageText').textContent = answer ? answer.text : pages[page]
    replies.replaceChildren()
    if (answer?.next === null) {
      option('再辨一回', () => { answer = null; talk() })
    } else if (page < pages.length - 1) {
      option('继续', () => { page++; talk() })
    } else if (answers && !answer) {
      answers.forEach((label, i) => option(label, () => { answer = tales.answer(i); talk() }, true))
    } else {
      option(confirm || (tales.stage === 'exam' ? '接过手记' : '收下纸鹤'), () => {
        tales.complete(answer?.next ?? next)
        save()
        close(true)
      })
    }
    $('folioHelp').textContent = coarse ? '' : replies.childElementCount === 1
      ? 'J 继续　·　Esc 暂别' : '按数字键选择　·　Esc 暂别'
  }
  function open(journal) {
    panel.hidden = false
    panel.classList.toggle('book', journal)
    $('entries').hidden = !journal
    page = 0
    answer = null
    if (journal) book()
    else talk()
    panel.querySelector('article').scrollTop = 0
    panel.focus({ preventScroll: true })
  }
  $('putAway').onclick = () => close()
  function key(code) {
    if (code === 'Escape' || code === 'KeyP') return close()
    if (panel.classList.contains('book')) {
      if (code === 'KeyJ') close()
      return
    }
    if (['KeyJ', 'Space', 'Enter'].includes(code) && replies.childElementCount === 1)
      replies.firstElementChild.click()
    else if (['Digit1', 'Digit2', 'Digit3'].includes(code) && replies.childElementCount > 1)
      replies.children[Number(code.at(-1)) - 1]?.click()
  }
  return { open, key }
}
