import type { SlotKind } from '../api/timetable'

export const slotLooks: Record<SlotKind, string> = {
  self_study: 'bg-sky text-ink',
  past_paper: 'bg-marigold text-ink',
  tuition: 'bg-ink text-white',
  break: 'border border-line bg-white text-text',
}
