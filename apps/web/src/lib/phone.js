import { isAdmin, isDeveloper } from "@/lib/roles";

const BRAZILIAN_PHONE = /^[1-9]{2}(?:9\d{8}|[2-8]\d{7})$/;

function nationalDigitsOf(value) {
  const digits = String(value ?? "").replace(/\D/g, "");
  const national =
    digits.length > 11 && digits.startsWith("55") ? digits.slice(2) : digits;
  return national.slice(0, 11);
}

export function formatPhone(value) {
  const digits = nationalDigitsOf(value);
  if (!digits) return "";
  if (digits.length <= 2) return `(${digits}`;

  const areaCode = digits.slice(0, 2);
  const number = digits.slice(2);
  if (number.length <= 4) return `(${areaCode}) ${number}`;

  const prefixLength = number.length === 9 ? 5 : 4;
  return `(${areaCode}) ${number.slice(0, prefixLength)}-${number.slice(prefixLength)}`;
}

export function validatePhone(value) {
  const digits = nationalDigitsOf(value);
  if (!digits) return "Informe seu número de telefone.";
  if (!BRAZILIAN_PHONE.test(digits)) {
    return "Informe um telefone válido com DDD, como (61) 99999-8888.";
  }
  return "";
}

export const asksForPhone = (credential) => !isAdmin(credential);

export const canHavePhone = (credential) => !isDeveloper(credential);

export const samePhone = (a, b) => nationalDigitsOf(a) === nationalDigitsOf(b);

export const PHONE_USAGE_HELP =
  "Seu telefone é usado para avisos importantes das suas escalas pelo WhatsApp, quando ativo na igreja e no seu perfil. Ele não é exibido para outros membros.";
