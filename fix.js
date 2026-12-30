const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const defaultProfile = await prisma.routineProfile.findFirst({
    where: { name: 'Default Profile' },
  });
  if (defaultProfile) {
    await prisma.routineDay.updateMany({
      where: { routineProfileId: { isSet: false } },
      data: { routineProfileId: defaultProfile.id },
    });
  }
  console.log('Done');
}
main();
