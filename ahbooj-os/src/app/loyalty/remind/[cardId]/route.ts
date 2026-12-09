import { NextResponse } from 'next/server'
import { balanceOf, db, fillTemplate, getSettings, getStamps, siteOrigin, waLink, type LoyaltyCard } from '@/lib/loyalty/server'

export const dynamic = 'force-dynamic'

const EXTRA: Record<string, string> = {
  birthday: 'Happy birthday {name}! {business} has a birthday treat waiting for you this month. You\'re on {stamps} of {needed} stamps. Your card: {link}',
  lapsed: 'Hi {name}, we miss you at {business}! Come by this week, your {stamps} stamps are still saved. Your card: {link}',
}

// Logs the nudge, then sends the owner to WhatsApp with the message typed in.
export async function GET(request: Request, ctx: { params: Promise<{ cardId: string }> }) {
  const { cardId } = await ctx.params
  const kind = new URL(request.url).searchParams.get('kind') ?? 'due'

  const supabase = db()
  const { data } = await supabase.from('loyalty_cards').select('*').eq('id', cardId).maybeSingle()
  const card = data as LoyaltyCard | null
  if (!card || !card.consent_at) return NextResponse.json({ error: 'Card not found or customer did not opt in.' }, { status: 404 })

  const [settings, stamps, origin] = await Promise.all([getSettings(), getStamps(card.id), siteOrigin()])
  const text = fillTemplate(EXTRA[kind] ?? settings.reminder_template, {
    name: card.display_name.split(' ')[0],
    business: settings.business_name,
    stamps: balanceOf(stamps),
    needed: settings.stamps_needed,
    link: `${origin}/card/${card.token}`,
  })

  await supabase.from('loyalty_reminders').insert({ card_id: card.id, channel: 'whatsapp' })
  return NextResponse.redirect(waLink(card.phone, text), 303)
}
