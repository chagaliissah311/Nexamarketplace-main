import 'dotenv/config';
import pg from 'pg';

const { Client } = pg;

async function testOrganizerQuery() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL || process.env.DIRECT_URL,
    ssl: { rejectUnauthorized: false },
  });

  try {
    await client.connect();

    // Test the exact query from findOrganizerWorkspace
    const q = `
      SELECT id, name FROM "Store" WHERE "userId" = 'user_3FH6Fy8GLt7SjkaYZ3ko50AsYb5' LIMIT 1;
    `;

    const res = await client.query(q);
    console.log('Store query result:', JSON.stringify(res.rows, null, 2));

    if (res.rows.length === 0) {
      console.log('No store found for this user. Testing empty result handling...');
      console.log('Expected: getOrganizerDashboard returns empty analytics payload');
    } else {
      const storeId = res.rows[0].id;
      console.log('Store found:', storeId);

      // Test event query
      const eventQ = `
        SELECT 
          id, title, storeId, status, 
          category, heroImage, startsAt
        FROM "Event" 
        WHERE "storeId" = $1 
        ORDER BY "startsAt" DESC 
        LIMIT 5;
      `;

      const eventRes = await client.query(eventQ, [storeId]);
      console.log('Event query result:', JSON.stringify(eventRes.rows, null, 2));

      if (eventRes.rows.length > 0) {
        console.log('✅ Event.category column is present and queryable!');
        console.log('✅ The schema fix resolved the missing column issue.');
      }
    }
  } catch (err) {
    console.error('ERROR:', err.message);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}

await testOrganizerQuery();
