// The fields for a new lead, shared by the operator and contractors.
export function LeadFields() {
  return (
    <>
      <div className="field">
        <label htmlFor="business_name">Business name</label>
        <input id="business_name" name="business_name" required maxLength={80} />
      </div>
      <div className="pair">
        <div className="field">
          <label htmlFor="phone">WhatsApp</label>
          <input id="phone" name="phone" type="tel" inputMode="tel" placeholder="868 555 1234" />
        </div>
        <div className="field">
          <label htmlFor="instagram">Instagram</label>
          <input id="instagram" name="instagram" placeholder="@glow.nails" autoCapitalize="none" />
        </div>
      </div>
      <p className="hint">At least one of the two. The owner&apos;s own WhatsApp is best: it is how the lead is matched when they sign.</p>
      <div className="field">
        <label htmlFor="area">Area (optional)</label>
        <input id="area" name="area" maxLength={60} placeholder="e.g. Chaguanas" />
      </div>
      <div className="field">
        <label htmlFor="notes">Notes (optional)</label>
        <textarea id="notes" name="notes" maxLength={500} rows={2} placeholder="Who you spoke to, what they said" />
      </div>
    </>
  )
}
