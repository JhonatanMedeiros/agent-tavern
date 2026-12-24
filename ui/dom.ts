export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  node.className = className
  node.textContent = text
  return node
}

const WALK_MS = 2_400

/** The standing picture plus its walking strip; only one of the two shows at a time. */
export function walker(host: HTMLElement) {
  const still = el('img', 'still')
  still.alt = ''
  const legs = el('span', 'legs')
  const strip = el('img')
  strip.alt = ''
  legs.append(strip)
  host.append(still, legs)
  let timer: number | undefined
  return {
    dress(heroClass: string) {
      const src = `../assets/${heroClass}.webp`
      if (still.getAttribute('src') === src) return
      still.src = src
      strip.src = `../assets/walk-${heroClass}.webp`
    },
    /** Moves to a new spot, walking there if it was already standing somewhere. */
    go(x: number, y: number) {
      const left = `${x}%`
      const top = `${y}%`
      if (host.style.left === left && host.style.top === top) return
      if (host.style.left) {
        // The art faces left.
        host.classList.toggle('flip', x > parseFloat(host.style.left))
        host.classList.add('walk')
        clearTimeout(timer)
        timer = window.setTimeout(() => host.classList.remove('walk'), WALK_MS)
      }
      host.style.left = left
      host.style.top = top
    }
  }
}
