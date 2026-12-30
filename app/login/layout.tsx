import type { Metadata } from 'next'

// The page is a client component, so its tab title and description live here.
export const metadata: Metadata = {
  title: 'Remi — Sign in',
  description: 'Remi by QMed',
}

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children
}
