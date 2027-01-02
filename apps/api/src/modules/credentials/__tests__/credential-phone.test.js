import { describe, expect, jest, test } from "@jest/globals";

process.env.NODE_ENV ??= "test";
process.env.DATABASE_URL ??= "postgresql://postgres:postgres@localhost:5432/midiasbn_test";
process.env.JWT_SECRET ??= "test-jwt-secret-with-more-than-32-characters";
process.env.CREDENTIAL_NUMBER_SECRET ??= "test-credential-secret-with-more-than-32-characters";

jest.mock("jose", () => ({ SignJWT: class {}, jwtVerify: async () => ({ payload: {} }) }));

const { ROLES } = require("../../../shared/auth/roles.js");
const { createCredentialsService } = require("../credentials.service.js");

const actor = (role) => ({ id: `${role}-1`, name: role, role, status: "ACTIVE", departmentIds: [] });

function serviceWithStoredCredential() {
  const repository = {
    update: jest.fn(async (id, data) => ({ id, name: "Ana", username: "ana", role: ROLES.VOLUNTEER, ...data })),
  };
  return { service: createCredentialsService({ repository }), repository };
}

describe("phone number by role", () => {
  test("members must give a phone on first access", async () => {
    const { service } = serviceWithStoredCredential();

    await expect(service.firstAccess(actor(ROLES.VOLUNTEER), { username: "ana" })).rejects.toMatchObject({
      statusCode: 422,
      message: "Informe o número de telefone",
    });
  });

  test("DEVELOPER cannot give a phone or WhatsApp preference", async () => {
    const { service, repository } = serviceWithStoredCredential();

    await expect(
      service.firstAccess(actor(ROLES.DEVELOPER), { username: "dev", phone: "+5561999998888" }),
    ).rejects.toMatchObject({ statusCode: 422 });
    await expect(service.updateMe(actor(ROLES.DEVELOPER), { phone: "+5561999998888" })).rejects.toMatchObject({
      statusCode: 422,
    });
    await expect(
      service.updateMe(actor(ROLES.DEVELOPER), { whatsappNotificationsEnabled: false }),
    ).rejects.toMatchObject({ statusCode: 422 });
    expect(repository.update).not.toHaveBeenCalled();
  });

  test("ADMINISTRATOR has optional phone and can manage WhatsApp preference", async () => {
    const activateWithHashedNumber = jest.fn(async (id, _hash, data) => ({
      id,
      name: "Admin",
      username: data.username,
      role: ROLES.ADMINISTRATOR,
      phone: data.phone ?? null,
    }));
    const repository = {
      activateWithHashedNumber,
      isUsernameTaken: jest.fn(async () => false),
      update: jest.fn(async (id, data) => ({
        id,
        name: "Admin",
        username: "admin",
        role: ROLES.ADMINISTRATOR,
        ...data,
      })),
    };
    const service = createCredentialsService({ repository });

    await expect(service.firstAccess(actor(ROLES.ADMINISTRATOR), { username: "admin" })).resolves.toMatchObject({
      role: ROLES.ADMINISTRATOR,
      phone: null,
    });

    const updated = await service.updateMe(actor(ROLES.ADMINISTRATOR), {
      phone: "+5561999998888",
      whatsappNotificationsEnabled: false,
    });
    expect(repository.update).toHaveBeenCalledWith(`${ROLES.ADMINISTRATOR}-1`, {
      phone: "+5561999998888",
      whatsappNotificationsEnabled: false,
    });
    expect(updated.phone).toBe("+5561999998888");
    expect(updated.whatsappNotificationsEnabled).toBe(false);
  });

  test("members can change their phone in the profile", async () => {
    const { service, repository } = serviceWithStoredCredential();

    const updated = await service.updateMe(actor(ROLES.VOLUNTEER), { phone: "+5561999998888" });

    expect(repository.update).toHaveBeenCalledWith(`${ROLES.VOLUNTEER}-1`, { phone: "+5561999998888" });
    expect(updated.phone).toBe("+5561999998888");
  });
});
