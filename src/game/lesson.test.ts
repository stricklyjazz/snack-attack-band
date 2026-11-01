import { describe, expect, it } from 'vitest'
import { HOME_ROW, Lesson, pickNextLetter, starsFor } from './lesson'

describe('pickNextLetter', () => {
  it('never repeats the current letter', () => {
    for (let i = 0; i < 100; i++) {
      expect(pickNextLetter(HOME_ROW, 'f')).not.toBe('f')
    }
  })

  it('chooses among the remaining letters using the random value', () => {
    expect(pickNextLetter(['a', 'b', 'c'], 'a', () => 0)).toBe('b')
    expect(pickNextLetter(['a', 'b', 'c'], 'a', () => 0.99)).toBe('c')
  })

  it('still works when only one letter is available', () => {
    expect(pickNextLetter(['a'], 'a')).toBe('a')
  })
})

describe('starsFor', () => {
  it('gives 3 stars for 0 or 1 mistakes', () => {
    expect(starsFor(0)).toBe(3)
    expect(starsFor(1)).toBe(3)
  })

  it('gives 2 stars for 2 to 4 mistakes', () => {
    expect(starsFor(2)).toBe(2)
    expect(starsFor(4)).toBe(2)
  })

  it('gives 1 star for 5 or more mistakes', () => {
    expect(starsFor(5)).toBe(1)
    expect(starsFor(20)).toBe(1)
  })
})

describe('Lesson', () => {
  it('starts with a letter from the list', () => {
    const lesson = new Lesson(['a', 'b'], 3, () => 0)
    expect(['a', 'b']).toContain(lesson.currentLetter)
  })

  it('moves to a new letter after a correct key', () => {
    const lesson = new Lesson(['a', 'b'], 3, () => 0)
    expect(lesson.currentLetter).toBe('a')
    expect(lesson.press('a')).toBe('correct')
    expect(lesson.correctCount).toBe(1)
    expect(lesson.currentLetter).toBe('b')
  })

  it('accepts capital letters too', () => {
    const lesson = new Lesson(['a', 'b'], 3, () => 0)
    expect(lesson.press('A')).toBe('correct')
  })

  it('counts a wrong key as a mistake and keeps the same letter', () => {
    const lesson = new Lesson(['a', 'b'], 3, () => 0)
    expect(lesson.press('z')).toBe('wrong')
    expect(lesson.mistakeCount).toBe(1)
    expect(lesson.correctCount).toBe(0)
    expect(lesson.currentLetter).toBe('a')
  })

  it('ignores Shift, Enter, and Space', () => {
    const lesson = new Lesson(['a', 'b'], 3, () => 0)
    expect(lesson.press('Shift')).toBe('ignored')
    expect(lesson.press('Enter')).toBe('ignored')
    expect(lesson.press(' ')).toBe('ignored')
    expect(lesson.mistakeCount).toBe(0)
  })

  it('finishes after the right number of letters and awards stars', () => {
    const lesson = new Lesson(['a', 'b'], 2, () => 0)
    lesson.press('a')
    expect(lesson.isComplete).toBe(false)
    lesson.press('b')
    expect(lesson.isComplete).toBe(true)
    expect(lesson.stars).toBe(3)
    expect(lesson.press('b')).toBe('ignored')
  })
})