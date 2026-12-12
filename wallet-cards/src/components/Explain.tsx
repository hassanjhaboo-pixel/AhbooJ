// A short "how this helps" note under a heading, closed until tapped.
// Plain HTML details, so it works with no JavaScript and reads well on a phone.
type Props = { children: React.ReactNode; label?: string; open?: boolean }

export function Explain({ children, label = 'How this helps', open }: Props) {
  return (
    <details className="explain" open={open}>
      <summary>{label}</summary>
      <div className="explain-body">{children}</div>
    </details>
  )
}
