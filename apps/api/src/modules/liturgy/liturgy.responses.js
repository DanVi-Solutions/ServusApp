import { z } from "zod";

const uuid = z.uuid();

export const liturgyTimerStatus = z.enum(["IDLE", "RUNNING", "PAUSED", "FINISHED"]);

export const liturgyBlock = z.object({
  id: uuid,
  liturgyId: uuid,
  position: z.number().int(),
  title: z.string(),
  durationSeconds: z.number().int(),
  responsible: z.string().nullable(),
  notes: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const liturgyData = z.object({
  id: uuid,
  scheduleId: uuid,
  published: z.boolean(),
  timerStatus: liturgyTimerStatus,
  activeBlockId: uuid.nullable(),
  blockStartedAt: z.iso.datetime().nullable(),
  blockElapsedSeconds: z.number().int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  blocks: z.array(liturgyBlock),
});

export const liturgyScheduleSummary = z.object({
  id: uuid,
  name: z.string(),
  description: z.string().nullable(),
  scheduleAt: z.iso.datetime(),
  department: z.object({
    id: uuid,
    name: z.string(),
    hasLiturgy: z.boolean(),
  }),
  liturgy: liturgyData.nullable(),
});

export const liturgyListResponse = z.object({
  canManage: z.boolean(),
  canAuthorizeViewers: z.boolean(),
  department: z
    .object({
      id: uuid,
      name: z.string(),
      hasLiturgy: z.boolean(),
    })
    .nullable(),
  schedules: z.array(liturgyScheduleSummary),
  serverNow: z.iso.datetime(),
});

export const liturgyViewerItem = z.object({
  id: uuid,
  name: z.string(),
  username: z.string().nullable(),
  role: z.string(),
  canViewLiturgy: z.boolean(),
  isProgrammerByDepartment: z.boolean(),
  departments: z.array(z.object({ id: uuid, name: z.string(), hasLiturgy: z.boolean() })),
});

export const liturgyViewerListResponse = z.array(liturgyViewerItem);

export const liturgyViewerUpdatedResponse = z.object({
  id: uuid,
  name: z.string(),
  username: z.string().nullable(),
  role: z.string(),
  canViewLiturgy: z.boolean(),
});

export const liturgyDetailResponse = z.object({
  canManage: z.boolean(),
  schedule: z.object({
    id: uuid,
    name: z.string(),
    description: z.string().nullable(),
    scheduleAt: z.iso.datetime(),
    department: z.object({
      id: uuid,
      name: z.string(),
      hasLiturgy: z.boolean(),
    }),
  }),
  liturgy: liturgyData.nullable(),
  serverNow: z.iso.datetime(),
});

export const publicLiturgyItem = z.object({
  schedule: z.object({
    id: uuid,
    name: z.string(),
    description: z.string().nullable(),
    scheduleAt: z.iso.datetime(),
  }),
  liturgy: liturgyData,
});

export const publicLiturgyListResponse = z.object({
  items: z.array(publicLiturgyItem),
  serverNow: z.iso.datetime(),
});

export const publicLiturgyDetailResponse = z.object({
  schedule: z.object({
    id: uuid,
    name: z.string(),
    description: z.string().nullable(),
    scheduleAt: z.iso.datetime(),
  }),
  liturgy: liturgyData,
  serverNow: z.iso.datetime(),
});
