import 'dotenv/config';
import prisma from '../lib/prisma.js'

async function main(){
  const ts = Date.now();
  const email = `test+${ts}@example.com`;
  try {
    const user = await prisma.user.create({
      data: {
        name: 'Test User Automation',
        email,
      }
    });

    const store = await prisma.store.create({
      data: {
        userId: user.id,
        name: 'Test Store 2026',
        username: `test-store-${ts}`,
        description: 'Automated test store created during Stage 1 smoke tests',
        status: 'active',
        isActive: true,
        logo: '',
        email: user.email,
        contact: '0719802774',
        address: 'Test address, Dev'
      }
    });

    console.log('Created user:', { id: user.id, email: user.email });
    console.log('Created store:', { id: store.id, name: store.name, username: store.username });
  } catch (err) {
    console.error('Error creating test store:', err.message || err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
