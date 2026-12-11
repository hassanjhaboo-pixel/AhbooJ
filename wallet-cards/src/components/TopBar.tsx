import { logoutAction } from '@/app/login/actions'

export function TopBar({ title, who }: { title: string; who: string }) {
  return (
    <header className="topbar">
      <div>
        <div className="topbar-title">{title}</div>
        <div className="muted small">Logged in as {who}</div>
      </div>
      <form action={logoutAction}>
        <button className="btn secondary small-btn">Log out</button>
      </form>
    </header>
  )
}
