'use client'

// Opens WhatsApp with the message typed in, and records the tap on the server.
// WhatsApp still shows the message first, so it can be changed before sending.
export function SendButton({ href, label, log, secondary }: { href: string; label: string; log: () => Promise<void>; secondary?: boolean }) {
  return (
    <a
      className={`btn small-btn${secondary ? ' secondary' : ''}`}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => { void log() }}
    >
      {label}
    </a>
  )
}
