let _ctx: AudioContext | null = null
let _bgmFrame: HTMLIFrameElement | null = null

/** 사다리 시작 시 YouTube BGM 재생 (iframe autoplay) */
export function startBGM() {
  if (typeof window === 'undefined') return
  stopBGM()
  const iframe = document.createElement('iframe')
  iframe.setAttribute('src', 'https://www.youtube.com/embed/tETK474k3PU?autoplay=1&loop=1&playlist=tETK474k3PU')
  iframe.setAttribute('allow', 'autoplay')
  iframe.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;border:0;'
  document.body.appendChild(iframe)
  _bgmFrame = iframe
}

/** BGM 정지 */
export function stopBGM() {
  if (_bgmFrame) {
    _bgmFrame.src = ''
    _bgmFrame.remove()
    _bgmFrame = null
  }
}

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  try {
    if (!_ctx) {
      _ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
    }
    if (_ctx.state === 'suspended') _ctx.resume()
    return _ctx
  } catch {
    return null
  }
}

/** 사용자 인터랙션 발생 시 호출해 AudioContext를 활성화 */
export function resumeAudio() {
  getCtx()
}

/** 사다리 한 칸 이동음 — 세로/가로 구분 */
export function playStep(isHorizontal = false) {
  const c = getCtx()
  if (!c) return
  try {
    const osc = c.createOscillator()
    const g = c.createGain()
    osc.connect(g)
    g.connect(c.destination)
    osc.type = 'sine'
    osc.frequency.value = isHorizontal ? 900 : 480
    g.gain.setValueAtTime(0.055, c.currentTime)
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.07)
    osc.start(c.currentTime)
    osc.stop(c.currentTime + 0.07)
  } catch { /* 브라우저 정책으로 막히면 무음 처리 */ }
}

/** 모든 경로 완료 팡파레 */
export function playFanfare() {
  const c = getCtx()
  if (!c) return
  try {
    const notes = [523, 659, 784, 1047] // C5 E5 G5 C6
    notes.forEach((freq, i) => {
      const osc = c.createOscillator()
      const g = c.createGain()
      osc.connect(g)
      g.connect(c.destination)
      osc.type = 'triangle'
      osc.frequency.value = freq
      const t = c.currentTime + i * 0.14
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(0.18, t + 0.05)
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.55)
      osc.start(t)
      osc.stop(t + 0.55)
    })
  } catch {}
}

/** 참여자 한 명 경로 완료 짧은 핑 */
export function playPing() {
  const c = getCtx()
  if (!c) return
  try {
    const osc = c.createOscillator()
    const g = c.createGain()
    osc.connect(g)
    g.connect(c.destination)
    osc.type = 'sine'
    osc.frequency.value = 1200
    g.gain.setValueAtTime(0.12, c.currentTime)
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.25)
    osc.start(c.currentTime)
    osc.stop(c.currentTime + 0.25)
  } catch {}
}
