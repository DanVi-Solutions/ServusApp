import { SongCoverArt } from "./SongCoverArt";
import styles from "./SongSetList.module.css";

export function SongSetList({ songSets, renderSetFooter }) {
  const showSetHeading = songSets.length > 1;
  return songSets.map((set) => (
    <div key={set.scheduleId} className={styles.songSet}>
      {showSetHeading && (
        <p className={styles.songSetTime}>
          {set.time} · {set.department.name}
        </p>
      )}
      <ol className={styles.songList}>
        {set.songs.map((song, index) => (
          <li key={song.id} className={styles.songItem}>
            <span className={styles.songIndex}>{index + 1}</span>
            <SongCoverArt coverUrl={song.coverUrl} size="sm" />
            <span className={styles.songText}>
              <span className={styles.songTitle}>{song.title}</span>
              <span className={styles.songArtist}>{song.artist}</span>
            </span>
            {song.musicalKey && (
              <span className={styles.songKey}>Tom {song.musicalKey}</span>
            )}
          </li>
        ))}
      </ol>
      {renderSetFooter?.(set)}
    </div>
  ));
}
