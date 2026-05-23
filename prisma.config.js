import 'dotenv/config';
import { defineConfig } from '@prisma/config';

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: "postgresql://postgres:4015@localhost:5432/Nexamarketplace?schema=public",
  },
});