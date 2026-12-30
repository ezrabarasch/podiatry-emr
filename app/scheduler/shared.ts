import { useSession } from 'next-auth/react'

export const input = 'px-2.5 py-1.5 rounded-lg border border-border bg-surface text-sm text-text focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent disabled:bg-slate-100'

export interface Named { id: string; name: string; active: boolean }
export interface Person { id: string; firstName: string; lastName: string; credentials: string | null; active: boolean }
export const personName = (p: Person) => `${p.firstName} ${p.lastName}`.trim() + (p.credentials ? `, ${p.credentials}` : '')

/** `ready` is false until the session is known, which also keeps date defaults out of the prerender. */
export function useAccess() {
  const role = useSession().data?.user?.role
  return { ready: !!role, canEdit: role === 'ADMIN' || role === 'OFFICE' }
}

// blue, teal, coral, purple, pink, amber, green, gray (full class names so Tailwind keeps them)
const COLORS = [
  'bg-blue-100 text-blue-900 border-blue-500',
  'bg-teal-100 text-teal-900 border-teal-500',
  'bg-[#FFE4DE] text-[#8A2E1C] border-[#FF7F66]',
  'bg-purple-100 text-purple-900 border-purple-500',
  'bg-pink-100 text-pink-900 border-pink-500',
  'bg-amber-100 text-amber-900 border-amber-500',
  'bg-green-100 text-green-900 border-green-600',
  'bg-gray-200 text-gray-900 border-gray-500',
]

/** The same provider always gets the same colour. */
export function colorFor(providerId: string): string {
  let h = 0x811c9dc5 // FNV-1a
  for (const c of providerId) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193)
  return COLORS[((h ^ (h >>> 16)) >>> 0) % COLORS.length]
}
