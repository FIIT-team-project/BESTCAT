'use server'

import { sendTableNotification } from '@/features/judging-queue/notifications/sms'

export async function notifyTableAction(data: {
  phone: string
  user_name: string
  cat_name: string
  table_id: string | number
}) {
  return await sendTableNotification(data)
}
