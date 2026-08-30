import { auth } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';

export default async function OrganizerLayout({ children }) {
  const { userId } = await auth();

  if (!userId) {
    redirect('/sign-in?redirect_url=/organizer/dashboard');
  }

  return <>{children}</>;
}
