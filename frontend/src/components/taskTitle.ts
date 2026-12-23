export function rawTaskTitle(title: string, subjectId: number | null, subjects: { id: number; name: string }[]) {
  const subject = subjectId === null ? undefined : subjects.find((entry) => entry.id === subjectId)
  const prefix = subject ? `${subject.name}: ` : ''
  return prefix && title.startsWith(prefix) ? title.slice(prefix.length) : title
}
