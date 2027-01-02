import React, { useEffect, useRef, useState } from 'react';
import {
  CUSTOM_STATION_FREQUENCY,
  CUSTOM_STATION_ID,
  CUSTOM_STATION_IMAGE,
  DIAL_RANGE,
  extractPlaylistId,
  type Station,
} from '../config/stations';
import { RotaryKnob } from './RotaryKnob';
import { radioEngine } from '../audio/radioEngine';

interface TuningDialProps {
  stations: Station[];
  activeStationId: number;
  hasCustomStation: boolean;
  customLabel: string;
  customPlaylistId: string;
  volume: number;
  supportsVolumeControl: boolean;
  isPlaying: boolean;
  isSweeping: boolean;
  onSelectStation: (station: Station) => void;
  onPrevStation: () => void;
  onNextStation: () => void;
  onRandomStation: () => void;
  onVolumeChange: (vol: number) => void;
  onSaveCustomPlaylist: (playlistId: string, label: string) => void;
}

function frequencyToPercent(freq: number): number {
  const pct = ((freq - DIAL_RANGE.min) / (DIAL_RANGE.max - DIAL_RANGE.min)) * 100;
  return Math.max(4, Math.min(96, pct));
}

function findNearestStation(stations: Station[], freq: number): Station {
  let closest = stations[0];
  let bestDist = Math.abs(freq - closest.frequency);
  for (const s of stations) {
    const dist = Math.abs(freq - s.frequency);
    if (dist < bestDist) {
      bestDist = dist;
      closest = s;
    }
  }
  return closest;
}

