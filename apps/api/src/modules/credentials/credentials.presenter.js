export function toPublicCredential(credential) {
  if (!credential) return credential;
  const { departmentIds, credentialNumber, phone, whatsappNotificationsEnabled, ...publicCredential } = credential;
  return publicCredential;
}

export const withCredentialNumber = (credential, credentialNumber = credential.credentialNumber) => ({
  ...toPublicCredential(credential),
  credentialNumber,
});

export const withOwnPhone = (credential, presented) => ({
  ...presented,
  phone: credential.phone ?? null,
  whatsappNotificationsEnabled: credential.whatsappNotificationsEnabled ?? true,
});
