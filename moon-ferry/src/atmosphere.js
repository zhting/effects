export function createAtmosphere(canvas) {
  const context = canvas.getContext('2d')
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const specks = Array.from({ length: 23 }, (_, index) => ({
    x: (index * .379 + .13) % 1,
    y: .27 + ((index * .257) % .65),
    pulse: index * 2.33,
    size: .55 + (index % 4) * .31,
  }))
  let width = 0
  let height = 0
  let light = 'moon'
  let frame = 0

  function draw(now) {
    frame = 0
    if (!context || !width || !height || document.hidden) return
    const time = motion.matches ? 0 : now / 1000
    context.clearRect(0, 0, width, height)
    const gold = light === 'mist' ? '191,224,224' : '255,218,153'

    for (let i = 0; i < 12; i++) {
      const depth = i / 11
      const y = height * (.724 + depth * .19)
      const offset = Math.sin(time * .8 + i * 1.8) * (8 + i)
      const center = width * (.49 + Math.sin(i * 2.9) * depth * .11) + offset
      const length = width * (.019 + depth * .09) * (.75 + .25 * Math.sin(time + i))
      const tonal = context.createLinearGradient(center - length, y, center + length, y)
      tonal.addColorStop(0, 'transparent')
      tonal.addColorStop(.5, 'rgba(' + gold + ',' + (.17 - .072 * depth) + ')')
      tonal.addColorStop(1, 'transparent')
      context.strokeStyle = tonal
      context.lineWidth = .65 + depth * .6
      context.beginPath()
      context.moveTo(center - length, y)
      context.quadraticCurveTo(center, y + 1.7, center + length, y)
      context.stroke()
    }
    for (const speck of specks) {
      const drift = (speck.x + time * .008) % 1
      const y = (speck.y + Math.sin(time * .44 + speck.pulse) * .022) * height
      const alpha = .13 + .46 * (1 + Math.sin(time * .94 + speck.pulse)) / 2
      context.fillStyle = 'rgba(' + gold + ',' + alpha + ')'
      context.beginPath()
      context.arc(drift * width, y, speck.size, 0, Math.PI * 2)
      context.fill()
    }
    if (!motion.matches) frame = requestAnimationFrame(draw)
  }

  function refresh() {
    cancelAnimationFrame(frame)
    draw(performance.now())
  }

  document.addEventListener('visibilitychange', refresh)
  motion.addEventListener('change', refresh)
  return {
    resize(nextWidth, nextHeight, dpr) {
      width = nextWidth
      height = nextHeight
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      context?.setTransform(dpr, 0, 0, dpr, 0, 0)
      refresh()
    },
    setLight(mode) {
      light = mode
      refresh()
    },
  }
}

export function createSoundscape() {
  let audio
  let master
  let on = false

  function initialize() {
    audio = new AudioContext()
    master = audio.createGain()
    master.gain.value = 0
    master.connect(audio.destination)

    const noise = audio.createBuffer(1, audio.sampleRate * 3, audio.sampleRate)
    const samples = noise.getChannelData(0)
    let previous = 0
    for (let i = 0; i < samples.length; i++) {
      previous = (previous + .02 * (Math.random() * 2 - 1)) / 1.02
      samples[i] = previous * 3
    }
    const breeze = audio.createBufferSource()
    const lowpass = audio.createBiquadFilter()
    const amplitude = audio.createGain()
    breeze.buffer = noise
    breeze.loop = true
    lowpass.type = 'lowpass'
    lowpass.frequency.value = 450
    amplitude.gain.value = .35
    breeze.connect(lowpass).connect(amplitude).connect(master)
    breeze.start()
  }

  return {
    async toggle() {
      if (!audio) initialize()
      await audio.resume()
      on = !on
      master.gain.setTargetAtTime(on ? .44 : 0, audio.currentTime, .08)
      return on
    },
  }
}
