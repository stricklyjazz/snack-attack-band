// The letters we practice first: the "home row"
export const HOME_ROW = ['f', 'j', 'd', 'k', 's', 'l', 'a']
export const LESSON_LENGTH = 10

export type PressResult = 'correct' | 'wrong' | 'ignored'

// Picks a random letter, never the same one twice in a row
export function pickNextLetter(
  letters: string[],
  current: string | null,
  random: () => number = Math.random,
): string {
  const choices = letters.filter((letter) => letter !== current)
  const pool = choices.length > 0 ? choices : letters
  return pool[Math.floor(random() * pool.length)]
}

// 3 stars for 0-1 wrong keys, 2 stars for 2-4, otherwise 1 star
export function starsFor(mistakes: number): number {
  if (mistakes <= 1) return 3
  if (mistakes <= 4) return 2
  return 1
}

export class Lesson {
  readonly total: number
  currentLetter: string
  correctCount = 0
  mistakeCount = 0

  private letters: string[]
  private random: () => number

  constructor(
    letters: string[] = HOME_ROW,
    total: number = LESSON_LENGTH,
    random: () => number = Math.random,
  ) {
    this.letters = letters
    this.total = total
    this.random = random
    this.currentLetter = pickNextLetter(letters, null, random)
  }

  get isComplete(): boolean {
    return this.correctCount >= this.total
  }

  get stars(): number {
    return starsFor(this.mistakeCount)
  }

  press(key: string): PressResult {
    // Ignore finished lessons and keys like Shift, Enter, or Space
          if (this.isComplete || key.length !== 1 || key === ' ') return 'ignored'

    if (key.toLowerCase() === this.currentLetter) {
      this.correctCount += 1
      if (!this.isComplete) {
        this.currentLetter = pickNextLetter(
          this.letters,
          this.currentLetter,
          this.random,
        )
      }
      return 'correct'
    }

    this.mistakeCount += 1
    return 'wrong'
  }
}