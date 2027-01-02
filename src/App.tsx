import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CUSTOM_STATION_FREQUENCY,
  CUSTOM_STATION_ID,
  CUSTOM_STATION_IMAGE,
  RADIO_EDITIONS,
  RADIO_LANGUAGE_ORDER,
  shuffleArray,
  type RadioLanguage,
  type Station,
} from './config/stations';
import {
  DESKTOP_SCENES,
  MOBILE_SCENES,
  PREVIEW_ROTATE_MS,
} from './config/scenes';
import { useYouTubePlayer } from './hooks/useYouTubePlayer';
import { EarphonesIntro } from './components/EarphonesIntro';
import { HeroScenes } from './components/HeroScenes';
import { LanguageSwitcher } from './components/LanguageSwitcher';
import { RadioPlayer } from './components/RadioPlayer';
import { TuningDial } from './components/TuningDial';

const CUSTOM_STORAGE_KEY = 'radiowala_custom_station_v1';
const LAST_OPENING_SONG_KEY = 'radiowala_last_opening_vid_v1';

interface SavedCustomStation {
  label: string;
  playlistId: string;
}

function loadSavedCustom(): SavedCustomStation | null {
  try {
    const raw = localStorage.getItem(CUSTOM_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedCustomStation>;
    if (typeof parsed.playlistId === 'string' && parsed.playlistId.length >= 10) {
      return {
        label: typeof parsed.label === 'string' && parsed.label.trim() ? parsed.label.trim() : 'Your Mix',
        playlistId: parsed.playlistId,
      };
    }
  } catch {
    // Ignore storage issues
  }
  return null;
}

function useIsPortrait(): boolean {
  const query = '(orientation: portrait), (max-width: 767px)';
  const [isPortrait, setIsPortrait] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(query).matches : false
  );

  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = (e: MediaQueryListEvent) => setIsPortrait(e.matches);
    setIsPortrait(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isPortrait;
}

export function App() {
  const [customStation, setCustomStation] = useState<SavedCustomStation | null>(loadSavedCustom);
  const [isDocked, setIsDocked] = useState(false);
  const [previewTick, setPreviewTick] = useState(0);
  const [showIntro, setShowIntro] = useState(true);

  const handleIntroDone = useCallback(() => {
    setShowIntro(false);
  }, []);

  // Record one privacy-preserving unique visit ping per session (Netlify Function + Blobs)
  useEffect(() => {
    const key = 'radiowala_visit_pinged_v1';
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch {
      // Proceed even if sessionStorage is unavailable
    }
    fetch('/api/visit', { method: 'POST', keepalive: true }).catch(() => {});
  }, []);

  const isPortrait = useIsPortrait();
  const activeSceneSet = isPortrait ? MOBILE_SCENES : DESKTOP_SCENES;

  const [activeLanguage, setActiveLanguage] = useState<RadioLanguage>('hindi');

  // Shuffle every edition's playlists once per session and open on Hindi's Pehla Nasha with a random song
  const sessionInit = useMemo(() => {
    let lastVid: string | null = null;
    try {
      lastVid = localStorage.getItem(LAST_OPENING_SONG_KEY);
    } catch {
      lastVid = null;
    }

    const editions = {} as Record<RadioLanguage, Station[]>;
    for (const lang of RADIO_LANGUAGE_ORDER) {
      const sourceStations = RADIO_EDITIONS[lang].stations;
      editions[lang] = sourceStations.map((station, idx) => {
        if (!station.playableVideoIds || station.playableVideoIds.length === 0) {
          return station;
        }
        const shuffled = shuffleArray(station.playableVideoIds);
        if (
          lang === 'hindi' &&
          idx === 0 &&
          lastVid &&
          shuffled.length > 1 &&
          shuffled[0] === lastVid
        ) {
          const swapIdx = 1 + Math.floor(Math.random() * (shuffled.length - 1));
          [shuffled[0], shuffled[swapIdx]] = [shuffled[swapIdx], shuffled[0]];
        }
        if (lang === 'hindi' && idx === 0) {
          try {
            localStorage.setItem(LAST_OPENING_SONG_KEY, shuffled[0]);
          } catch {
            // Ignore storage errors
          }
        }
        return {
          ...station,
          playableVideoIds: shuffled,
        };
      });
    }

    return { editions, openingStation: editions.hindi[0] };
  }, []);

  const currentEdition = RADIO_EDITIONS[activeLanguage];
  const sessionStations = sessionInit.editions[activeLanguage];
  const [activeStationId, setActiveStationId] = useState<number>(sessionInit.openingStation.id);
  const initialStationRef = useRef<Station>(sessionInit.openingStation);

  // All tunable stations (5 shuffled preset playlists + custom playlist slot if loaded)
  const allStations = useMemo<Station[]>(() => {
    if (!customStation) return sessionStations;
    return [
      ...sessionStations,
      {
        id: CUSTOM_STATION_ID,
        frequency: CUSTOM_STATION_FREQUENCY,
        artist: customStation.label,
        initials: customStation.label.slice(0, 2).toUpperCase(),
        image: CUSTOM_STATION_IMAGE,
        playlistId: customStation.playlistId,
        isCustom: true,
      },
    ];
  }, [customStation, sessionStations]);

  const activeStation =
    allStations.find((s) => s.id === activeStationId) ?? sessionStations[0];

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
    initialPlaylistId: initialStationRef.current.playlistId,
    initialVideoIds: initialStationRef.current.playableVideoIds,
  });

  // Temporary 30-second rotation across the hero paintings
  useEffect(() => {
    if (!PREVIEW_ROTATE_MS || activeSceneSet.length <= 1) return;
    const id = window.setInterval(() => {
      setPreviewTick((t) => (t + 1) % activeSceneSet.length);
    }, PREVIEW_ROTATE_MS);
    return () => window.clearInterval(id);
  }, [activeSceneSet.length]);

  const activeSceneIndex = useMemo(() => {
    const count = activeSceneSet.length;
    if (count <= 1) return 0;

    if (PREVIEW_ROTATE_MS) {
      return previewTick % count;
    }

    const { currentTime, duration } = status;
    if (duration <= 0) return 0;
    if (duration > 600) {
      return Math.floor(currentTime / 65) % count;
    }
    const progress = Math.max(0, Math.min(0.9999, currentTime / duration));
    return Math.floor(progress * count);
  }, [activeSceneSet.length, previewTick, status.currentTime, status.duration]);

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
    setActiveStationId(station.id);
    switchStation(station.playlistId, {
      randomEntry: true,
      videoIds: station.playableVideoIds,
    });
  };

  const handlePrevStation = () => {
    const idx = allStations.findIndex((s) => s.id === activeStation.id);
    const nextIdx = (idx - 1 + allStations.length) % allStations.length;
    handleSelectStation(allStations[nextIdx]);
  };

  const handleNextStation = () => {
    const idx = allStations.findIndex((s) => s.id === activeStation.id);
    const nextIdx = (idx + 1) % allStations.length;
    handleSelectStation(allStations[nextIdx]);
  };

  const handleRandomStation = () => {
    const others = allStations.filter((s) => s.id !== activeStation.id);
    if (others.length === 0) return;
    const pick = others[Math.floor(Math.random() * others.length)];
    handleSelectStation(pick);
  };

  const handleSaveCustomPlaylist = (playlistId: string, label: string) => {
    const saved: SavedCustomStation = {
      playlistId,
      label: label.trim() || 'Your Mix',
    };
    setCustomStation(saved);
    try {
      localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(saved));
    } catch {
      // Ignore storage errors
    }
    setActiveStationId(CUSTOM_STATION_ID);
    switchStation(playlistId, { randomEntry: true });
  };

  const handleSelectLanguage = (lang: RadioLanguage) => {
    if (lang === activeLanguage) return;
    setActiveLanguage(lang);
    const nextStation = sessionInit.editions[lang][0];
    if (nextStation) {
      setActiveStationId(nextStation.id);
      switchStation(nextStation.playlistId, {
        randomEntry: true,
        videoIds: nextStation.playableVideoIds,
      });
    }
  };

  const scrollToStations = () => {
    document.getElementById('stations')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="app-shell">
      <a href="#stations" className="skip-link">
        Skip to stations
      </a>

      {/* Opening "Use earphones" screen (<= 3.6s, tap to skip) */}
      {showIntro && <EarphonesIntro onDone={handleIntroDone} />}

      {/* Top-right liquid-glass language switcher */}
      <LanguageSwitcher
        activeLanguage={activeLanguage}
        onSelectLanguage={handleSelectLanguage}
      />

      {/* Full-bleed cross-fading hero paintings (no buttons or dots) */}
      <HeroScenes
        scenes={activeSceneSet}
        activeIndex={activeSceneIndex}
        isPlaying={status.isPlaying}
      />

      {/* Screen 1: Opening full-bleed scene with bold centered wordmark */}
      <header ref={heroRef} className="hero-screen" aria-label={currentEdition.heroTitle}>
        <div className="hero-center">
          <h1 className="hero-hindi-title" lang={currentEdition.langCode}>
            {currentEdition.heroTitle}
          </h1>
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

      {/* Screen 2: Subtle retro radio console & 6 circular stations (5 artists + custom) */}
      <main>
        <TuningDial
          stations={allStations}
          activeStationId={activeStation.id}
          hasCustomStation={Boolean(customStation)}
          customLabel={customStation?.label ?? ''}
          customPlaylistId={customStation?.playlistId ?? ''}
          volume={status.volume}
          supportsVolumeControl={status.supportsVolumeControl}
          isPlaying={status.isPlaying}
          isSweeping={status.isSweeping}
          onSelectStation={handleSelectStation}
          onPrevStation={handlePrevStation}
          onNextStation={handleNextStation}
          onRandomStation={handleRandomStation}
          onVolumeChange={setVolume}
          onSaveCustomPlaylist={handleSaveCustomPlaylist}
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
