import { z } from "zod";
import { programStatus, screenFeed } from "../liturgy/liturgy.responses.js";

const uuid = z.uuid();
const dateTime = z.iso.datetime();

export const returnScreen = z.object({
  id: uuid,
  name: z.string(),
  token: z.string().meta({ description: "Código do link fixo da tela (`/retorno/<token>`)" }),
  status: z
    .enum(["FREE", "IN_USE"])
    .meta({ description: "IN_USE: exibindo uma programação agora; FREE: sem programação no momento" }),
  isLive: z.boolean().meta({ description: "true quando a tela está com uma programação iniciada no modo ao vivo" }),
  connectedDisplays: z.number().int().meta({ description: "Quantas telas estão com o link aberto agora" }),
  program: z
    .object({ id: uuid, name: z.string() })
    .nullable()
    .meta({ description: "Programação exibida agora" }),
  reservations: z
    .array(
      z.object({
        programId: uuid,
        name: z.string(),
        status: programStatus,
        startsAt: dateTime,
        endsAt: dateTime,
        leadMinutes: z.number().int(),
        from: dateTime,
        until: dateTime,
        inUse: z.boolean(),
      }),
    )
    .meta({ description: "Reservas atuais e futuras da tela, em ordem de início" }),
  createdAt: dateTime,
  updatedAt: dateTime,
});

export const returnScreenListResponse = z.object({
  canManage: z.boolean(),
  hasLiturgyDepartment: z.boolean(),
  items: z.array(returnScreen),
  serverNow: dateTime,
});

export const returnScreenFeedResponse = screenFeed;
