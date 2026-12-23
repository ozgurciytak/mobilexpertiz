import { PrismaClient } from '@prisma/client';

// PrismaClient tek instance olarak tutulur (connection pool için)
const globalForPrisma = global as unknown as { prisma: PrismaClient };

const createPrismaClient = () =>
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

export const prisma = globalForPrisma.prisma || createPrismaClient();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
