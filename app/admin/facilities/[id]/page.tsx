'use client'

import { useEffect, useState } from 'react'
import { useRouter, useParams } from 'next/navigation'
import AdminShell from '@/app/admin/AdminShell'
import { claimDelayDays, formatZip } from '@/lib/facility'
import FacilityForm, { emptyFacility, facilityBody, type ContactRow, type FacilityFormValues } from '../FacilityForm'

export default function EditFacilityPage() {
  const router = useRouter()
  const { id } = useParams() as { id: string }

  const [initial, setInitial] = useState<FacilityFormValues | null>(null)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetch(`/api/admin/facilities/${id}`)
      .then(r => r.json())
      .then(f => {
        setName(f.name ?? '')
        setInitial({
          ...emptyFacility,
          name: f.name ?? '',
          facilityType: f.facilityType ?? 'SNF',
          practiceIds: f.practiceIds ?? [],
          contacts: (f.contacts ?? []).map((c: Record<string, unknown>): ContactRow => ({
            id: c.id as string,
            key: c.id as string,
            contactType: String(c.contactType),
            firstName: String(c.firstName ?? ''),
            lastName: String(c.lastName ?? ''),
            email: String(c.email ?? ''),
            phone: String(c.phone ?? ''),
            extension: String(c.extension ?? ''),
            isPrimary: !!c.isPrimary,
          })),
          claimGenerationDelayDays: String(claimDelayDays(f.preferences)),
          address: f.address ?? '',
          addressLine1: f.addressLine1 ?? '',
          addressLine2: f.addressLine2 ?? '',
          city: f.city ?? '',
          state: f.state ?? '',
          zipCode: formatZip(f.zipCode ?? ''),
          phone: f.phone ?? '',
          fax: f.fax ?? '',
          tin: f.tin ?? '',
          npi: f.npi ?? '',
          posCode: f.posCode ?? '',
          pccFacilityId: f.pccFacilityId ?? '',
          active: f.active ?? true,
        })
      })
  }, [id])

  const save = async (values: FacilityFormValues) => {
    setError('')
    setSaving(true)
    const res = await fetch(`/api/admin/facilities/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(facilityBody(values)),
    })
    if (res.ok) {
      router.push('/admin/facilities')
    } else {
      const data = await res.json().catch(() => ({}))
      setError(data.error ?? 'Failed to save')
      setSaving(false)
    }
  }

  if (!initial) {
    return <AdminShell><p className="text-slate-400 text-sm">Loading facility...</p></AdminShell>
  }

  return (
    <AdminShell>
      <div className="mb-6">
        <button onClick={() => router.push('/admin/facilities')} className="text-sm text-slate-500 hover:text-slate-800">← Back to facilities</button>
        <h2 className="text-2xl font-semibold text-slate-800 mt-2">{name}</h2>
      </div>
      <FacilityForm
        initial={initial}
        onSubmit={save}
        onCancel={() => router.push('/admin/facilities')}
        saving={saving}
        error={error}
        submitLabel="Save Changes"
        isEdit
      />
    </AdminShell>
  )
}
