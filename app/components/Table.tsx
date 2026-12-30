import type { ReactNode } from 'react'

export interface Column<T> {
  key: string
  label: string
  width?: string
  render?: (row: T) => ReactNode
}

export default function Table<T extends { id?: string }>({
  columns,
  rows,
  onRowClick,
  empty = 'No records found.',
  dense = false,
}: {
  columns: Column<T>[]
  rows: T[]
  onRowClick?: (row: T) => void
  empty?: string
  dense?: boolean // tighter columns, for tables with many of them
}) {
  const x = dense ? 'px-3' : 'px-5'
  return (
    <div className="bg-surface rounded-lg border border-border overflow-x-auto">
      {rows.length === 0 ? (
        <div className="p-8 text-center text-text-muted text-sm">{empty}</div>
      ) : (
        <table className="w-full">
          <thead>
            <tr className="border-b border-border bg-[#F8FAFC]">
              {columns.map(c => (
                <th
                  key={c.key}
                  style={c.width ? { width: c.width } : undefined}
                  className={`text-left ${x} py-3 text-[10px] font-semibold text-[#64748B] uppercase tracking-wide`}
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr
                key={row.id ?? i}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`border-b border-[#F1F5F9] transition-colors ${
                  onRowClick ? 'hover:bg-[#F8FBFF] cursor-pointer' : ''
                }`}
              >
                {columns.map(c => (
                  <td key={c.key} className={`${x} py-4 text-sm text-text`}>
                    {c.render ? c.render(row) : (row as Record<string, ReactNode>)[c.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
