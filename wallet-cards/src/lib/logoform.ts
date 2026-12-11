// The shared half of the owner's and the operator's logo upload: read the
// file from the form, save it, and refresh every page that shows it.
import 'server-only'
import { revalidatePath } from 'next/cache'
import { saveLogo } from './logos'
import type { FormState } from '@/components/StateForm'

export async function logoUpload(businessId: string, form: FormData): Promise<FormState> {
  const file = form.get('logo')
  if (!(file instanceof File) || file.size === 0) return { error: 'Pick a picture first.' }
  const result = await saveLogo(businessId, new Uint8Array(await file.arrayBuffer()))
  if (!result.ok) return { error: result.error }
  revalidatePath('/', 'layout')
  return { error: null, message: 'Logo saved. Every customer’s card shows it now.' }
}
