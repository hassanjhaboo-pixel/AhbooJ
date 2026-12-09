'use client'

export function PrintButton() {
  return (
    <button
      onClick={() => window.print()}
      className="rounded-lg bg-espresso px-4 py-2.5 text-sm font-semibold text-cream hover:bg-terracotta hover:text-espresso active:translate-y-px cursor-pointer"
    >
      Print this sign
    </button>
  )
}
