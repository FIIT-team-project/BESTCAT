import type { PayloadHandler, PayloadRequest } from 'payload'

export async function sendSMS(req: PayloadRequest, phone: string, sms_text: string) {
  try {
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
      return Response.json({ error: data }, { status: response.status })
    }

    return Response.json({ success: true, messageId: data.messageId }, { status: 200 })
  } catch (err) {
    req.payload.logger.error({ err }, 'Brevo SMS request failed')
    return Response.json({ error: 'Failed to send SMS' }, { status: 500 })
  }
}

export const notifyTable: PayloadHandler = async (req) => {
  if (!req.user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { phone, user_name, cat_name, table_id } = (await req.json?.()) || {}

  if (!phone || !user_name || !cat_name || !table_id) {
    return Response.json(
      { error: 'Missing required fields: phone, user_name, cat_name, table_id' },
      { status: 400 },
    )
  }

  const sms_text = `Hello ${user_name},\nplease bring your ${cat_name} to table ${table_id}.\n    BESTCAT team`

  return sendSMS(req, phone, sms_text)
}