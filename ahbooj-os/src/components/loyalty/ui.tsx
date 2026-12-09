import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

// Shared look for the customer and counter pages: cream paper, espresso ink,
// terracotta for the one thing to tap. Buttons press down and change colour on hover.

export function PublicPage({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-full bg-cream text-espresso px-4 py-8 sm:py-12">
      <div className="mx-auto w-full max-w-md">{children}</div>
    </main>
  )
}

export function Brand({ name }: { name: string }) {
  return <p className="font-display text-2xl font-bold tracking-tight mb-6">{name}</p>
}

export const inputClass =
  'w-full rounded-lg border-2 border-espresso/20 bg-warm-white px-4 py-3 text-base text-espresso placeholder:text-muted focus:border-espresso focus:outline-none'

export const labelClass = 'block text-sm font-semibold mb-2'

export function PrimaryButton({ children, className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={cn(
        'w-full rounded-lg bg-espresso px-4 py-3.5 text-base font-semibold text-cream cursor-pointer',
        'hover:bg-terracotta hover:text-espresso active:translate-y-px disabled:cursor-wait disabled:bg-espresso/60',
        className
      )}
    >
      {children}
    </button>
  )
}

export function SecondaryLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        'block w-full rounded-lg border-2 border-espresso px-4 py-3 text-center text-base font-semibold',
        'hover:bg-espresso hover:text-cream active:translate-y-px',
        className
      )}
    >
      {children}
    </a>
  )
}

export function Notice({ kind, children }: { kind: 'ok' | 'error'; children: ReactNode }) {
  return (
    <p
      role={kind === 'error' ? 'alert' : 'status'}
      className={cn(
        'rounded-lg px-4 py-3 text-sm font-medium mb-4',
        kind === 'error' ? 'bg-status-red text-white' : 'bg-espresso text-cream'
      )}
    >
      {children}
    </p>
  )
}

// The stamp row: filled dots for stamps earned, the last slot is the reward.
export function StampRow({ balance, needed }: { balance: number; needed: number }) {
  const shown = Math.min(balance, needed)
  return (
    <div className="flex flex-wrap gap-2" aria-label={`${shown} of ${needed} stamps`}>
      {Array.from({ length: needed }, (_, i) => (
        <span
          key={i}
          className={cn(
            'h-8 w-8 rounded-full border-2',
            i < shown ? 'bg-terracotta border-terracotta' : 'border-espresso/30'
          )}
        />
      ))}
      <span
        className={cn(
          'h-8 px-2.5 rounded-full border-2 text-xs font-bold flex items-center',
          balance >= needed ? 'bg-espresso border-espresso text-cream' : 'border-dashed border-espresso/40 text-espresso/75'
        )}
      >
        FREE
      </span>
    </div>
  )
}
