import type { Metadata } from 'next'
import Link from 'next/link'
import { StateForm } from '@/components/StateForm'
import { requireOperator } from '@/lib/session'
import { addBusinessAction } from '../actions'

export const metadata: Metadata = { title: 'Add business', robots: { index: false } }

export default async function NewBusinessPage() {
  await requireOperator()
  return (
    <main className="page">
      <Link href="/admin" className="back">Back to businesses</Link>
      <h1 className="title">Add a business</h1>
      <StateForm action={addBusinessAction} submit="Add business" busy="Adding…">
        <fieldset className="group">
          <legend>The business</legend>
          <div className="field">
            <label htmlFor="name">Business name</label>
            <input id="name" name="name" required maxLength={60} />
          </div>
          <div className="field">
            <label htmlFor="slug">Link name (optional)</label>
            <input id="slug" name="slug" maxLength={40} placeholder="made from the name if left empty" />
            <span className="hint">Their join link becomes /j/link-name. Lowercase letters, numbers and dashes.</span>
          </div>
          <div className="pair">
            <div className="field">
              <label htmlFor="kind">Type</label>
              <select id="kind" name="kind" defaultValue="beauty">
                <option value="beauty">Beauty</option><option value="food">Food</option><option value="fitness">Fitness</option>
                <option value="pets">Pets</option><option value="cars">Cars</option><option value="other">Other</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="plan">Plan</label>
              <select id="plan" name="plan" defaultValue="starter">
                <option value="starter">Starter</option><option value="plus">Plus (levels on)</option><option value="founding">Founding</option>
              </select>
            </div>
          </div>
          <div className="field">
            <label htmlFor="status">Start as</label>
            <select id="status" name="status" defaultValue="active">
              <option value="active">Paying</option><option value="trial">Free trial (30 days)</option>
            </select>
          </div>
        </fieldset>

        <fieldset className="group">
          <legend>The owner</legend>
          <div className="field">
            <label htmlFor="owner_name">Owner name</label>
            <input id="owner_name" name="owner_name" required maxLength={60} />
          </div>
          <div className="field">
            <label htmlFor="owner_phone">Owner WhatsApp</label>
            <input id="owner_phone" name="owner_phone" type="tel" inputMode="tel" required />
            <span className="hint">They log in with this number. Customers also see it on the back of the card.</span>
          </div>
        </fieldset>

        <fieldset className="group">
          <legend>The card</legend>
          <div className="pair">
            <div className="field">
              <label htmlFor="stamps_needed">Stamps needed</label>
              <input id="stamps_needed" name="stamps_needed" type="number" min={2} max={20} defaultValue={6} required />
            </div>
            <div className="field">
              <label htmlFor="head_start">Free stamps on joining</label>
              <input id="head_start" name="head_start" type="number" min={0} max={3} defaultValue={1} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="reward_text">Reward</label>
            <input id="reward_text" name="reward_text" required maxLength={60} placeholder="A free gel manicure" />
          </div>
          <div className="pair">
            <div className="field">
              <label htmlFor="mid_stamp">Halfway treat at stamp</label>
              <input id="mid_stamp" name="mid_stamp" type="number" min={1} max={19} placeholder="3" />
            </div>
            <div className="field">
              <label htmlFor="mid_reward">Halfway treat</label>
              <input id="mid_reward" name="mid_reward" maxLength={60} placeholder="25% off nail art" />
            </div>
          </div>
          <div className="colors">
            <label>Card colour <input type="color" name="bg_color" defaultValue="#1f3a32" /></label>
            <label>Text <input type="color" name="fg_color" defaultValue="#ffffff" /></label>
            <label>Labels <input type="color" name="label_color" defaultValue="#d8e6df" /></label>
          </div>
        </fieldset>
      </StateForm>
    </main>
  )
}
