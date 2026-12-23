import { z } from 'zod'
import { text } from '../text'

export const MAX_SUBJECTS = 20
export const MAX_NAME = 60

export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export const subjectNameSchema = z.string().trim().min(1, text.setup.subjectEmpty).max(MAX_NAME, text.setup.subjectTooLong)

export const setupSchema = z.object({
  grade: z.number(text.setup.gradeRequired).int().min(10, text.setup.gradeRequired).max(13, text.setup.gradeRequired),
  exam_date: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/, text.setup.examDateInvalid),
  my_words: z.string().max(160, text.setup.wordsTooLong),
  subjects: z
    .array(z.object({ name: subjectNameSchema, tips_key: z.string() }))
    .min(1, text.setup.subjectsMin)
    .max(MAX_SUBJECTS, text.setup.subjectsMax)
    .superRefine((subjects, ctx) => {
      subjects.forEach((subject, index) => {
        if (subjects.findIndex((other) => sameName(other.name, subject.name)) !== index) {
          ctx.addIssue({ code: 'custom', message: text.setup.subjectDuplicate, path: [index, 'name'] })
        }
      })
    }),
})

export type SetupForm = z.infer<typeof setupSchema>
