"use client";

import { AgendaEventDetailDrawer } from "@/features/agenda/components/AgendaEventDetailDrawer";
import { AgendaEventFormDrawer } from "@/features/agenda/components/AgendaEventFormDrawer";
import { AgendaExportDrawer } from "@/features/agenda/components/AgendaExportDrawer";
import { AgendaScheduleConflictsDrawer } from "@/features/agenda/components/AgendaScheduleConflictsDrawer";
import { UnavailabilityFormDrawer } from "@/features/availability/components/UnavailabilityFormDrawer";
import { DemandDetailDrawer } from "@/features/demands/components/DemandDetailDrawer";
import { DemandFormDrawer } from "@/features/demands/components/DemandFormDrawer";
import { LiturgyViewersDrawer } from "@/features/liturgy/components/LiturgyViewersDrawer";
import { ProgramBlockFormDrawer } from "@/features/liturgy/components/ProgramBlockFormDrawer";
import { ProgramControllersDrawer } from "@/features/liturgy/components/ProgramControllersDrawer";
import { ProgramCopyBlocksDrawer } from "@/features/liturgy/components/ProgramCopyBlocksDrawer";
import { ProgramCreateDrawer } from "@/features/liturgy/components/ProgramCreateDrawer";
import { ProgramNoticeDrawer } from "@/features/liturgy/components/ProgramNoticeDrawer";
import { ProgramSettingsDrawer } from "@/features/liturgy/components/ProgramSettingsDrawer";
import { ReturnScreenFormDrawer } from "@/features/liturgy/components/ReturnScreenFormDrawer";
import { ReturnScreenReservationsDrawer } from "@/features/liturgy/components/ReturnScreenReservationsDrawer";
import { MinistryAssignLeaderDrawer } from "@/features/ministries/components/MinistryAssignLeaderDrawer";
import { MinistryFormDrawer } from "@/features/ministries/components/MinistryFormDrawer";
import { ParticipantFormDrawer } from "@/features/participants/components/ParticipantFormDrawer";
import { RecurringEventFormDrawer } from "@/features/recurring-events/components/RecurringEventFormDrawer";
import { AutoAssignDrawer } from "@/features/schedules/components/AutoAssignDrawer";
import { PublishBatchDrawer } from "@/features/schedules/components/PublishBatchDrawer";
import { ReplaceDeclinedDrawer } from "@/features/schedules/components/ReplaceDeclinedDrawer";
import { ScheduleFormDrawer } from "@/features/schedules/components/ScheduleFormDrawer";
import { SubScheduleFormDrawer } from "@/features/schedules/components/SubScheduleFormDrawer";
import { SubstitutionDrawer } from "@/features/schedules/components/SubstitutionDrawer";
import { SongCopySetDrawer } from "@/features/songs/components/SongCopySetDrawer";
import { SongLyricsDrawer } from "@/features/songs/components/SongLyricsDrawer";
import { SongPickerDrawer } from "@/features/songs/components/SongPickerDrawer";
import { UpcomingSetlistsDrawer } from "@/features/songs/components/UpcomingSetlistsDrawer";

