import 'dotenv/config'
import prisma from '../lib/prisma.js'

try {
  const [users, stores, adminStores] = await Promise.all([
    prisma.user.findMany({
      select: { id: true, email: true, role: true, store: { select: { id: true } } },
    }),
    prisma.store.findMany({ select: { id: true, userId: true, email: true } }),
    prisma.store.findMany({
      include: {
        user: { select: { id: true, name: true, email: true } },
        landlordVerification: true,
      },
    }),
  ])

  const usersByEmail = new Map()
  for (const user of users) {
    const email = user.email.trim().toLowerCase()
    if (!email) continue
    usersByEmail.set(email, [...(usersByEmail.get(email) || []), user])
  }

  const result = {
    users: users.length,
    stores: stores.length,
    adminStoresQuery: adminStores.length,
    vendorWithoutStore: users.filter((user) => user.role === 'VENDOR' && !user.store).length,
    buyerWithStore: users.filter((user) => user.role === 'BUYER' && user.store).length,
    emailOwnerMismatches: stores.filter((store) =>
      (usersByEmail.get(store.email.trim().toLowerCase()) || []).some((user) => user.id !== store.userId),
    ).length,
    duplicateUserEmails: [...usersByEmail.values()].filter((matches) => matches.length > 1).length,
  }

  console.log(JSON.stringify(result, null, 2))
} finally {
  await prisma.$disconnect()
}
