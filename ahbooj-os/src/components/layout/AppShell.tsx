'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { SidebarProvider } from '@/contexts/SidebarContext'
import { Sidebar } from './Sidebar'
import { Header } from './Header'

// Customer-facing and counter pages render without the OS sidebar and header.
const PUBLIC_PREFIXES = ['/join', '/card', '/stamp']

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const isPublic = PUBLIC_PREFIXES.some(p => pathname === p || pathname.startsWith(p + '/'))

  if (isPublic) return <div className="h-full overflow-y-auto">{children}</div>

  return (
    <SidebarProvider>
      <div className="flex h-full overflow-hidden">
        <Sidebar />
        <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
          <Header />
          {children}
        </div>
      </div>
    </SidebarProvider>
  )
}
