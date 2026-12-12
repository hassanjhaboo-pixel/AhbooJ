import { ShellHeader } from '@/components/ShellHeader'
import { requireOperator } from '@/lib/session'
import { themeFor, themeStyle } from '@/lib/theme'

const LINKS = [
  { href: '/admin', label: 'Clients' },
  { href: '/admin/leads', label: 'Leads' },
  { href: '/admin/contractors', label: 'Contractors' },
  { href: '/admin/payments', label: 'Payments' },
  { href: '/admin/changes', label: 'Changes' },
]

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const me = await requireOperator()
  return (
    <div className="owner-shell" style={themeStyle(themeFor('#1f3a32'))}>
      <ShellHeader title="Operator console" who={me.name} links={LINKS} label="Operator pages" />
      {children}
    </div>
  )
}
