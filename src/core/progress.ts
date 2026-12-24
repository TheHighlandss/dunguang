import type { Tales } from '../story/tales.ts'

// These keys and the '1' discovery flag are also used by the original offline build.
const storyKey = 'dunguang:tales'
const gladeKey = 'dunguang:glade'

export function loadTales(): unknown {
  try {
    const raw = localStorage.getItem(storyKey)
    return raw === null ? undefined : JSON.parse(raw)
  } catch {
    // Storage may be unavailable on file://. Tales validates individual fields.
    return undefined
  }
}

export function hasFoundGlade() {
  try {
    return localStorage.getItem(gladeKey) === '1'
  } catch {
    return false
  }
}

export function saveTales(snapshot: ReturnType<Tales['snapshot']>) {
  try {
    localStorage.setItem(storyKey, JSON.stringify(snapshot))
    return true
  } catch {
    return false
  }
}

export function markGladeFound() {
  try {
    localStorage.setItem(gladeKey, '1')
    return true
  } catch {
    return false
  }
}
