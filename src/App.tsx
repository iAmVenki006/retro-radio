import { useEffect, useMemo, useRef, useState } from 'react';
import { STATIONS, type Station } from './config/stations';
import { useYouTubePlayer } from './hooks/useYouTubePlayer';
import { NightScenes, SCENES } from './components/NightScenes';
import { RadioPlayer } from './components/RadioPlayer';
import { TuningDial } from './components/TuningDial';

export function App() {
  const [activeStation, setActiveStation] = useState<Station>(STATIONS[0]);
  const [isDocked, setIsDocked] = useState(false);
  const [manualSceneOffset, setManualSceneOffset] = useState<number | null>(null);

  const heroRef = useRef<HTMLElement | null>(null);
  const youtubeMountRef = useRef<HTMLDivElement | null>(null);

  const {
    status,
    tuneIn,
    togglePlay,
    next,
    prev,
    seekTo,
    setVolume,
    setRadioEffectsEnabled,
    switchStation,
  } = useYouTubePlayer(youtubeMountRef, {
    initialPlaylistId: STATIONS[0].playlistId,
  });

  // Reset manual scene override when a new track starts playing
  useEffect(() => {
    setManualSceneOffset(null);
  }, [status.currentVideoId]);

  // Automatically evolve the night scene as the song progresses
  const activeSceneIndex = useMemo(() => {
    if (manualSceneOffset !== null) return manualSceneOffset;
    const { currentTime, duration } = status;
    if (duration <= 0) return 0;

    // For long jukeboxes (> 10 min), gently cycle every 90 s so all scenes appear
    if (duration > 600) {
      return Math.floor(currentTime / 90) % SCENES.length;
    }
    const progress = Math.max(0, Math.min(0.9999, currentTime / duration));
    return Math.floor(progress * SCENES.length);
  }, [manualSceneOffset, status.currentTime, status.duration]);

  // Smoothly dock the single persistent pill player when scrolling to Screen 2
  useEffect(() => {
    const heroEl = heroRef.current;
    if (!heroEl) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsDocked(entry.intersectionRatio < 0.45);
      },
      { threshold: [0, 0.25, 0.45, 0.75, 1] }
    );

    observer.observe(heroEl);
    return () => observer.disconnect();
  }, []);

  const handleSelectStation = (station: Station) => {
    if (station.id === activeStation.id) return;
    setActiveStation(station);
    switchStation(station.playlistId, { randomEntry: true });
  };

  const handlePrevStation = () => {
    const idx = STATIONS.findIndex((s) => s.id === activeStation.id);
    const nextIdx = (idx - 1 + STATIONS.length) % STATIONS.length;
    handleSelectStation(STATIONS[nextIdx]);
  };

  const handleNextStation = () => {
    const idx = STATIONS.findIndex((s) => s.id === activeStation.id);
    const nextIdx = (idx + 1) % STATIONS.length;
    handleSelectStation(STATIONS[nextIdx]);
  };

  const handleRandomStation = () => {
    const others = STATIONS.filter((s) => s.id !== activeStation.id);
    if (others.length === 0) return;
    const pick = others[Math.floor(Math.random() * others.length)];
    handleSelectStation(pick);
  };

  const scrollToStations = () => {
    document.getElementById('stations')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="app-shell">
      <a href="#stations" className="skip-link">
        Skip to stations
      </a>

      {/* Fixed cross-fading nocturnal silhouette scenes */}
      <NightScenes
        activeSceneIndex={activeSceneIndex}
        isPlaying={status.isPlaying}
      />

      {/* Screen 1: Full-screen quiet night scene */}
      <header ref={heroRef} className="hero-screen" aria-label="RadioWala">
        <div className="hero-top">
          <span className="wordmark">RadioWala</span>

          {/* Quiet 4-dot scene switcher (scenes also change automatically with song progress) */}
          <div className="scene-dots" role="group" aria-label="Background scene">
            {SCENES.map((scene, idx) => (
              <button
                key={scene.id}
                type="button"
                className={`scene-dot ${idx === activeSceneIndex ? 'is-active' : ''}`}
                onClick={() => setManualSceneOffset(idx)}
                title={scene.label}
                aria-label={`Show scene: ${scene.label}`}
                aria-pressed={idx === activeSceneIndex}
              />
            ))}
          </div>
        </div>

        <button
          type="button"
          className={`scroll-cue ${isDocked ? 'is-hidden' : ''}`}
          onClick={scrollToStations}
          aria-label="Scroll to stations"
        >
          <span>stations</span>
          <span aria-hidden="true">↓</span>
        </button>
      </header>

      {/* Screen 2: Minimal tuning rail & clean editorial artist list */}
      <main>
        <TuningDial
          stations={STATIONS}
          activeStationId={activeStation.id}
          isPlaying={status.isPlaying}
          isSweeping={status.isSweeping}
          onSelectStation={handleSelectStation}
          onPrevStation={handlePrevStation}
          onNextStation={handleNextStation}
          onRandomStation={handleRandomStation}
        />
      </main>

      {/* Single persistent rounded pill player with rotating album art */}
      <RadioPlayer
        station={activeStation}
        status={status}
        isDocked={isDocked}
        youtubeMountRef={youtubeMountRef}
        onTuneIn={tuneIn}
        onTogglePlay={togglePlay}
        onPrev={prev}
        onNext={next}
        onSeek={seekTo}
        onVolumeChange={setVolume}
        onToggleRadioFx={setRadioEffectsEnabled}
      />
    </div>
  );
}

export default App;
