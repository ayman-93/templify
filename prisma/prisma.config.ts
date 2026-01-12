import path from 'path';
import { defineConfig } from 'prisma/config';

/**
 * Prisma configuration for Templify
 * Used for CLI operations (generate, migrate)
 * Runtime database connection is handled in database.service.ts
 */
export default defineConfig({
  earlyAccess: true,
  schema: path.join(__dirname, 'schema.prisma'),
  migrate: {
    development: {
      url: 'file:./dev.db',
    },
  },
});
