// Tells Google Wallet about a changed card design once the owner's page has
// its answer. Kept apart from gwallet.ts because it needs Next.js.
import { after } from 'next/server'
import { syncBusiness, walletOn } from './gwallet.ts'
import { appUrl } from './session.ts'

export function refreshWalletDesign(businessId: string): void {
  if (!walletOn()) return
  const url = appUrl()
  after(() => syncBusiness(businessId, url))
}
