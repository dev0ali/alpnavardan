import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
const key = 'weatherTranslateProvider';
const existing = await prisma.setting.findUnique({ where: { key } });
if (existing) {
  await prisma.setting.update({ where: { key }, data: { value: 'google' } });
  console.log('updated:', existing.value, '-> google');
} else {
  await prisma.setting.create({ data: { key, value: 'google' } });
  console.log('created: google');
}
const row = await prisma.setting.findUnique({ where: { key } });
console.log('now:', row.value);
await prisma.$disconnect();
