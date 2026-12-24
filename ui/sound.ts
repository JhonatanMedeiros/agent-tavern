/** Short tones made in the browser, so there are no sound files to ship. */
const TUNES = { coin: [988, 1319], victory: [523, 659, 784], level: [523, 659, 784, 1047, 1319], help: [440, 330] }

let context: AudioContext | undefined

export function play(tune: keyof typeof TUNES) {
  context ??= new AudioContext()
  // Browsers hold audio until the person has clicked; then this wakes it.
  void context.resume()
  TUNES[tune].forEach((frequency, i) => {
    const start = context!.currentTime + i * 0.09
    const tone = context!.createOscillator()
    const volume = context!.createGain()
    tone.type = 'triangle'
    tone.frequency.value = frequency
    volume.gain.setValueAtTime(0.08, start)
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.18)
    tone.connect(volume).connect(context!.destination)
    tone.start(start)
    tone.stop(start + 0.2)
  })
}
