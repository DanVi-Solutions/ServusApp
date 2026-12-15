import { z } from "zod";

const session = z.object({
  id: z.uuid().meta({ description: "ID da sessão. Use em `DELETE /sessions/{sessionId}`." }),
  userAgent: z.string().nullable().meta({
    description: "Navegador ou app que abriu a sessão. Útil para a pessoa reconhecer o dispositivo.",
    example: "Mozilla/5.0 (Linux; Android 14) Chrome/130.0",
  }),
  startedAt: z.iso.datetime().meta({ description: "Quando a pessoa entrou neste dispositivo." }),
  lastActiveAt: z.iso.datetime().meta({
    description: "Último uso do dispositivo (última renovação da sessão, ou a entrada se ainda não renovou).",
  }),
  expiresAt: z.iso.datetime().meta({ description: "Quando a sessão expira se não for renovada." }),
  mobile: z.boolean().meta({ description: "`true` se a sessão veio de um celular (só celulares podem ser o principal)." }),
  deviceName: z.string().nullable().meta({
    description: "Nome dado pela pessoa ao dispositivo. `null` usa o nome automático, montado a partir de `userAgent`.",
  }),
});

export const mySessions = z.array(
  session.extend({
    current: z.boolean().meta({ description: "`true` para a sessão que fez esta requisição (este dispositivo)." }),
    primary: z.boolean().meta({ description: "`true` para o celular principal, o único que gerencia os dispositivos." }),
  }),
);

export const sessions = z.array(session);

export const currentSession = z.object({
  id: z.uuid().meta({ description: "ID da sessão deste dispositivo." }),
  mobile: z.boolean().meta({ description: "`true` se este dispositivo é um celular." }),
  primary: z.boolean().meta({ description: "`true` se este dispositivo é o celular principal." }),
  primaryUserAgent: z.string().nullable().meta({
    description: "Navegador do celular principal atual, para mostrar o nome dele. `null` se não houver celular conectado.",
  }),
  primaryDeviceName: z.string().nullable().meta({
    description: "Nome dado pela pessoa ao celular principal, se houver.",
  }),
  canBecomePrimary: z.boolean().meta({
    description:
      "`true` se este celular acabou de entrar (há menos de 10 minutos) e não é o principal: o app deve perguntar " +
      "se a pessoa quer transferir o celular principal para ele.",
  }),
});

export const endedSessions = z.object({
  ended: z.number().int().meta({ description: "Quantidade de sessões encerradas." }),
});
