import 'dotenv/config'
import { createClerkClient } from '@clerk/backend'
import prisma from '../lib/prisma.js'

if (process.env.CONFIRM_STORE_IDENTITY_REPAIR !== 'RESET_VENDOR_WITHOUT_STORE') {
  throw new Error('Set CONFIRM_STORE_IDENTITY_REPAIR=RESET_VENDOR_WITHOUT_STORE to run this repair')
}

const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY })
const inconsistentUsers = await prisma.user.findMany({
  where: { role: 'VENDOR', store: null },
  select: { id: true },
})

let repaired = 0
try {
  for (const user of inconsistentUsers) {
    const clerkUser = await clerk.users.getUser(user.id)
    await clerk.users.updateUser(user.id, {
      publicMetadata: { ...clerkUser.publicMetadata, role: 'BUYER' },
    })
    await prisma.user.update({ where: { id: user.id }, data: { role: 'BUYER' } })
    repaired += 1
  }

  console.log(JSON.stringify({ candidates: inconsistentUsers.length, repaired }))
} finally {
  await prisma.$disconnect()
}
