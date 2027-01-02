import React from 'react';
import type { Station } from '../config/stations';
import type { PlayerStatus } from '../hooks/useYouTubePlayer';

interface RadioPlayerProps {
  station: Station;
  status: PlayerStatus;
  isDocked: boolean;
  youtubeMountRef: React.RefObject<HTMLDivElement | null>;
  onTuneIn: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleRadioFx: (enabled: boolean) => void;
}

/** Gently strips noisy YouTube suffixes ("| Official Video | Hindi Songs") */
function cleanTrackTitle(raw: string): string {
  if (!raw) return '';
  const firstPipe = raw.split('|')[0]?.trim();
  return firstPipe || raw.trim();
}

export const RadioPlayer: React.FC<RadioPlayerProps> = ({
  station,
  status,
  isDocked,
  youtubeMountRef,
  onTuneIn,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleRadioFx,
}) => {
  const progress =
    status.duration > 0 ? Math.min(100, (status.currentTime / status.duration) * 100) : 0;

  const title = status.currentTitle
    ? cleanTrackTitle(status.currentTitle)
    : status.hasTunedIn
    ? status.isBuffering
      ? 'Tuning…'
      : station.artist
    : station.artist;

  const subtitle = status.currentTitle
    ? station.artist
    : `${station.frequency.toFixed(1)} FM`;

  const artworkUrl = status.currentVideoId
    ? `https://i.ytimg.com/vi/${status.currentVideoId}/hqdefault.jpg`
    : null;

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (status.duration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(ratio * status.duration);
  };

  return (
    <>
      {/* Hidden YouTube IFrame API engine (200x200 kept inside viewport so browsers keep audio active) */}
      <div className="yt-hidden-engine" aria-hidden="true">
        <div ref={youtubeMountRef} className="yt-hidden-slot" />
      </div>

      <div className={`player-anchor ${isDocked ? 'is-docked' : 'is-floating'}`}>
        <section
          className={`pill-player ${status.isPlaying ? 'is-playing' : ''}`}
          aria-label="RadioWala player"
        >
          {/* Rotating circular album art / vinyl disc */}
          <div className={`vinyl-disc ${status.isPlaying ? 'is-spinning' : ''}`}>
            {artworkUrl ? (
              <img
                src={artworkUrl}
                alt=""
                className="vinyl-art"
                draggable={false}
              />
            ) : (
              <span className="vinyl-grooves" aria-hidden="true" />
            )}
            <span className="vinyl-spindle" aria-hidden="true" />
          </div>

          {/* Clean single-line track title + artist */}
          <div className="pill-meta">
            <p className="pill-title" title={status.currentTitle || title}>
              {title}
            </p>
            <p className="pill-artist">
              {status.errorMessage ? (
                <span className="pill-error">{status.errorMessage}</span>
              ) : status.statusNote ? (
                status.statusNote
              ) : (
                subtitle
              )}
            </p>
          </div>

          {/* Minimal controls */}
          <div className="pill-controls">
            <button
              type="button"
              className="pill-icon-btn pill-skip"
              onClick={onPrev}
              aria-label="Previous"
            >
              <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
                <path d="M6 6h1.8v12H6V6zm3.2 6l8.8 6V6l-8.8 6z" />
              </svg>
            </button>

            {!status.hasTunedIn ? (
              <button
                type="button"
                className="pill-tune-btn"
                onClick={onTuneIn}
                aria-label="Tune in"
              >
                Tune in
              </button>
            ) : (
              <button
                type="button"
                className="pill-play-btn"
                onClick={onTogglePlay}
                aria-label={status.isPlaying ? 'Pause' : 'Play'}
              >
                {status.isPlaying ? (
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
                    <path d="M7 5.5h3.5v13H7v-13zm6.5 0H17v13h-3.5v-13z" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
                    <path d="M8 5.5v13l10.5-6.5L8 5.5z" />
                  </svg>
                )}
              </button>
            )}

            <button
              type="button"
              className="pill-icon-btn pill-skip"
              onClick={onNext}
              aria-label="Next"
            >
              <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
                <path d="M16.2 6H18v12h-1.8V6zM6 18l8.8-6L6 6v12z" />
              </svg>
            </button>

            <span className="pill-divider" aria-hidden="true" />

            {/* Volume slider shown on both desktop and mobile (synced 1:1 with the VOLUME knob) */}
            <label className="pill-volume" aria-label="Volume">
              <svg
                viewBox="0 0 24 24"
                width="14"
                height="14"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M11 5L6 9H3v6h3l5 4V5z" />
                {status.volume > 0 && <path d="M15.5 8.5a5 5 0 010 7" />}
              </svg>
              <input
                type="range"
                className="pill-range"
                min={0}
                max={100}
                step={1}
                value={status.volume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                style={{ '--fill': `${status.volume}%` } as React.CSSProperties}
              />
            </label>

            {/* Minimal Radio Effect toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={status.radioEffectsEnabled}
              aria-label="Radio effect"
              title={status.radioEffectsEnabled ? 'Radio effect on' : 'Radio effect off'}
              className={`pill-fx-btn ${status.radioEffectsEnabled ? 'is-on' : ''}`}
              onClick={() => onToggleRadioFx(!status.radioEffectsEnabled)}
            >
              <span className="pill-fx-dot" aria-hidden="true" />
              <span className="pill-fx-text">Static</span>
            </button>
          </div>

          {/* Hairline progress bar subtly hugging the bottom rim */}
          <div
            className="pill-progress-track"
            onClick={handleProgressClick}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress)}
            aria-label="Song progress"
          >
            <div className="pill-progress-fill" style={{ width: `${progress}%` }} />
          </div>
        </section>

        <p className="player-credit">
          Made with ❤️ by{' '}
          <a
            href="https://www.linkedin.com/in/venkateshkambhayatughar/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Venki
          </a>
        </p>
      </div>
    </>
  );
};
