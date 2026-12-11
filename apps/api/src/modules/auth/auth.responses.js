import { z } from "zod";
import { ROLE_LIST } from "../../shared/auth/roles.js";

const sessionCredential = z.object({
  id: z.uuid(),
  name: z.string(),
  username: z.string().nullable(),
  status: z.enum(["ACTIVE", "INACTIVE", "PENDING", "RECOVERING"]),
  role: z.enum(ROLE_LIST),
});

export const session = z.object({
  accessToken: z.string().meta({
    description: "Envie no cabeçalho `Authorization: Bearer <accessToken>`. Vale 15 minutos.",
  }),
  refreshToken: z.string().meta({
    description: "Guarde com segurança. Serve para renovar a sessão (`POST /auth/refresh`). Vale 30 dias.",
  }),
  refreshTokenExpiresAt: z.iso.datetime(),
  credential: sessionCredential.meta({
    description: "Se `status` for PENDING ou RECOVERING, leve a pessoa para concluir o primeiro acesso ou a recuperação.",
  }),
});

export const qrLoginStarted = z.object({
  qrCode: z.string().meta({ description: "Conteúdo a ser exibido como QR Code na tela de login." }),
  pollToken: z.string().meta({
    description: "Segredo deste navegador para acompanhar o pedido em `POST /auth/qr-login/status`. Não exiba.",
  }),
  expiresAt: z.iso.datetime().meta({ description: "Quando o QR Code deixa de valer (2 minutos)." }),
});

export const qrLoginStatus = z.object({
  status: z.enum(["PENDING", "APPROVED", "EXPIRED"]).meta({
    description: "`PENDING` = aguardando o celular; `APPROVED` = login feito; `EXPIRED` = gere outro QR Code.",
  }),
  expiresAt: z.iso.datetime().optional().meta({ description: "Validade do QR Code, enquanto `PENDING`." }),
  session: session.optional().meta({ description: "Tokens da nova sessão, só quando `APPROVED`." }),
});

export const qrLoginPreview = z.object({
  userAgent: z.string().nullable().meta({ description: "Navegador que pediu o login, para a pessoa conferir." }),
  expiresAt: z.iso.datetime(),
});
