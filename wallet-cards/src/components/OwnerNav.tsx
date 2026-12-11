import { TabNav } from './TabNav'

const LINKS = [
  { href: '/owner', label: 'Home' },
  { href: '/owner/customers', label: 'Customers' },
  { href: '/owner/card', label: 'Card setup' },
  { href: '/owner/poster', label: 'QR poster' },
]

export function OwnerNav() {
  return <TabNav links={LINKS} label="Owner pages" />
}
