import { getPayload } from 'payload'
import config from '@payload-config'
import { headers } from 'next/headers'

interface NotifyTableInput {
  phone: string
  user_name: string
  cat_name: string
  table_id: string | number
}

export async function sendTableNotification({
  phone,
  user_name,
  cat_name,
  table_id,
}: NotifyTableInput) {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })

  if (!user) {
    throw new Error('Unauthorized')
  }

  const sms_text = `Hello ${user_name},\nplease bring your ${cat_name} to table ${table_id}.\n    BESTCAT team`

  const response = await fetch('https://api.brevo.com/v3/transactionalSMS/sms', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'api-key': process.env.BREVO_API_KEY || '',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      sender: process.env.BREVO_FROM_NAME || 'BESTCAT',
      recipient: phone,
      content: sms_text,
      type: 'transactional',
    }),
  })

  const data = await response.json()

  if (!response.ok) {
    payload.logger.error({ err: data }, 'Brevo SMS request failed')
    throw new Error('Failed to send SMS')
  }

  return { success: true, messageId: data.messageId }
}