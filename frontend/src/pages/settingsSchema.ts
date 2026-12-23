import { z } from 'zod'
import { text } from '../text'

const t = text.settings

const minutes = (min: number, message: string) =>
  z.number(message).int(message).min(min, message).max(900, message)

export const settingsSchema = z.object({
  grade: z.number(t.gradeRequired).int().min(10, t.gradeRequired).max(13, t.gradeRequired),
  exam_date: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/, t.examDateInvalid),
  my_words: z.string().max(160, t.wordsTooLong),
  daily_study_minutes: minutes(15, t.studyInvalid),
  daily_phone_minutes: minutes(0, t.phoneInvalid),
})

export type SettingsForm = z.infer<typeof settingsSchema>
