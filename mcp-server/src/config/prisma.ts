import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient({
  log: [
    { emit: 'event', level: 'error' },
    { emit: 'event', level: 'warn' },
  ],
});

export async function disconnectPrisma(): Promise<void> {
  await prisma.$disconnect();
}
