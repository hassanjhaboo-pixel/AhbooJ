import type { Metadata } from 'next'
import { ShellHeader } from '@/components/ShellHeader'
import { requireContractor } from '@/lib/session'
import { themeFor, themeStyle } from '@/lib/theme'

export const metadata: Metadata = { title: 'Partner page', robots: { index: false } }

const LINKS = [
  { href: '/partner', label: 'Earnings' },
  { href: '/partner/leads', label: 'My leads' },
]

export default async function PartnerLayout({ children }: { children: React.ReactNode }) {
  const me = await requireContractor()
  return (
    <div className="owner-shell" style={themeStyle(themeFor('#1f3a32'))}>
      <ShellHeader title="Partner page" who={me.name} links={LINKS} label="Partner pages" />
      {children}
    </div>
  )
}
