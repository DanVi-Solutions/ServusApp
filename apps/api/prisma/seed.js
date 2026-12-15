import { prisma } from "../src/config/database.js";
import { generateCredentialNumber } from "../src/modules/credentials/credential-number.js";
import { systemRepository } from "../src/modules/system/system.repository.js";
import {
  encryptTemporaryCredentialNumber,
  hashCredentialNumber,
} from "../src/shared/auth/credentialNumberHash.js";

async function ensureDeveloper() {
  const existing = await prisma.credential.findFirst({ where: { role: "DEVELOPER" } });
  if (existing) {
    console.log("Desenvolvedor já existe, nada a fazer.");
    return;
  }

  const credentialNumber = generateCredentialNumber("DEVELOPER");
  await prisma.credential.create({
    data: {
      name: process.env.SEED_DEVELOPER_NAME ?? "Desenvolvedor",
      role: "DEVELOPER",
      status: "PENDING",
      credentialNumber: null,
      credentialNumberHash: hashCredentialNumber(credentialNumber),
      credentialNumberEncrypted: encryptTemporaryCredentialNumber(credentialNumber),
      credentialNumberExpiresAt: null,
    },
  });

  console.log("Desenvolvedor criado. Guarde o código de credencial:");
  console.log(`  ${credentialNumber}`);
}

async function ensureFirstAdministrator() {
  const existing = await prisma.credential.findFirst({ where: { role: "ADMINISTRATOR" } });
  if (existing) {
    console.log("Administrador já existe, nada a fazer.");
    return;
  }

  const credentialNumber = generateCredentialNumber();
  await prisma.credential.create({
    data: {
      name: process.env.SEED_ADMIN_NAME ?? "Administrador",
      role: "ADMINISTRATOR",
      status: "PENDING",
      credentialNumber: null,
      credentialNumberHash: hashCredentialNumber(credentialNumber),
      credentialNumberEncrypted: encryptTemporaryCredentialNumber(credentialNumber),
      credentialNumberExpiresAt: null,
    },
  });

  console.log("Administrador criado. Guarde o código de credencial:");
  console.log(`  ${credentialNumber}`);
}

async function ensureCheckInQrCode() {
  const { created } = await systemRepository.ensureCheckInQrCode();
  if (created) {
    console.log("QR Code de check-in inicial criado.");
    return;
  }
  console.log("QR Code de check-in já existe, nada a fazer.");
}

async function seed() {
  await ensureDeveloper();
  await ensureFirstAdministrator();
  await ensureCheckInQrCode();
}

seed()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
