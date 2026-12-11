import { logoutAction } from '@/app/login/actions'
import { TabNav } from './TabNav'

// The coloured header shared by the operator console and the partner page.
export function ShellHeader({ title, who, links, label, extra }: {
  title: string; who: string; links: { href: string; label: string }[]; label: string; extra?: React.ReactNode
}) {
  return (
    <header className="owner-head">
      <div className="owner-head-row">
        <div className="owner-brand">
          <span className="owner-logo letter" aria-hidden="true">{title.trim()[0]?.toUpperCase()}</span>
          <div>
            <div className="owner-name">{title}</div>
            <div className="owner-who">Logged in as {who}</div>
          </div>
        </div>
        <div className="head-actions">
          {extra}
          <form action={logoutAction}>
            <button className="btn small-btn on-brand">Log out</button>
          </form>
        </div>
      </div>
      <TabNav links={links} label={label} />
    </header>
  )
}
