import 'dotenv/config'
import { defineConfig, env } from 'prisma/config'

const dbUrl = env('DIRECT_URL', '') || env('DATABASE_URL', '') || 'postgresql://placeholder:placeholder@localhost:5432/placeholder?schema=public'

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    url: dbUrl,
  },
})