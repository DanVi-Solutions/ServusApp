"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { usePrivateWorkspace } from "@/components/layout/PrivateWorkspaceContext";
import { useToast } from "@/components/ui/ToastProvider";
import {
  AlertCircleIcon,
  ClockIcon,
  EyeIcon,
  ListIcon,
  MusicIcon,
  PlayIcon,
  SearchIcon,
  SquareIcon,
} from "@/components/ui/icons";
import {
  APP_TIME_ZONE,
  extractDateAndTimeInZone,
  formatScheduleDateDisplay,
  getTodayIsoInZone,
} from "@/features/schedules/utils/scheduleDates";
import {
  getSongPreviewUrl,
  listUpcomingWorshipSongs,
} from "@/features/songs/services/songsService";
import { isAdmin } from "@/lib/roles";
import { SongCoverArt, formatSongDuration } from "./SongCoverArt";
import { SongsSkeleton } from "./SongsSkeleton";
import styles from "./SongsView.module.css";

function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

const SCHEDULE_QUERY_PARAM = "schedule";

export function SongsView() {
  const {
    currentUser,
    departments,
    openWorkspaceDrawer,
    songsVersion,
    schedulesVersion,
    syncVersion,
  } = usePrivateWorkspace();
  const toast = useToast();
  const userIsAdmin = isAdmin(currentUser);

  const searchInputId = useId();
  const fetchSeqRef = useRef(0);
  const audioRef = useRef(null);
  const previewCacheRef = useRef(new Map());

  const [musicDepartment, setMusicDepartment] = useState(null);
  const [upcomingSchedules, setUpcomingSchedules] = useState([]);
  const requestedScheduleId = useSearchParams().get(SCHEDULE_QUERY_PARAM) || "";
  const [selectedScheduleId, setSelectedScheduleId] =
    useState(requestedScheduleId);
  const [appliedRequestId, setAppliedRequestId] = useState(requestedScheduleId);
  if (requestedScheduleId !== appliedRequestId) {
    setAppliedRequestId(requestedScheduleId);
    if (requestedScheduleId) setSelectedScheduleId(requestedScheduleId);
  }
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [playingSongId, setPlayingSongId] = useState("");
  const [loadingPreviewSongId, setLoadingPreviewSongId] = useState("");

  const stopPreview = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setPlayingSongId("");
  }, []);

  useEffect(() => stopPreview, [stopPreview]);

  useEffect(() => {
    if (!requestedScheduleId) return;
    const url = new URL(window.location.href);
    url.searchParams.delete(SCHEDULE_QUERY_PARAM);
    window.history.replaceState(null, "", url);
  }, [requestedScheduleId]);

  const loadUpcoming = useCallback(async ({ silent = false } = {}) => {
    const reqId = ++fetchSeqRef.current;
    if (!silent) {
      setIsLoading(true);
      setLoadError("");
    }
    const res = await listUpcomingWorshipSongs();
    if (reqId !== fetchSeqRef.current) return;
    setIsLoading(false);

    if (res.ok && res.data && Array.isArray(res.data.schedules)) {
      setMusicDepartment(res.data.musicDepartment ?? null);
      setUpcomingSchedules(res.data.schedules);
      setLoadError("");
    } else if (!silent) {
      setLoadError(
        res.error || "Não foi possível carregar as músicas do próximo culto.",
      );
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadUpcoming({
        silent: songsVersion > 0 || schedulesVersion > 0 || syncVersion > 0,
      });
    }, 0);
    return () => {
      window.clearTimeout(timer);
    };
  }, [loadUpcoming, schedulesVersion, songsVersion, syncVersion]);

  const hasConfiguredMusicDepartment = useMemo(
    () =>
      Boolean(musicDepartment) ||
      departments.some((dept) => Boolean(dept?.hasSongs)),
    [departments, musicDepartment],
  );

  const resolvedMusicDepartmentName = useMemo(() => {
    if (musicDepartment?.name) return musicDepartment.name;
    return departments.find((dept) => Boolean(dept?.hasSongs))?.name || "";
  }, [departments, musicDepartment]);

  const todayIso = useMemo(() => getTodayIsoInZone(APP_TIME_ZONE), []);

  const schedulesWithSongs = useMemo(
    () =>
      upcomingSchedules
        .filter((item) => (item.songs?.length ?? 0) > 0)
        .map((item) => ({
          ...item,
          dateIso: extractDateAndTimeInZone(item.scheduleAt, APP_TIME_ZONE)
            .dateIso,
        }))
        .sort((a, b) => Date.parse(a.scheduleAt) - Date.parse(b.scheduleAt)),
    [upcomingSchedules],
  );

  const todaySchedules = useMemo(
    () => schedulesWithSongs.filter((item) => item.dateIso === todayIso),
    [schedulesWithSongs, todayIso],
  );

  const otherDaysSchedules = useMemo(
    () => schedulesWithSongs.filter((item) => item.dateIso !== todayIso),
    [schedulesWithSongs, todayIso],
  );

  const selectedMatch = useMemo(
    () =>
      selectedScheduleId
        ? schedulesWithSongs.find((item) => item.id === selectedScheduleId) ||
          null
        : null,
    [schedulesWithSongs, selectedScheduleId],
  );

  const activeDateIso = useMemo(() => {
    if (selectedMatch) return selectedMatch.dateIso;
    if (todaySchedules.length > 0) return todayIso;
    return schedulesWithSongs[0]?.dateIso || "";
  }, [schedulesWithSongs, selectedMatch, todayIso, todaySchedules.length]);

  const activeDaySchedules = useMemo(
    () =>
      activeDateIso
        ? schedulesWithSongs.filter((item) => item.dateIso === activeDateIso)
        : [],
    [activeDateIso, schedulesWithSongs],
  );

  const activeSchedule = selectedMatch || activeDaySchedules[0] || null;
  const hasAnyDaySongs = activeDaySchedules.length > 0;

  const filterSongsList = (songs, query) => {
    const normalized = normalizeText(query);
    if (!normalized) return songs;

    const tokens = normalized.split(/\s+/);
    return songs.filter((song) => {
      const haystack = normalizeText(
        `${song.title} ${song.artist} ${song.album || ""} ${song.musicalKey || ""} ${song.bpm ? `${song.bpm} bpm` : ""}`,
      );
      return tokens.every((token) => haystack.includes(token));
    });
  };

  const handleOpenLyricsDrawer = (schedule, song) => {
    if (!schedule || !song) return;
    openWorkspaceDrawer("song-lyrics", {
      schedule,
      song,
      canManage: false,
    });
  };

  const handleToggleSongPreview = async (song) => {
    if (!song?.deezerTrackId) return;

    if (playingSongId === song.id) {
      stopPreview();
      return;
    }

    stopPreview();

    let previewUrl = previewCacheRef.current.get(song.deezerTrackId);
    if (!previewUrl) {
      setLoadingPreviewSongId(song.id);
      const res = await getSongPreviewUrl(song.deezerTrackId);
      setLoadingPreviewSongId((current) =>
        current === song.id ? "" : current,
      );
      previewUrl = res.ok ? res.data?.previewUrl : null;
      if (previewUrl) {
        previewCacheRef.current.set(song.deezerTrackId, previewUrl);
      }
    }

    if (!previewUrl) {
      toast.error("Prévia de áudio indisponível para esta música.");
      return;
    }

    const audio = new Audio(previewUrl);
    audio.volume = 0.7;
    audio.addEventListener("ended", () => {
      setPlayingSongId((current) => (current === song.id ? "" : current));
    });
    audio.play().catch(() => {
      toast.error("Não foi possível reproduzir a prévia desta faixa.");
      setPlayingSongId("");
    });
    audioRef.current = audio;
    setPlayingSongId(song.id);
  };

  const handleOpenUpcomingSetlistsDrawer = () => {
    if (otherDaysSchedules.length === 0) return;
    openWorkspaceDrawer("song-upcoming-setlists", {
      schedules: otherDaysSchedules,
      selectedScheduleId: activeSchedule?.id || "",
      onSelectSchedule: (scheduleId) => {
        stopPreview();
        setSelectedScheduleId(scheduleId);
      },
    });
  };

  const renderDateMeta = (schedule) => {
    const { dateIso, time } = extractDateAndTimeInZone(
      schedule.scheduleAt,
      APP_TIME_ZONE,
    );
    return {
      time,
      display: formatScheduleDateDisplay(dateIso),
    };
  };

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <div className={styles.headerLead}>
          <h1 className={styles.pageTitle}>Músicas</h1>
          <p className={styles.pageSubtitle}>
            Consulte as músicas e copie as letras selecionadas na escala do dia.
          </p>
        </div>

        {(otherDaysSchedules.length > 0 ||
          (todaySchedules.length > 0 && activeDateIso !== todayIso)) && (
          <div className={styles.headerActions}>
            {todaySchedules.length > 0 && activeDateIso !== todayIso && (
              <button
                type="button"
                className={styles.secondaryActionBtn}
                onClick={() => {
                  stopPreview();
                  setSelectedScheduleId("");
                }}
              >
                Voltar para hoje
              </button>
            )}
            {otherDaysSchedules.length > 0 && (
              <button
                type="button"
                className={styles.primaryButton}
                onClick={handleOpenUpcomingSetlistsDrawer}
              >
                <ListIcon />
                <span>Próximos setlists</span>
              </button>
            )}
          </div>
        )}
      </header>

      {loadError && (
        <div className={styles.errorBanner} role="alert">
          <AlertCircleIcon className={styles.errorIcon} />
          <span>{loadError}</span>
        </div>
      )}

      {isLoading && upcomingSchedules.length === 0 ? (
        <SongsSkeleton />
      ) : !hasConfiguredMusicDepartment ? (
        <section className={styles.emptyStateCard} aria-label="Sem ministério">
          <span className={styles.emptyIconBadge} aria-hidden="true">
            <MusicIcon />
          </span>
          <h2 className={styles.emptyTitle}>
            Nenhum ministério gerencia músicas ainda
          </h2>
          <p className={styles.emptyHint}>
            {userIsAdmin ? (
              <>
                Ative a opção <strong>Gerenciar músicas dos cultos</strong> ao
                criar ou editar um ministério em{" "}
                <Link href="/ministries" className={styles.inlineLink}>
                  Ministérios
                </Link>
                .
              </>
            ) : (
              "Nenhum ministério foi configurado para gerenciar as músicas dos cultos no momento."
            )}
          </p>
        </section>
      ) : activeDaySchedules.length === 0 ? (
        <section className={styles.emptyStateCard} aria-label="Sem músicas">
          <span className={styles.emptyIconBadge} aria-hidden="true">
            <MusicIcon />
          </span>
          <h2 className={styles.emptyTitle}>
            Nenhuma música disponível no momento
          </h2>
          <p className={styles.emptyHint}>
            {resolvedMusicDepartmentName
              ? `Elas aparecerão aqui quando o ministério de ${resolvedMusicDepartmentName} publicar as músicas do dia.`
              : "Elas aparecerão aqui quando o ministério responsável publicar as músicas do dia."}
          </p>
        </section>
      ) : (
        <>
          {hasAnyDaySongs && (
            <search
              aria-label="Filtrar músicas do culto"
              className={styles.filterCard}
            >
              <div className={styles.searchFieldWrap}>
                <label htmlFor={searchInputId} className="visually-hidden">
                  Filtrar música, artista ou tom
                </label>
                <SearchIcon className={styles.searchIcon} />
                <input
                  id={searchInputId}
                  type="search"
                  value={searchQuery}
                  placeholder="Filtrar música, artista ou tom..."
                  className={styles.searchInput}
                  onChange={(e) => setSearchQuery(e.currentTarget.value)}
                />
              </div>
            </search>
          )}

          <div className={styles.setlistsStack}>
            {activeDaySchedules.map((schedule) => {
              const dateMeta = renderDateMeta(schedule);
              const scheduleSongs = schedule.songs || [];
              const filteredSongs = filterSongsList(scheduleSongs, searchQuery);

              return (
                <article key={schedule.id} className={styles.setlistCard}>
                  <header className={styles.setlistHeader}>
                    <div className={styles.setlistIdentity}>
                      <div className={styles.dateBadge} aria-hidden="true">
                        <span className={styles.dateWeekday}>
                          {dateMeta.display.weekdayShort}
                        </span>
                        <span className={styles.dateDay}>
                          {dateMeta.display.day}
                        </span>
                        <span className={styles.dateMonth}>
                          {dateMeta.display.monthShort}
                        </span>
                      </div>

                      <div className={styles.setlistMeta}>
                        <div className={styles.setlistTitleRow}>
                          <h2 className={styles.setlistTitle}>
                            {schedule.name}
                          </h2>
                          <span className={styles.songCountBadge}>
                            {scheduleSongs.length}{" "}
                            {scheduleSongs.length === 1 ? "música" : "músicas"}
                          </span>
                        </div>

                        <div className={styles.setlistSubRow}>
                          <span className={styles.timeMeta}>
                            <ClockIcon />
                            <span>
                              {dateMeta.display.fullDateLabel} às{" "}
                              {dateMeta.time}
                            </span>
                          </span>
                        </div>

                        {schedule.description && (
                          <p className={styles.setlistNotes}>
                            {schedule.description}
                          </p>
                        )}
                      </div>
                    </div>
                  </header>

                  {filteredSongs.length === 0 ? (
                    <div className={styles.emptySongsRow}>
                      <span>
                        Nenhuma música encontrada para &ldquo;{searchQuery}
                        &rdquo;.
                      </span>
                    </div>
                  ) : (
                    <ol className={styles.songsList}>
                      {filteredSongs.map((song, idx) => {
                        const durationText = formatSongDuration(
                          song.durationSeconds,
                        );
                        const isPlaying = playingSongId === song.id;
                        const isLoadingPreview =
                          loadingPreviewSongId === song.id;

                        return (
                          <li key={song.id} className={styles.songRow}>
                            <span className={styles.songPosition}>
                              {idx + 1}
                            </span>

                            <button
                              type="button"
                              disabled={!song.deezerTrackId || isLoadingPreview}
                              aria-label={
                                isPlaying
                                  ? `Parar prévia de ${song.title}`
                                  : `Ouvir prévia de ${song.title}`
                              }
                              title={
                                !song.deezerTrackId
                                  ? "Prévia indisponível"
                                  : isPlaying
                                    ? "Parar prévia"
                                    : "Ouvir prévia (30s)"
                              }
                              className={`${styles.songRowPreviewBtn} ${
                                isPlaying ? styles.songRowPreviewBtnPlaying : ""
                              }`}
                              onClick={() => handleToggleSongPreview(song)}
                            >
                              {isPlaying ? <SquareIcon /> : <PlayIcon />}
                            </button>

                            <SongCoverArt
                              coverUrl={song.coverUrl}
                              alt={`Capa de ${song.title}`}
                              size="sm"
                            />

                            <button
                              type="button"
                              className={styles.songMainButton}
                              onClick={() =>
                                handleOpenLyricsDrawer(schedule, song)
                              }
                            >
                              <span className={styles.songTitleRow}>
                                <span className={styles.songTitle}>
                                  {song.title}
                                </span>
                                {song.musicalKey && (
                                  <span className={styles.keyPill}>
                                    Tom {song.musicalKey}
                                  </span>
                                )}
                                {song.bpm && (
                                  <span className={styles.bpmPill}>
                                    {song.bpm} BPM
                                  </span>
                                )}
                              </span>
                              <span className={styles.songSubtitle}>
                                {song.artist}
                                {song.album ? ` · ${song.album}` : ""}
                                {durationText ? ` · ${durationText}` : ""}
                              </span>
                            </button>

                            <div className={styles.songRowActions}>
                              <button
                                type="button"
                                className={styles.lyricsButton}
                                onClick={() =>
                                  handleOpenLyricsDrawer(schedule, song)
                                }
                              >
                                <EyeIcon />
                                <span>Exibir detalhes</span>
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
