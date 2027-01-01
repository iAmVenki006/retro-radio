import React from 'react';
import { DIAL_RANGE, type Station } from '../config/stations';

interface TuningDialProps {
  stations: Station[];
  activeStationId: number;
  isPlaying: boolean;
  isSweeping: boolean;
  onSelectStation: (station: Station) => void;
  onPrevStation: () => void;
  onNextStation: () => void;
  onRandomStation: () => void;
}

function frequencyToPercent(freq: number): number {
  const pct = ((freq - DIAL_RANGE.min) / (DIAL_RANGE.max - DIAL_RANGE.min)) * 100;
  return Math.max(5, Math.min(95, pct));
}

export const TuningDial: React.FC<TuningDialProps> = ({
  stations,
  activeStationId,
  isPlaying,
  isSweeping,
  onSelectStation,
  onPrevStation,
  onNextStation,
  onRandomStation,
}) => {
  const activeStation = stations.find((s) => s.id === activeStationId) ?? stations[0];
  const needleLeft = frequencyToPercent(activeStation.frequency);

  const ticks: { value: number; kind: 'major' | 'mid' | 'minor'; pct: number }[] = [];
  for (let v = DIAL_RANGE.min; v <= DIAL_RANGE.max; v += 0.25) {
    const rounded = Math.round(v * 100) / 100;
    const isWhole = Math.abs(rounded - Math.round(rounded)) < 0.01;
    const isHalf = Math.abs((rounded * 2) - Math.round(rounded * 2)) < 0.01;
    const kind = isWhole && Math.round(rounded) % 2 === 0 ? 'major' : isHalf ? 'mid' : 'minor';
    ticks.push({ value: rounded, kind, pct: frequencyToPercent(rounded) });
  }

  const handleScaleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    const clickedFreq = DIAL_RANGE.min + ratio * (DIAL_RANGE.max - DIAL_RANGE.min);

    let closest = stations[0];
    let bestDist = Math.abs(clickedFreq - closest.frequency);
    for (const s of stations) {
      const dist = Math.abs(clickedFreq - s.frequency);
      if (dist < bestDist) {
        bestDist = dist;
        closest = s;
      }
    }
    onSelectStation(closest);
  };

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    let targetIndex = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      targetIndex = (index + 1) % stations.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      targetIndex = (index - 1 + stations.length) % stations.length;
    } else if (e.key === 'Home') {
      targetIndex = 0;
    } else if (e.key === 'End') {
      targetIndex = stations.length - 1;
    }

    if (targetIndex >= 0) {
      e.preventDefault();
      onSelectStation(stations[targetIndex]);
      document.getElementById(`station-tile-${stations[targetIndex].id}`)?.focus();
    }
  };

  return (
    <section
      id="stations"
      className="stations-section"
      aria-labelledby="stations-heading"
    >
      <div className="stations-inner">
        <div className="stations-header">
          <h2 id="stations-heading" className="stations-heading">
            Stations
          </h2>
          <p className="stations-hint">
            Switching drops you into a song mid-play after the static settles.
          </p>
        </div>

        {/* Tactile horizontal tuner unit */}
        <div className={`tuner-unit ${isSweeping ? 'is-sweeping' : ''}`}>
          <div className="tuner-controls-bar">
            <div className="tuner-nav">
              <button
                type="button"
                className="tuner-btn"
                onClick={onPrevStation}
                aria-label="Previous station"
              >
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M15 18l-6-6 6-6" />
                </svg>
                <span>Prev</span>
              </button>

              <button
                type="button"
                className="tuner-btn"
                onClick={onNextStation}
                aria-label="Next station"
              >
                <span>Next</span>
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M9 18l6-6-6-6" />
                </svg>
              </button>
            </div>

            <div className="tuner-readout" aria-live="polite">
              <span className="tuner-freq">{activeStation.frequency.toFixed(1)}</span>
              <span className="tuner-unit-label">FM</span>
            </div>

            <button
              type="button"
              className="tuner-btn tuner-btn-ghost"
              onClick={onRandomStation}
              aria-label="Tune to a random station"
              title="Random station"
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M16 3h5v5" />
                <path d="M4 20L21 3" />
                <path d="M21 16v5h-5" />
                <path d="M15 15l6 6" />
                <path d="M4 4l5 5" />
              </svg>
              <span>Random</span>
            </button>
          </div>

          {/* Recessed dial window */}
          <div
            className="tuner-window"
            onClick={handleScaleClick}
            role="presentation"
          >
            {/* Subtle warm pool directly behind the active needle */}
            <div
              className={`tuner-lamp-pool ${isPlaying ? 'is-on' : ''}`}
              style={{ left: `${needleLeft}%` }}
              aria-hidden="true"
            />

            {/* Baseline guide rules */}
            <div className="tuner-baseline" aria-hidden="true" />
            <div className="tuner-scale-band" aria-hidden="true" />

            {/* Tick marks */}
            {ticks.map((tick) => (
              <span
                key={tick.value}
                className={`tuner-tick is-${tick.kind}`}
                style={{ left: `${tick.pct}%` }}
                aria-hidden="true"
              >
                {tick.kind === 'major' && (
                  <span className="tuner-num">{tick.value}</span>
                )}
              </span>
            ))}

            {/* Station detent dots & names along lower edge */}
            {stations.map((station) => {
              const isSelected = station.id === activeStationId;
              return (
                <button
                  key={station.id}
                  type="button"
                  className={`tuner-detent ${isSelected ? 'is-active' : ''}`}
                  style={{ left: `${frequencyToPercent(station.frequency)}%` }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectStation(station);
                  }}
                  aria-label={`Tune to ${station.artist}, ${station.frequency.toFixed(1)} FM`}
                >
                  <span className="tuner-detent-dot" />
                  <span className="tuner-detent-label">{station.artist.split(' ').slice(-1)[0]}</span>
                </button>
              );
            })}

            {/* Tactile indicator needle */}
            <div
              className={`tuner-needle ${isPlaying ? 'is-live' : ''}`}
              style={{ left: `${needleLeft}%` }}
              aria-hidden="true"
            >
              <span className="tuner-needle-head" />
              <span className="tuner-needle-line" />
            </div>
          </div>

          <div className="tuner-meta-strip">
            <span className="tuner-now-label">
              {isSweeping ? 'Tuning…' : activeStation.artist}
            </span>
            <span className="tuner-band-tag">86 — 102 MHz · Stereo</span>
          </div>
        </div>

        {/* Clean 4-tile artist grid with artist image placeholders */}
        <div
          className="station-tiles"
          role="radiogroup"
          aria-label="Choose an artist station"
        >
          {stations.map((station, idx) => {
            const isSelected = station.id === activeStationId;
            return (
              <button
                key={station.id}
                id={`station-tile-${station.id}`}
                type="button"
                role="radio"
                aria-checked={isSelected}
                tabIndex={isSelected ? 0 : -1}
                className={`station-tile ${isSelected ? 'is-active' : ''}`}
                onClick={() => onSelectStation(station)}
                onKeyDown={(e) => handleKeyDown(e, idx)}
              >
                <div className="tile-photo">
                  {station.image ? (
                    <img
                      src={station.image}
                      alt={station.artist}
                      className="tile-img"
                      loading="lazy"
                    />
                  ) : (
                    <div className="tile-placeholder" aria-hidden="true">
                      <svg
                        viewBox="0 0 80 80"
                        className="tile-silhouette"
                        fill="currentColor"
                      >
                        <circle cx="40" cy="30" r="13" opacity="0.22" />
                        <path
                          d="M15 74 C18 55, 29 48, 40 48 C51 48, 62 55, 65 74 Z"
                          opacity="0.22"
                        />
                      </svg>
                      <span className="tile-initials">{station.initials}</span>
                    </div>
                  )}

                  {isSelected && (
                    <span
                      className={`tile-live-dot ${isPlaying ? 'is-live' : ''}`}
                      aria-hidden="true"
                    />
                  )}
                </div>

                <div className="tile-body">
                  <span className="tile-freq">{station.frequency.toFixed(1)} FM</span>
                  <span className="tile-artist">{station.artist}</span>
                </div>
              </button>
            );
          })}
        </div>

        <footer className="minimal-footer">
          <span>RadioWala</span>
          <span aria-hidden="true">·</span>
          <span>No login, no tracking</span>
        </footer>
      </div>
    </section>
  );
};
