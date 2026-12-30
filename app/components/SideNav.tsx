'use client'

import type { ReactNode } from 'react'
import { useSession, signOut } from 'next-auth/react'
import { useRouter, usePathname } from 'next/navigation'

type Item = { label: string; href: string; match: (p: string) => boolean; icon?: ReactNode; indent?: boolean }

const CLINICAL: Item[] = [
  { label: 'Patients', href: '/dashboard', match: p => p === '/dashboard' || p.startsWith('/patients') },
  { label: 'Visits', href: '/visits', match: p => p.startsWith('/visits') },
]

const ADMIN: Item[] = [
  { label: 'Users', href: '/admin/users', match: p => p.startsWith('/admin/users') },
  { label: 'Facilities', href: '/admin/facilities', match: p => p.startsWith('/admin/facilities') },
  { label: 'Practices', href: '/admin/practices', match: p => p.startsWith('/admin/practices') },
  { label: 'Providers', href: '/admin/providers', match: p => p.startsWith('/admin/providers') },
  { label: 'Integrations', href: '/admin/integrations', match: p => p.startsWith('/admin/integrations') },
  { label: 'Sessions', href: '/admin/sessions', match: p => p.startsWith('/admin/sessions') },
]

// First in the Clinical group; its sub-link shows while in the Scheduler section.
const SCHEDULER: Item = {
  label: 'Scheduler', href: '/scheduler', match: p => p.startsWith('/scheduler') && !p.startsWith('/scheduler/active'),
  icon: (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 mr-2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" />
    </svg>
  ),
}
const SCHEDULER_SUB: Item[] = [
  { label: 'Active schedules', href: '/scheduler/active', match: p => p.startsWith('/scheduler/active'), indent: true },
]

// Billing is its own top-level item, outside the Clinical and Admin groups.
const BILLING: Item[] = [
  {
    label: 'Billing', href: '/billing', match: p => p.startsWith('/billing') && !p.startsWith('/billing/settings'),
    icon: (
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 mr-2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
      </svg>
    ),
  },
]

// Shown under Billing only while in the Billing section.
const BILLING_SUB: Item[] = [
  { label: 'Settings', href: '/billing/settings', match: p => p.startsWith('/billing/settings'), indent: true },
]

const initials = (name?: string | null) =>
  (name ?? '').split(' ').map(s => s[0]).filter(Boolean).slice(0, 2).join('').toUpperCase() || '?'

export default function SideNav() {
  const { data: session } = useSession()
  const router = useRouter()
  const pathname = usePathname()
  const user = session?.user

  const renderSection = (label: string | null, items: Item[]) => (
    <div className="space-y-1">
      {label && <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-white/40">{label}</p>}
      {items.map(item => {
        const active = item.match(pathname)
        return (
          <button
            key={item.label}
            onClick={() => router.push(item.href)}
            className={`w-full flex items-center px-3 py-2 rounded-md text-sm font-medium text-left border-l-2 transition-colors ${item.indent ? 'pl-9' : ''} ${
              active
                ? 'border-secondary bg-white/10 text-white'
                : 'border-transparent text-white/70 hover:bg-white/5 hover:text-white'
            }`}
          >
            {item.icon}
            {item.label}
          </button>
        )
      })}
    </div>
  )

  return (
    <aside className="w-60 flex-shrink-0 flex flex-col min-h-screen sticky top-0" style={{ background: 'var(--primary-dark)' }}>
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-4 py-5">
        <div className="h-9 w-9 rounded-lg flex items-center justify-center font-bold text-white text-lg flex-shrink-0 bg-secondary">Q</div>
        <div className="leading-tight">
          <div className="font-semibold text-white">Q·Med</div>
          <div className="text-[11px] text-white/60">Clinical EMR</div>
        </div>
      </div>

      {/* Menu */}
      <nav className="flex-1 px-2 py-2 space-y-6 overflow-y-auto">
        {renderSection('Clinical', [SCHEDULER, ...(pathname.startsWith('/scheduler') ? SCHEDULER_SUB : []), ...CLINICAL])}
        {user?.role === 'ADMIN' && renderSection(null, pathname.startsWith('/billing') ? [...BILLING, ...BILLING_SUB] : BILLING)}
        {user?.role === 'ADMIN' && renderSection('Admin', ADMIN)}
      </nav>

      {/* User + sign out */}
      <div className="border-t border-white/10 p-3">
        {user && (
          <div className="flex items-center gap-3 mb-2 px-1">
            <div className="h-9 w-9 rounded-full flex items-center justify-center text-sm font-semibold text-white flex-shrink-0 bg-secondary">
              {initials(user.name)}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-white truncate">{user.name}{user.credentials ? `, ${user.credentials}` : ''}</p>
              <p className="text-xs text-white/60 capitalize">{user.role.toLowerCase()}</p>
            </div>
          </div>
        )}
        <button
          onClick={() => signOut({ callbackUrl: '/login' })}
          className="w-full text-left px-3 py-2 rounded-md text-sm font-medium text-white/70 hover:bg-white/5 hover:text-white transition-colors"
        >
          Sign out
        </button>
      </div>
    </aside>
  )
}
