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

  test.each([ROLES.ADMINISTRATOR, ROLES.DEVELOPER])("%s does not give a phone", async (role) => {
    const { service, repository } = serviceWithStoredCredential();

    await expect(service.firstAccess(actor(role), { username: "admin", phone: "+5561999998888" })).rejects.toMatchObject({
      statusCode: 422,
    });
    await expect(service.updateMe(actor(role), { phone: "+5561999998888" })).rejects.toMatchObject({ statusCode: 422 });
    expect(repository.update).not.toHaveBeenCalled();
  });

  test("members can change their phone in the profile", async () => {
    const { service, repository } = serviceWithStoredCredential();

    const updated = await service.updateMe(actor(ROLES.VOLUNTEER), { phone: "+5561999998888" });

    expect(repository.update).toHaveBeenCalledWith(`${ROLES.VOLUNTEER}-1`, { phone: "+5561999998888" });
    expect(updated.phone).toBe("+5561999998888");
  });
});
