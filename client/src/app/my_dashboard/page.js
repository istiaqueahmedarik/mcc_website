
import { get_uncached_with_token } from '@/lib/action'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import MyDashboardClient from './MyDashboardClient'

export default async function MyDashboard() {
  const cookieStore = await cookies()
  const token = cookieStore.get('token')?.value
  if(!token) redirect('/login')
  const user = await get_uncached_with_token('auth/user/profile')
  if(!user?.result?.[0]) redirect('/login')
  
  return <MyDashboardClient user={user.result[0]} />
}
