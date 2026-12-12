import { TabNav } from './TabNav'

export function OwnerNav({ page, booking, waiting, suggested = 0 }: { page: boolean; booking: boolean; waiting: number; suggested?: number }) {
  const links = [
    { href: '/owner', label: 'Home' },
    ...(booking ? [{ href: '/owner/bookings', label: waiting ? `Bookings (${waiting})` : 'Bookings' }] : []),
    { href: '/owner/customers', label: 'Customers' },
    { href: '/owner/offers', label: suggested ? `Offers (${suggested})` : 'Offers' },
    { href: '/owner/card', label: 'Card setup' },
    ...(page ? [{ href: '/owner/site', label: 'Website' }] : []),
    { href: '/owner/poster', label: 'QR poster' },
  ]
  return <TabNav links={links} label="Owner pages" />
}
