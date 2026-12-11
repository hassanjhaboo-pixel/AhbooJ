// The "counter screens" panel, shared by the owner's dashboard and the operator's
// business page. Server component: the two actions are passed in already bound.
import { StateForm, type FormState } from './StateForm'
import { shortDate } from '@/lib/billing'
import type { CounterDevice } from '@/lib/devices'

type Props = {
  devices: CounterDevice[]
  pairAction: (prev: FormState) => Promise<FormState>
  forgetAction: (prev: FormState) => Promise<FormState>
}

export function CounterDevices({ devices, pairAction, forgetAction }: Props) {
  return (
    <div className="counter-devices">
      <h3>Counter screens</h3>
      {devices.length === 0 ? (
        <p className="muted small">None yet. The counter only opens on a phone or tablet you approve here.</p>
      ) : (
        <ul className="list compact">
          {devices.map((d, i) => (
            <li key={i} className="list-item">
              <span className="strong">{d.label}</span>
              <span className="muted small nowrap">used {shortDate(d.last_seen_at)}</span>
            </li>
          ))}
        </ul>
      )}
      <StateForm action={pairAction} submit="Set up a counter screen" busy="Making link…" secondary />
      {devices.length > 0 && (
        <StateForm action={forgetAction} submit="Remove all counter screens" busy="Removing…" secondary />
      )}
    </div>
  )
}
