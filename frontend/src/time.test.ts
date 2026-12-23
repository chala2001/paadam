import { describe, expect, it } from 'vitest'
import { colomboWeekday, formatMinutes, formatTime } from './time'

describe('formatMinutes', () => {
  it('formats minutes and hours', () => {
    expect(formatMinutes(0)).toBe('0 min')
    expect(formatMinutes(35)).toBe('35 min')
    expect(formatMinutes(80)).toBe('1 h 20 min')
    expect(formatMinutes(180)).toBe('3 h')
  })
})

describe('formatTime', () => {
  it('formats 12 hour times', () => {
    expect(formatTime('15:00')).toBe('3:00 pm')
    expect(formatTime('07:30')).toBe('7:30 am')
    expect(formatTime('00:00')).toBe('12:00 am')
    expect(formatTime('12:00')).toBe('12:00 pm')
    expect(formatTime('23:55')).toBe('11:55 pm')
  })
})

describe('colomboWeekday', () => {
  it('uses Monday as 0', () => {
    expect(colomboWeekday(new Date('2026-12-21T06:00:00Z'))).toBe(0)
    expect(colomboWeekday(new Date('2026-12-23T06:00:00Z'))).toBe(2)
    expect(colomboWeekday(new Date('2026-12-27T06:00:00Z'))).toBe(6)
  })

  it('uses the Colombo date near midnight', () => {
    expect(colomboWeekday(new Date('2026-12-21T19:00:00Z'))).toBe(1)
    expect(colomboWeekday(new Date('2026-12-21T18:00:00Z'))).toBe(0)
  })
})
