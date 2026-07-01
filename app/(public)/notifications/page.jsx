import { auth } from '@clerk/nextjs/server'
import { getNotificationsByUserId } from '@/services/notification.service'
import NotificationsPageClient from '@/components/NotificationsPageClient'
import { redirect } from 'next/navigation'

export default async function NotificationsPage() {
  const { userId } = await auth()
  if (!userId) return redirect('/sign-in')

  const notifications = await getNotificationsByUserId(userId)

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-7xl mx-auto">
        <NotificationsPageClient initial={notifications} />
      </div>
    </div>
  )
}
