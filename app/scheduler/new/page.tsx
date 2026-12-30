'use client'

import { useRouter } from 'next/navigation'
import PageShell from '@/app/components/PageShell'
import { addDays, mondayOf, todayYmd } from '@/lib/rounds'
import ScheduleForm, { saveSchedule } from '../ScheduleForm'
import { useAccess } from '../shared'

export default function NewSchedulePage() {
  const router = useRouter()
  const { ready, canEdit } = useAccess()

  return (
    <PageShell breadcrumb={[{ label: 'Scheduler', href: '/scheduler' }, { label: 'Schedule rounds' }]}>
      <h1 className="text-2xl font-semibold text-text">Schedule rounds</h1>
      <p className="text-sm text-text-muted mt-0.5 mb-4">Set up a recurring weekly rounding schedule for a provider</p>
      {!ready ? <p className="text-sm text-text-muted">Loading...</p>
        : !canEdit ? <p className="text-sm text-text-muted">Only admin and office staff can schedule rounds.</p>
        : (
          <ScheduleForm
            initial={{ practiceId: '', facilityId: '', providerId: '', frequency: 'weekly', daysOfWeek: [], oneOff: false, startDate: addDays(mondayOf(todayYmd()), 7), endDate: '' }}
            onSubmit={async values => {
              const r = await saveSchedule('POST', '/api/scheduler/schedules', values)
              if ('errors' in r) return r.errors
              router.push('/scheduler/active')
              return null
            }}
          />
        )}
    </PageShell>
  )
}