export function WorkspaceRightDrawerHost({ activeDrawer, onCloseDrawer }) {
  if (!activeDrawer?.type) return null;

  const { type, key, payload = {} } = activeDrawer;
  const handleClose = () => onCloseDrawer?.(key);

  switch (type) {
    case "agenda-export":
      return (
        <AgendaExportDrawer
          key={key}
          events={payload.events}
          minDate={payload.minDate}
          maxDate={payload.maxDate}
          onClose={handleClose}
        />
      );
    case "agenda-event-detail":
      return (
        <AgendaEventDetailDrawer
          key={key}
          event={payload.event}
          onEdit={payload.onEdit}
          onClose={handleClose}
        />
      );
    case "agenda-event-form":
      return (
        <AgendaEventFormDrawer
          key={key}
          mode={payload.mode}
          event={payload.event}
          window={payload.window}
          onSaved={payload.onSaved}
          onClose={handleClose}
        />
      );
    case "agenda-schedule-conflicts":
      return (
        <AgendaScheduleConflictsDrawer
          key={key}
          conflicts={payload.conflicts}
          onResolved={payload.onResolved}
          onClose={handleClose}
        />
      );
    case "unavailability-form":
      return (
        <UnavailabilityFormDrawer
          key={key}
          unavailability={payload.unavailability}
          existing={payload.existing}
          onSaved={payload.onSaved}
          onClose={handleClose}
        />
      );
    case "demand-detail":
      return (
        <DemandDetailDrawer
          key={key}
          demand={payload.demand}
          onRequestDelete={payload.onRequestDelete}
          onClose={handleClose}
        />
      );
    case "demand-form":
      return (
        <DemandFormDrawer
          key={key}
          mode={payload.mode}
          demand={payload.demand}
          defaultDepartmentId={payload.defaultDepartmentId}
          onClose={handleClose}
        />
      );
    case "ministry-form":
      return (
        <MinistryFormDrawer
          key={key}
          mode={payload.mode}
          ministry={payload.ministry}
          onClose={handleClose}
        />
      );
    case "ministry-assign":
      return (
        <MinistryAssignLeaderDrawer
          key={key}
          ministryId={payload.ministryId}
          onClose={handleClose}
        />
      );
    case "participant-form":
      return (
        <ParticipantFormDrawer
          key={key}
          mode={payload.mode}
          participant={payload.participant}
          preset={payload.preset}
          onCreated={payload.onCreated}
          onClose={handleClose}
        />
      );
    case "recurring-event-form":
      return (
        <RecurringEventFormDrawer
          key={key}
          mode={payload.mode}
          event={payload.event}
          onClose={handleClose}
        />
      );
    case "substitution":
      return (
        <SubstitutionDrawer
          key={key}
          request={payload.request}
          onClose={handleClose}
        />
      );
    case "schedule-form":
      return (
        <ScheduleFormDrawer
          key={key}
          mode={payload.mode}
          event={payload.event}
          scheduleWindow={payload.scheduleWindow}
          onClose={handleClose}
        />
      );
    case "sub-schedule-form":
      return (
        <SubScheduleFormDrawer
          key={key}
          mode={payload.mode}
          parentSchedule={payload.parentSchedule}
          subSchedule={payload.subSchedule}
          existingSubSchedules={payload.existingSubSchedules}
          scheduleWindow={payload.scheduleWindow}
          onClose={handleClose}
        />
      );
    case "replace-declined":
      return (
        <ReplaceDeclinedDrawer
          key={key}
          event={payload.event}
          person={payload.person}
          onClose={handleClose}
        />
      );
    case "auto-assign":
      return (
        <AutoAssignDrawer
          key={key}
          schedules={payload.schedules}
          onClose={handleClose}
        />
      );
    case "publish-batch":
      return (
        <PublishBatchDrawer
          key={key}
          kind={payload.kind}
          items={payload.items}
          publishItems={payload.publishItems}
          onPublished={payload.onPublished}
          onClose={handleClose}
        />
      );
    case "song-picker":
      return (
        <SongPickerDrawer
          key={key}
          mode={payload.mode}
          schedule={payload.schedule}
          song={payload.song}
          onSaved={payload.onSaved}
          onClose={handleClose}
        />
      );
    case "song-lyrics":
      return (
        <SongLyricsDrawer
          key={key}
          schedule={payload.schedule}
          song={payload.song}
          canManage={Boolean(payload.canManage)}
          onClose={handleClose}
        />
      );
    case "song-copy-set":
      return (
        <SongCopySetDrawer
          key={key}
          sourceSchedule={payload.sourceSchedule}
          targetSchedules={payload.targetSchedules}
          onClose={handleClose}
        />
      );
    case "song-upcoming-setlists":
      return (
        <UpcomingSetlistsDrawer
          key={key}
          schedules={payload.schedules}
          selectedScheduleId={payload.selectedScheduleId}
          onSelectSchedule={payload.onSelectSchedule}
          onClose={handleClose}
        />
      );
    case "return-screen-form":
      return (
        <ReturnScreenFormDrawer
          key={key}
          screen={payload.screen}
          onSaved={payload.onSaved}
          onClose={handleClose}
        />
      );
    case "return-screen-reservations":
      return (
        <ReturnScreenReservationsDrawer
          key={key}
          screen={payload.screen}
          onClose={handleClose}
        />
      );
    case "program-create":
      return (
        <ProgramCreateDrawer
          key={key}
          onCreated={payload.onCreated}
          onClose={handleClose}
        />
      );
    case "program-settings":
      return (
        <ProgramSettingsDrawer
          key={key}
          program={payload.program}
          onSaved={payload.onSaved}
          onClose={handleClose}
        />
      );
    case "program-block-form":
      return (
        <ProgramBlockFormDrawer
          key={key}
          programId={payload.programId}
          block={payload.block}
          onSaved={payload.onSaved}
          onClose={handleClose}
        />
      );
    case "program-copy-blocks":
      return (
        <ProgramCopyBlocksDrawer
          key={key}
          targetProgram={payload.targetProgram}
          onCopied={payload.onCopied}
          onClose={handleClose}
        />
      );
    case "program-notice":
      return (
        <ProgramNoticeDrawer
          key={key}
          program={payload.program}
          onSaved={payload.onSaved}
          onClose={handleClose}
        />
      );
    case "liturgy-viewers":
      return (
        <LiturgyViewersDrawer
          key={key}
          program={payload.program}
          onChanged={payload.onChanged}
          onClose={handleClose}
        />
      );
    case "program-controllers":
      return (
        <ProgramControllersDrawer
          key={key}
          program={payload.program}
          presenceStore={payload.presenceStore}
          onClose={handleClose}
        />
      );
    default:
      return null;
  }
}
