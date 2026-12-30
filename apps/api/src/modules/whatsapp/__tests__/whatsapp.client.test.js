import { describe, expect, jest, test } from "@jest/globals";

process.env.NODE_ENV ??= "test";
process.env.DATABASE_URL ??= "postgresql://postgres:postgres@localhost:5432/midiasbn_test";
process.env.JWT_SECRET ??= "test-jwt-secret-with-more-than-32-characters";
process.env.CREDENTIAL_NUMBER_SECRET ??= "test-credential-secret-with-more-than-32-characters";

const { createWhatsAppClient } = require("../whatsapp.client.js");

const credentials = { WHATSAPP_ACCESS_TOKEN: "token", WHATSAPP_PHONE_NUMBER_ID: "123" };

function createClient(overrides = {}) {
  const fetchImpl = jest.fn(async () => ({ ok: true, json: async () => ({ messages: [{ id: "wamid.1" }] }) }));
  return { fetchImpl, client: createWhatsAppClient({ fetchImpl, envConfig: { ...credentials, ...overrides } }) };
}

const sendTo = (client, to) =>
  client.sendTemplateMessage({ to, templateName: "servus_nova_escala", bodyParameters: [] });

describe("createWhatsAppClient", () => {
  test.each(["+5561999998888", "5561999998888", "+55 (61) 99999-8888"])(
    "sends %s in international format so Meta does not prepend the country code",
    async (phone) => {
      const { client, fetchImpl } = createClient();

      await expect(sendTo(client, phone)).resolves.toMatchObject({ ok: true, providerMessageId: "wamid.1" });

      expect(JSON.parse(fetchImpl.mock.calls[0][1].body).to).toBe("+5561999998888");
    },
  );

  test("uses Graph API v27.0 by default and accepts an override", async () => {
    const standard = createClient();
    await sendTo(standard.client, "+5561999998888");
    expect(standard.fetchImpl.mock.calls[0][0]).toBe("https://graph.facebook.com/v27.0/123/messages");

    const overridden = createClient({ WHATSAPP_API_VERSION: "v28.0" });
    await sendTo(overridden.client, "+5561999998888");
    expect(overridden.fetchImpl.mock.calls[0][0]).toContain("/v28.0/");
  });

  test("does not call Meta without a phone number", async () => {
    const { client, fetchImpl } = createClient();
    await expect(sendTo(client, "")).resolves.toMatchObject({ ok: false, errorCode: "INVALID_PHONE" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
