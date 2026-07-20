import prisma from '../lib/prisma.js';

console.log('Prisma client constructor:', prisma.constructor.name);
console.log('Prisma client keys:', Object.keys(prisma));
console.log('Institution accessible:', 'institution' in prisma, typeof prisma.institution);
if ('institution' in prisma) {
  const instModel = prisma.institution;
  console.log('Institution keys:', Object.keys(instModel));
  console.log('Institution fields property type:', typeof instModel.fields, instModel.fields ? Object.keys(instModel.fields) : undefined);
  if (instModel.fields) {
    console.log('Institution field names:', instModel.fields.map((f) => f.name));
  }
}

const models = prisma._dmmf?.datamodel?.models || prisma._baseDmmf?.datamodel?.models;
console.log('dmmf models present?', !!models);
if (models) {
  console.log('dmmf model count:', models.length);
  const inst = models.find((m) => m.name === 'Institution');
  console.log('Institution model object:', inst);
  if (inst?.fields) {
    console.log('Institution fields names:', inst.fields.map((f) => f.name));
  }
}
await prisma.$disconnect();
