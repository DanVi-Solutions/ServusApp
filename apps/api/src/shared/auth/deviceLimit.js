import { AppError } from "../errors/AppError.js";
import { isAdmin } from "./roles.js";

export const MAX_DEVICES = 4;

export const deviceLimitFor = (credential) => (isAdmin(credential) ? null : MAX_DEVICES);

export const deviceLimitError = (message) =>
  AppError.conflict(message, { code: "DEVICE_LIMIT", maxDevices: MAX_DEVICES });

export const LOGIN_DEVICE_LIMIT_MESSAGE =
  `Você já está conectado em ${MAX_DEVICES} dispositivos. Para entrar neste, desconecte um deles em ` +
  "Meus dispositivos, no seu celular principal.";

export const CONNECT_DEVICE_LIMIT_MESSAGE =
  `Você já está conectado em ${MAX_DEVICES} dispositivos. Desconecte um deles antes de conectar outro.`;
