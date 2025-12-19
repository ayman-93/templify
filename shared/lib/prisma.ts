/**
 * Prisma Client Singleton
 *
 * This module provides a lazy-loaded Prisma client that connects to
 * the database initialized by the Electron main process.
 *
 * IMPORTANT: In Electron, the database service initializes the PrismaClient
 * with the correct datasource URL. This module creates a proxy that
 * delegates to that singleton.
 */
import { PrismaClient } from '@prisma/client';

// Singleton client - will be set by database service
let prismaClient: PrismaClient | null = null;

/**
 * Set the Prisma client singleton
 * Called by database.service.ts after initialization
 */
export function setPrismaClient(client: PrismaClient): void {
  prismaClient = client;
}

/**
 * Get the Prisma client instance
 * @throws Error if not initialized
 */
export function getPrismaClient(): PrismaClient {
  if (!prismaClient) {
    throw new Error('Prisma client not initialized. Call initializeDatabase() first.');
  }
  return prismaClient;
}

/**
 * Check if Prisma client is initialized
 */
export function isPrismaInitialized(): boolean {
  return prismaClient !== null;
}

/**
 * Prisma client proxy - lazily resolves to the singleton
 * This allows imports at module load time before database is initialized
 */
export const prisma = new Proxy({} as PrismaClient, {
  get(_, prop) {
    if (!prismaClient) {
      throw new Error(
        `Prisma client not initialized. Attempted to access '${String(prop)}'. ` +
        `Ensure initializeDatabase() was called in main process.`
      );
    }
    return (prismaClient as unknown as Record<string | symbol, unknown>)[prop];
  },
});
