import { logoSrc } from '@/lib/logos'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getJoinInfo } from '@/lib/cards'
import { lowerFirst } from '@/lib/ladder'
import { JoinForm } from './JoinForm'

type Props = {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ ref?: string | string[] }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const info = await getJoinInfo(slug)
  return { title: info ? `Join ${info.business.name}` : 'Card not found' }
}

export default async function JoinPage({ params, searchParams }: Props) {
  const { slug } = await params
  const { ref } = await searchParams
  const info = await getJoinInfo(slug)
  if (!info) notFound()
  const { business, program } = info

  const refCode = typeof ref === 'string' && /^[A-Za-z0-9]{6}$/.test(ref) ? ref.toUpperCase() : ''
  const startLine =
    program.head_start > 0
      ? `You start with ${program.head_start} stamp${program.head_start === 1 ? '' : 's'} already on it.`
      : null

  return (
    <main className="page">
      <section
        className="card"
        style={{
          ['--card-bg' as string]: business.bg_color,
          ['--card-fg' as string]: business.fg_color,
          ['--card-label' as string]: business.label_color,
        }}
      >
        <div className="card-head">
          {logoSrc(business) && <img className="card-logo" src={logoSrc(business)!} alt="" />}
          <span className="card-business">{business.name}</span>
        </div>
        <p className="next">
          Collect {program.stamps_needed} stamps, get {lowerFirst(program.reward_text)}.
        </p>
        {program.mid_stamp && program.mid_reward && (
          <p className="perk">Halfway treat at stamp {program.mid_stamp}: {program.mid_reward}.</p>
        )}
        {startLine && <p className="perk">{startLine}</p>}
      </section>

      <h1 className="title">Get your card</h1>
      <p className="muted">It lives on your phone. No app to download.</p>
      <JoinForm slug={business.slug} refCode={refCode} businessName={business.name} />
      {refCode && program.referral_bonus > 0 && (
        <p className="muted small">{`A friend sent you. You both get ${program.referral_bonus} bonus stamp${program.referral_bonus === 1 ? '' : 's'} after your first visit.`}</p>
      )}
    </main>
  )
}
