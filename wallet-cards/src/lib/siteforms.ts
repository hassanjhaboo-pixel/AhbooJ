// Form handling for the business page setup, shared by the owner's pages and
// the operator console. The caller has already checked the login and passes
// the business id from it. Server only.
import 'server-only'
import { revalidatePath } from 'next/cache'
import type { FormState } from '@/components/StateForm'
import { addPhoto, addService, removePhoto, removeService, saveBookingRules, saveHours, savePageText, updateService } from './site'

const fields = (form: FormData) => Object.fromEntries([...form.entries()].map(([k, v]) => [k, typeof v === 'string' ? v : '']))
const done = (r: { ok: true; message?: string } | { ok: false; error: string }): FormState => {
  if (!r.ok) return { error: r.error }
  revalidatePath('/', 'layout')
  return { error: null, message: r.message ?? 'Saved.' }
}

export const pageTextForm = async (id: string, form: FormData) => done(await savePageText(id, fields(form)))
export const addServiceForm = async (id: string, form: FormData) => done(await addService(id, fields(form)))
export const updateServiceForm = async (id: string, form: FormData) => done(await updateService(id, fields(form)))
export const hoursForm = async (id: string, form: FormData) => done(await saveHours(id, fields(form)))
export const bookingRulesForm = async (id: string, form: FormData) => done(await saveBookingRules(id, fields(form)))
export async function removeServiceForm(id: string, form: FormData): Promise<FormState> {
  await removeService(id, fields(form).id)
  return done({ ok: true, message: 'Removed.' })
}
export async function addPhotoForm(id: string, form: FormData): Promise<FormState> {
  const file = form.get('photo')
  if (!(file instanceof File) || file.size === 0) return { error: 'Pick a photo first.' }
  return done(await addPhoto(id, new Uint8Array(await file.arrayBuffer())))
}
export async function removePhotoForm(id: string, form: FormData): Promise<FormState> {
  await removePhoto(id, fields(form).id)
  return done({ ok: true, message: 'Photo removed.' })
}
