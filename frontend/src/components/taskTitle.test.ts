import { describe, expect, it } from 'vitest'
import { rawTaskTitle } from './taskTitle'

const subjects = [{ id: 1, name: 'Maths' }]

describe('rawTaskTitle', () => {
  it('strips the subject prefix', () => {
    expect(rawTaskTitle('Maths: Past paper', 1, subjects)).toBe('Past paper')
  })
  it('keeps titles without a matching prefix', () => {
    expect(rawTaskTitle('Past paper', 1, subjects)).toBe('Past paper')
    expect(rawTaskTitle('Maths: Past paper', null, subjects)).toBe('Maths: Past paper')
    expect(rawTaskTitle('Maths: Past paper', 2, subjects)).toBe('Maths: Past paper')
  })
})
