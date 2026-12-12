import { logoSrc } from '@/lib/logos'
import { logoutAction } from '@/app/login/actions'
import { OwnerNav } from '@/components/OwnerNav'
import { getCardSetup } from '@/lib/cardsetup'
import { requireOwner } from '@/lib/session'
import { themeFor, themeStyle } from '@/lib/theme'
import { waitingCount } from '@/lib/booking'
import { db } from '@/lib/db'
import { suggestedCount } from '@/lib/offers'

// Every owner page wears the business's own card colour.
export default async function OwnerLayout({ children }: { children: React.ReactNode }) {
  const me = await requireOwner()
  const [setup, [extras], waiting, suggested] = await Promise.all([
    getCardSetup(me.business_id),
    db()`SELECT page_on, booking_on FROM businesses WHERE id = ${me.business_id}`,
    waitingCount(me.business_id),
    suggestedCount(me.business_id),
  ])
  const b = setup?.business
  const theme = themeFor(b?.bg_color ?? '#1f3a32')
  const logo = b ? logoSrc(b) : null
  const initial = (b?.name ?? '?').trim()[0]?.toUpperCase() ?? '?'

  return (
    <div className="owner-shell" style={themeStyle(theme)}>
      <header className="owner-head">
        <div className="owner-head-row">
          <div className="owner-brand">
            {logo ? <img src={logo} alt="" className="owner-logo" /> : <span className="owner-logo letter" aria-hidden="true">{initial}</span>}
            <div>
              <div className="owner-name">{b?.name}</div>
              <div className="owner-who">Logged in as {me.name}</div>
            </div>
          </div>
          <form action={logoutAction}>
            <button className="btn small-btn on-brand">Log out</button>
          </form>
        </div>
        <OwnerNav page={!!extras?.page_on} booking={!!extras?.booking_on} waiting={waiting} suggested={suggested} />
      </header>
      {children}
    </div>
  )
}