export const TuningDial: React.FC<TuningDialProps> = ({
  stations,
  activeStationId,
  hasCustomStation,
  customLabel,
  customPlaylistId,
  volume,
  supportsVolumeControl,
  isPlaying,
  isSweeping,
  onSelectStation,
  onPrevStation,
  onNextStation,
  onRandomStation,
  onVolumeChange,
  onSaveCustomPlaylist,
}) => {
  const activeStation = stations.find((s) => s.id === activeStationId) ?? stations[0];
  const presetStations = stations.filter((s) => !s.isCustom);
  const customStationObj = stations.find((s) => s.isCustom);

  const [dialFreq, setDialFreq] = useState(activeStation.frequency);
  const [isScrubbingDial, setIsScrubbingDial] = useState(false);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [urlInput, setUrlInput] = useState(customPlaylistId);
  const [formError, setFormError] = useState<string | null>(null);
  const customDrawerRef = useRef<HTMLFormElement | null>(null);
  const customBtnRef = useRef<HTMLButtonElement | null>(null);
  const urlInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isScrubbingDial) {
      setDialFreq(activeStation.frequency);
    }
  }, [activeStation.frequency, isScrubbingDial]);

  useEffect(() => {
    if (!showCustomForm) return;
    setUrlInput(customPlaylistId);
    setFormError(null);

    // Move viewport to frame the newly opened pop-up cleanly, then highlight the URL box
    const revealTimer = window.setTimeout(() => {
      customDrawerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const input = urlInputRef.current;
      if (input) {
        input.focus({ preventScroll: true });
        input.select();
      }
    }, 180);

    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowCustomForm(false);
    };
    const onOutsidePointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        customDrawerRef.current?.contains(target) ||
        customBtnRef.current?.contains(target)
      ) {
        return;
      }
      setShowCustomForm(false);
    };

    window.addEventListener('keydown', onEsc);
    document.addEventListener('pointerdown', onOutsidePointer);
    return () => {
      window.clearTimeout(revealTimer);
      window.removeEventListener('keydown', onEsc);
      document.removeEventListener('pointerdown', onOutsidePointer);
    };
  }, [showCustomForm, customPlaylistId]);

  const needleLeft = frequencyToPercent(dialFreq);
  const stationDetents = stations.map((s) => s.frequency);

  const fmTicks: { value: number; kind: 'major' | 'mid' | 'minor'; pct: number }[] = [];
  for (let v = DIAL_RANGE.min; v <= DIAL_RANGE.max; v += 0.5) {
    const rounded = Math.round(v * 10) / 10;
    const isWhole = Math.abs(rounded - Math.round(rounded)) < 0.01;
    const kind = isWhole && Math.round(rounded) % 2 === 0 ? 'major' : isWhole ? 'mid' : 'minor';
    fmTicks.push({ value: rounded, kind, pct: frequencyToPercent(rounded) });
  }

  const amLabels = [
    { label: '540', pct: 10 },
    { label: '700', pct: 28 },
    { label: '880', pct: 44 },
    { label: '1080', pct: 62 },
    { label: '1320', pct: 78 },
    { label: '1600', pct: 91 },
  ];

  const closeCustomAndSelect = (station: Station) => {
    setShowCustomForm(false);
    setFormError(null);
    onSelectStation(station);
  };

  const handleScaleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    const clickedFreq = DIAL_RANGE.min + ratio * (DIAL_RANGE.max - DIAL_RANGE.min);
    const closest = findNearestStation(stations, clickedFreq);
    setDialFreq(closest.frequency);
    closeCustomAndSelect(closest);
  };

  const handleTuneKnobChange = (freq: number) => {
    setIsScrubbingDial(true);
    setDialFreq(freq);
  };

  const handleTuneKnobCommit = (freq: number) => {
    const closest = findNearestStation(stations, freq);
    setIsScrubbingDial(false);
    setDialFreq(closest.frequency);
    closeCustomAndSelect(closest);
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const extracted = extractPlaylistId(urlInput);
    if (!extracted) {
      setFormError('Paste a public YouTube or YouTube Music playlist link or ID.');
      return;
    }
    setFormError(null);
    onSaveCustomPlaylist(extracted, customLabel || 'Your Mix');
    setShowCustomForm(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    let targetIndex = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      targetIndex = (index + 1) % presetStations.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      targetIndex = (index - 1 + presetStations.length) % presetStations.length;
    } else if (e.key === 'Home') {
      targetIndex = 0;
    } else if (e.key === 'End') {
      targetIndex = presetStations.length - 1;
    }

    if (targetIndex >= 0) {
      e.preventDefault();
      closeCustomAndSelect(presetStations[targetIndex]);
      document.getElementById(`station-circle-${presetStations[targetIndex].id}`)?.focus();
    }
  };

  const highlightCustom = showCustomForm || activeStationId === CUSTOM_STATION_ID;

  const handleCustomCircleClick = () => {
    if (customStationObj && activeStationId !== CUSTOM_STATION_ID) {
      onSelectStation(customStationObj);
      setShowCustomForm(true);
    } else {
      setShowCustomForm((prev) => !prev);
    }
  };

  const handleStationButton = (action: () => void) => {
    radioEngine.unlock();
    radioEngine.playKnobTick('detent');
    try {
      navigator.vibrate?.(18);
    } catch {
      // Ignore
    }
    setShowCustomForm(false);
    action();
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
            RadioWala
          </h2>
          <p className="stations-sub">
            Scroll or drag the knobs, or pick a station below.
          </p>
        </div>

        {/* Subtle smoked-walnut / matte faceplate fading into the night */}
        <div
          className={`radio-console-wrap ${isPlaying ? 'is-lit' : ''} ${
            isSweeping ? 'is-sweeping' : ''
          }`}
        >
          <div className="radio-console-cabinet">
            <div className="radio-faceplate">
              <div className="faceplate-stripes" aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
                <span />
              </div>

              {/* Left knob: OFF · VOLUME */}
              <div className="faceplate-knob-slot slot-volume">
                <RotaryKnob
                  id="knob-volume"
                  label={supportsVolumeControl ? 'OFF · VOLUME' : 'VOLUME'}
                  mobileLabel="VOLUME"
                  value={volume}
                  min={0}
                  max={100}
                  step={1}
                  showArc
                  powerThreshold={0}
                  onChange={onVolumeChange}
                  valueText={
                    supportsVolumeControl
                      ? volume === 0
                        ? 'Off / muted'
                        : `${volume}% volume`
                      : `${volume}% static (iPhone side buttons control music volume)`
                  }
                />
              </div>

              {/* Center smoked amber dial glass + 3 matte push keys */}
              <div className="faceplate-dial-column">
                <div
                  className="dial-glass"
                  onClick={handleScaleClick}
                  role="presentation"
                >
                  <span className="dial-glass-seam" aria-hidden="true" />
                  <span className="dial-glass-rule rule-top" aria-hidden="true" />
                  <span className="dial-glass-rule rule-mid" aria-hidden="true" />
                  <span className="dial-glass-rule rule-bot" aria-hidden="true" />

                  <span className="dial-band-tag band-fm" aria-hidden="true">FM</span>
                  <span className="dial-band-tag band-mw" aria-hidden="true">MW</span>

                  {fmTicks.map((tick) => (
                    <span
                      key={tick.value}
                      className={`glass-tick is-${tick.kind}`}
                      style={{ left: `${tick.pct}%` }}
                      aria-hidden="true"
                    >
                      {tick.kind === 'major' && (
                        <span className="glass-num-top">{tick.value}</span>
                      )}
                    </span>
                  ))}

                  <div className="glass-mw-row" aria-hidden="true">
                    {amLabels.map((m) => (
                      <span
                        key={m.label}
                        className="glass-num-bot"
                        style={{ left: `${m.pct}%` }}
                      >
                        {m.label}
                      </span>
                    ))}
                  </div>

                  {stations.map((station) => {
                    const isSelected = station.id === activeStationId && !isScrubbingDial;
                    return (
                      <button
                        key={station.id}
                        type="button"
                        className={`glass-station-pin ${isSelected ? 'is-active' : ''}`}
                        style={{ left: `${frequencyToPercent(station.frequency)}%` }}
                        onClick={(e) => {
                          e.stopPropagation();
                          setDialFreq(station.frequency);
                          closeCustomAndSelect(station);
                        }}
                        aria-label={`Tune to ${station.artist}, ${station.frequency.toFixed(1)} FM`}
                      />
                    );
                  })}

                  <span
                    className={`glass-needle ${isPlaying ? 'is-live' : ''}`}
                    style={{ left: `${needleLeft}%` }}
                    aria-hidden="true"
                  />
                </div>

                <div className="piano-keys" role="group" aria-label="Station controls">
                  <button
                    type="button"
                    className="piano-key"
                    onClick={() => handleStationButton(onPrevStation)}
                    aria-label="Previous station"
                    title="Previous station"
                  >
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
                      <path d="M6 6h2v12H6V6zm3.5 6l8.5 6V6l-8.5 6z" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className="piano-key"
                    onClick={() => handleStationButton(onRandomStation)}
                    aria-label="Random station"
                    title="Random station"
                  >
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M16 3h5v5" />
                      <path d="M4 20L21 3" />
                      <path d="M21 16v5h-5" />
                      <path d="M15 15l6 6" />
                      <path d="M4 4l5 5" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className="piano-key"
                    onClick={() => handleStationButton(onNextStation)}
                    aria-label="Next station"
                    title="Next station"
                  >
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
                      <path d="M16 6h2v12h-2V6zM6 18l8.5-6L6 6v12z" />
                    </svg>
                  </button>
                </div>
              </div>

              {/* Right knob: TUNING */}
              <div className="faceplate-knob-slot slot-tuning">
                <RotaryKnob
                  id="knob-tuning"
                  label="TUNING"
                  value={dialFreq}
                  min={DIAL_RANGE.min}
                  max={DIAL_RANGE.max}
                  step={0.1}
                  detents={stationDetents}
                  onChange={handleTuneKnobChange}
                  onCommit={handleTuneKnobCommit}
                  valueText={`${dialFreq.toFixed(1)} FM — ${
                    findNearestStation(stations, dialFreq).artist
                  }`}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Compact circular station row: 5 artists + 1 custom playlist loader */}
        <div
          className="station-circles"
          role="radiogroup"
          aria-label="Choose an artist or load your own playlist"
        >
          {presetStations.map((station, idx) => {
            const isSelected = !highlightCustom && station.id === activeStationId;
            return (
              <button
                key={station.id}
                id={`station-circle-${station.id}`}
                type="button"
                role="radio"
                aria-checked={isSelected}
                tabIndex={isSelected ? 0 : -1}
                className={`station-circle-btn ${isSelected ? 'is-active' : ''}`}
                onClick={() => closeCustomAndSelect(station)}
                onKeyDown={(e) => handleKeyDown(e, idx)}
              >
                <span className="circle-avatar">
                  {station.image ? (
                    <img
                      src={station.image}
                      alt={station.artist}
                      className="circle-img"
                      loading="lazy"
                    />
                  ) : (
                    <span className="circle-initials">{station.initials}</span>
                  )}
                </span>
                <span className="circle-name">{station.artist}</span>
                <span className="circle-freq">{station.frequency.toFixed(1)}</span>
              </button>
            );
          })}

          {/* 6th circular slot: Custom user playlist */}
          <button
            ref={customBtnRef}
            id={`station-circle-${CUSTOM_STATION_ID}`}
            type="button"
            className={`station-circle-btn is-custom-slot ${
              highlightCustom ? 'is-active' : ''
            } ${showCustomForm ? 'is-open' : ''}`}
            onClick={handleCustomCircleClick}
            aria-expanded={showCustomForm}
            aria-controls="custom-playlist-drawer"
          >
            <span className="circle-avatar-wrap">
              <span className="circle-avatar">
                <img
                  src={CUSTOM_STATION_IMAGE}
                  alt={hasCustomStation ? customLabel : 'Your Mix'}
                  className="circle-img"
                  loading="lazy"
                />
              </span>
              <span className="circle-plus-badge" aria-hidden="true">
                <svg
                  viewBox="0 0 16 16"
                  width="11"
                  height="11"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                >
                  <path d="M8 3.2v9.6M3.2 8h9.6" />
                </svg>
              </span>
            </span>
            <span className="circle-name">
              {hasCustomStation ? customLabel : 'Your Mix'}
            </span>
            <span className="circle-freq">{CUSTOM_STATION_FREQUENCY.toFixed(1)}</span>
          </button>
        </div>

        {/* Smoothly expands between the station circles and footer so nothing is overlapped */}
        <div className={`custom-slot-collapse ${showCustomForm ? 'is-open' : ''}`}>
          <div className="custom-slot-inner">
            <form
              ref={customDrawerRef}
              id="custom-playlist-drawer"
              className="custom-playlist-form"
              onSubmit={handleCustomSubmit}
            >
              <div className="custom-fields">
                <input
                  ref={urlInputRef}
                  type="text"
                  className="custom-input"
                  placeholder="Paste public YouTube playlist URL or PL… ID"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  aria-label="YouTube playlist link or ID"
                />
                <button type="submit" className="custom-load-btn">
                  Tune in
                </button>
              </div>
              {formError && (
                <p className="custom-error" role="alert">
                  {formError}
                </p>
              )}
              <p className="custom-hint">
                Works with public YouTube or YouTube Music playlists (saved only in your browser).
              </p>
            </form>
          </div>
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
