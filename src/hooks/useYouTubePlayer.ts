import { useCallback, useEffect, useRef, useState } from 'react';
import { radioEngine, type ModulationState } from '../audio/radioEngine';

/* Minimal YouTube IFrame API types */
interface YTPlayer {
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  nextVideo: () => void;
  previousVideo: () => void;
  playVideoAt: (index: number) => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setShuffle: (shufflePlaylist: boolean) => void;
  setLoop: (loopPlaylists: boolean) => void;
  setVolume: (volume: number) => void;
  getVolume: () => number;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  getVideoData: () => { video_id?: string; title?: string; author?: string };
  getPlaylistIndex: () => number;
  getPlaylist: () => string[] | null;
  cuePlaylist: (
    config:
      | {
          listType: 'playlist';
          list: string;
          index?: number;
          startSeconds?: number;
        }
      | {
          playlist: string[];
          index?: number;
          startSeconds?: number;
        }
  ) => void;
  loadPlaylist: (
    config:
      | {
          listType: 'playlist';
          list: string;
          index?: number;
          startSeconds?: number;
        }
      | {
          playlist: string[];
          index?: number;
          startSeconds?: number;
        }
  ) => void;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement,
    options: {
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: () => void;
        onStateChange?: (event: { data: number }) => void;
        onError?: (event: { data: number }) => void;
      };
    }
  ) => YTPlayer;
  PlayerState: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiLoadPromise: Promise<YTNamespace> | null = null;

function loadYouTubeAPI(): Promise<YTNamespace> {
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (apiLoadPromise) return apiLoadPromise;

  apiLoadPromise = new Promise<YTNamespace>((resolve, reject) => {
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevCallback?.();
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        reject(new Error('YouTube IFrame API loaded without Player constructor.'));
      }
    };

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        apiLoadPromise = null;
        reject(new Error('Unable to load YouTube IFrame API.'));
      };
      document.head.appendChild(script);
    }
  });

  return apiLoadPromise;
}

function detectIosVolumeLock(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua);
  const isIPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return isIOS || isIPadOS;
}

export interface PlayerStatus {
  isApiReady: boolean;
  hasTunedIn: boolean;
  isPlaying: boolean;
  isBuffering: boolean;
  currentVideoId: string | null;
  currentTitle: string;
  currentAuthor: string;
  currentTime: number;
  duration: number;
  volume: number;
  supportsVolumeControl: boolean;
  radioEffectsEnabled: boolean;
  isSweeping: boolean;
  isDipping: boolean;
  statusNote: string | null;
  errorMessage: string | null;
}

interface UseYouTubePlayerOptions {
  initialPlaylistId: string;
  initialVideoIds?: string[];
}

const MAX_CONSECUTIVE_SKIPS = 12;
const FADE_IN_DURATION_MS = 3000;
const INITIAL_VOLUME = 78;

function pickRandomMidPoint(duration: number): number {
  const minStart = duration * 0.12;
  const maxStart = Math.max(minStart + 1, Math.min(duration * 0.68, duration - 35));
  return Math.floor(minStart + Math.random() * (maxStart - minStart));
}

export function useYouTubePlayer(
  mountRef: React.RefObject<HTMLDivElement | null>,
  { initialPlaylistId, initialVideoIds }: UseYouTubePlayerOptions
) {
  const playerRef = useRef<YTPlayer | null>(null);
  const playlistIdRef = useRef(initialPlaylistId);
  const videoIdsRef = useRef<string[] | null>(
    initialVideoIds && initialVideoIds.length > 0 ? initialVideoIds : null
  );
  const hasTunedInRef = useRef(false);
  const isPlayingRef = useRef(false);
  const radioEnabledRef = useRef(true);
  const userVolumeRef = useRef(INITIAL_VOLUME);
  const supportsVolumeRef = useRef(!detectIosVolumeLock());
  const modulationRef = useRef<ModulationState>({
    dipMultiplier: 1,
    sweepDuckMultiplier: 1,
    isSweeping: false,
  });

  const fadeInMultiplierRef = useRef(1);
  const fadeRafRef = useRef<number | null>(null);
  const fadeDelayTimerRef = useRef<number | null>(null);
  const lastVideoIdRef = useRef<string | null>(null);
  const consecutiveErrorsRef = useRef(0);
  const pendingAutoPlayRef = useRef(false);
  const switchTimerRef = useRef<number | null>(null);
  const isSwitchingRef = useRef(false);
  const lastSwitchVideoIdRef = useRef<string | null>(null);
  const pendingRandomPickRef = useRef(false);
  const pendingRandomSeekRef = useRef(false);
  const fadeStartAtRef = useRef(0);

  const [status, setStatus] = useState<PlayerStatus>({
    isApiReady: false,
    hasTunedIn: false,
    isPlaying: false,
    isBuffering: false,
    currentVideoId: null,
    currentTitle: '',
    currentAuthor: '',
    currentTime: 0,
    duration: 0,
    volume: INITIAL_VOLUME,
    supportsVolumeControl: supportsVolumeRef.current,
    radioEffectsEnabled: true,
    isSweeping: false,
    isDipping: false,
    statusNote: null,
    errorMessage: null,
  });

  const applyEffectiveVolume = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;

    const base = userVolumeRef.current;

    // On iOS/iPadOS, WebKit ignores setVolume() inside YouTube iframes,
    // so we use mute()/unMute() when VOLUME is 0.
    if (!supportsVolumeRef.current) {
      try {
        if (base === 0) {
          if (!player.isMuted()) player.mute();
        } else {
          if (player.isMuted()) player.unMute();
        }
      } catch {
        // Ignore transient API readiness errors
      }
      return;
    }

    const mod = radioEnabledRef.current
      ? modulationRef.current.dipMultiplier * modulationRef.current.sweepDuckMultiplier
      : 1;
    const fade = radioEnabledRef.current ? fadeInMultiplierRef.current : 1;
    const effective = Math.round(Math.max(0, Math.min(100, base * mod * fade)));

    try {
      if (base === 0) {
        if (!player.isMuted()) player.mute();
        player.setVolume(0);
      } else {
        if (player.isMuted()) player.unMute();
        player.setVolume(effective);
      }
    } catch {
      // Ignore transient API readiness errors
    }
  }, []);

  const cancelFadeIn = useCallback(() => {
    if (fadeDelayTimerRef.current !== null) {
      window.clearTimeout(fadeDelayTimerRef.current);
      fadeDelayTimerRef.current = null;
    }
    if (fadeRafRef.current !== null) {
      cancelAnimationFrame(fadeRafRef.current);
      fadeRafRef.current = null;
    }
  }, []);

  const startFadeIn = useCallback(
    (delayMs = 0) => {
      cancelFadeIn();
      if (!supportsVolumeRef.current || !radioEnabledRef.current) {
        fadeInMultiplierRef.current = 1;
        applyEffectiveVolume();
        return;
      }

      const safeDelay = Math.min(1200, Math.max(0, delayMs));
      fadeInMultiplierRef.current = 0;
      applyEffectiveVolume();

      const beginRamp = () => {
        fadeDelayTimerRef.current = null;
        const start = performance.now();
        const step = (now: number) => {
          if (!isPlayingRef.current || !radioEnabledRef.current) {
            fadeInMultiplierRef.current = 1;
            applyEffectiveVolume();
            fadeRafRef.current = null;
            return;
          }
          const p = Math.min(1, (now - start) / FADE_IN_DURATION_MS);
          fadeInMultiplierRef.current = Math.pow(p, 0.85);
          applyEffectiveVolume();
          if (p < 1) {
            fadeRafRef.current = requestAnimationFrame(step);
          } else {
            fadeInMultiplierRef.current = 1;
            applyEffectiveVolume();
            fadeRafRef.current = null;
          }
        };
        fadeRafRef.current = requestAnimationFrame(step);
      };

      if (safeDelay > 30) {
        fadeDelayTimerRef.current = window.setTimeout(beginRamp, safeDelay);
      } else {
        beginRamp();
      }
    },
    [applyEffectiveVolume, cancelFadeIn]
  );

  // Sync initial volume & modulation subscription with radioEngine
  useEffect(() => {
    radioEngine.setVolume(userVolumeRef.current / 100);
    radioEngine.setCanModulateMusic(supportsVolumeRef.current);
    const unsub = radioEngine.subscribe((mod) => {
      modulationRef.current = mod;
      applyEffectiveVolume();
      setStatus((prev) => {
        const isDipping = mod.dipMultiplier < 0.92;
        if (prev.isSweeping === mod.isSweeping && prev.isDipping === isDipping) {
          return prev;
        }
        return { ...prev, isSweeping: mod.isSweeping, isDipping };
      });
    });
    return unsub;
  }, [applyEffectiveVolume]);

  // Initialize the single persistent YouTube player once
  useEffect(() => {
    let cancelled = false;

    const mount = mountRef.current;
    if (!mount) return;

    mount.innerHTML = '';
    const slot = document.createElement('div');
    slot.style.width = '100%';
    slot.style.height = '100%';
    mount.appendChild(slot);

    loadYouTubeAPI()
      .then((YT) => {
        if (cancelled) return;

        const player = new YT.Player(slot, {
          width: '100%',
          height: '100%',
          playerVars: {
            autoplay: 0,
            controls: 0,
            disablekb: 1,
            fs: 0,
            iv_load_policy: 3,
            modestbranding: 1,
            playsinline: 1,
            rel: 0,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              if (cancelled) return;
              playerRef.current = player;

              // Ensure unmuted & cued cleanly at startup
              try {
                if (userVolumeRef.current > 0) player.unMute();
                player.setVolume(userVolumeRef.current);
              } catch {
                // Ignore
              }

              if (videoIdsRef.current && videoIdsRef.current.length > 0) {
                player.cuePlaylist({
                  playlist: videoIdsRef.current,
                  index: 0,
                  startSeconds: 0,
                });
              } else {
                player.cuePlaylist({
                  listType: 'playlist',
                  list: playlistIdRef.current,
                  index: 0,
                });
                try {
                  player.setShuffle(true);
                } catch {
                  // Ignore
                }
              }
              try {
                player.setLoop(true);
              } catch {
                // Ignore
              }

              setStatus((prev) => ({
                ...prev,
                isApiReady: true,
                errorMessage: null,
              }));

              if (pendingAutoPlayRef.current) {
                pendingAutoPlayRef.current = false;
                if (videoIdsRef.current && videoIdsRef.current.length > 0) {
                  player.loadPlaylist({
                    playlist: videoIdsRef.current,
                    index: 0,
                    startSeconds: 0,
                  });
                } else {
                  player.loadPlaylist({
                    listType: 'playlist',
                    list: playlistIdRef.current,
                    index: 0,
                    startSeconds: 0,
                  });
                }
              }
            },
            onStateChange: (event) => {
              if (cancelled) return;
              const s = event.data;

              if (s === YT.PlayerState.PLAYING) {
                const data = player.getVideoData?.() ?? {};
                const vid = data.video_id ?? null;

                // Ignore stale playing ping from the previous station while switching
                if (
                  isSwitchingRef.current &&
                  lastSwitchVideoIdRef.current &&
                  vid === lastSwitchVideoIdRef.current
                ) {
                  return;
                }
                isSwitchingRef.current = false;

                // On station switch: hop to a random track inside the new playlist once loaded
                if (pendingRandomPickRef.current) {
                  const list = player.getPlaylist?.();
                  if (Array.isArray(list) && list.length > 1) {
                    pendingRandomPickRef.current = false;
                    const randomIdx = 1 + Math.floor(Math.random() * (list.length - 1));
                    try {
                      player.playVideoAt(randomIdx);
                      return;
                    } catch {
                      // Fall through and play index 0 normally
                    }
                  } else {
                    pendingRandomPickRef.current = false;
                  }
                }

                consecutiveErrorsRef.current = 0;
                isPlayingRef.current = true;
                radioEngine.setPlaying(true);

                // Jump into a random mid-song timestamp right after the static sweep
                const dur = player.getDuration?.() || 0;
                if (pendingRandomSeekRef.current && dur > 25) {
                  pendingRandomSeekRef.current = false;
                  try {
                    player.seekTo(pickRandomMidPoint(dur), true);
                  } catch {
                    // Ignore
                  }
                }

                if (vid && vid !== lastVideoIdRef.current) {
                  lastVideoIdRef.current = vid;
                  const remainingStatic = Math.max(0, fadeStartAtRef.current - performance.now());
                  fadeStartAtRef.current = 0;
                  startFadeIn(remainingStatic);
                } else {
                  fadeInMultiplierRef.current = 1;
                  applyEffectiveVolume();
                }

                setStatus((prev) => ({
                  ...prev,
                  isPlaying: true,
                  isBuffering: false,
                  currentVideoId: vid || prev.currentVideoId,
                  currentTitle: data.title || prev.currentTitle,
                  currentAuthor: data.author || prev.currentAuthor,
                  duration: dur || prev.duration,
                  statusNote: null,
                  errorMessage: null,
                }));
              } else if (s === YT.PlayerState.BUFFERING) {
                setStatus((prev) => ({
                  ...prev,
                  isBuffering: true,
                }));
              } else if (s === YT.PlayerState.PAUSED) {
                if (isSwitchingRef.current) return;
                isPlayingRef.current = false;
                radioEngine.setPlaying(false);
                cancelFadeIn();
                fadeInMultiplierRef.current = 1;
                setStatus((prev) => ({
                  ...prev,
                  isPlaying: false,
                  isBuffering: false,
                }));
              } else if (s === YT.PlayerState.ENDED) {
                if (isSwitchingRef.current) return;
                if (hasTunedInRef.current) {
                  try {
                    const list = player.getPlaylist?.();
                    const idx = player.getPlaylistIndex?.();
                    if (
                      Array.isArray(list) &&
                      list.length > 0 &&
                      typeof idx === 'number' &&
                      idx >= list.length - 1
                    ) {
                      player.playVideoAt(0);
                      return;
                    }
                  } catch {
                    // Fall through
                  }
                }
                isPlayingRef.current = false;
                radioEngine.setPlaying(false);
                setStatus((prev) => ({
                  ...prev,
                  isPlaying: false,
                  isBuffering: false,
                }));
              } else if (s === YT.PlayerState.CUED) {
                const data = player.getVideoData?.() ?? {};
                setStatus((prev) => ({
                  ...prev,
                  isBuffering: false,
                  currentVideoId: data.video_id || prev.currentVideoId,
                  currentTitle: data.title || prev.currentTitle,
                  currentAuthor: data.author || prev.currentAuthor,
                }));
                if (hasTunedInRef.current && isSwitchingRef.current) {
                  try {
                    player.playVideo();
                  } catch {
                    // Ignore
                  }
                }
              }
            },
            onError: (event) => {
              if (cancelled) return;
              const code = event.data;
              if (![2, 5, 100, 101, 150].includes(code)) return;

              // Never leave a switch guard stuck when the first video of a custom playlist fails
              isSwitchingRef.current = false;
              pendingRandomPickRef.current = false;

              consecutiveErrorsRef.current += 1;
              if (consecutiveErrorsRef.current >= MAX_CONSECUTIVE_SKIPS) {
                isPlayingRef.current = false;
                radioEngine.setPlaying(false);
                fadeInMultiplierRef.current = 1;
                setStatus((prev) => ({
                  ...prev,
                  isPlaying: false,
                  isBuffering: false,
                  statusNote: null,
                  errorMessage:
                    'This station’s tracks couldn’t play right now. Try another station.',
                }));
                return;
              }

              setStatus((prev) => ({
                ...prev,
                statusNote: 'Skipping unavailable track…',
              }));

              if (hasTunedInRef.current) {
                window.setTimeout(() => {
                  try {
                    player.nextVideo();
                  } catch {
                    // Ignore
                  }
                }, 260);
              }
            },
          },
        });
      })
      .catch(() => {
        if (cancelled) return;
        setStatus((prev) => ({
          ...prev,
          errorMessage: 'Could not reach YouTube’s player. Check your connection and refresh.',
        }));
      });

    return () => {
      cancelled = true;
      if (switchTimerRef.current !== null) {
        window.clearTimeout(switchTimerRef.current);
        switchTimerRef.current = null;
      }
      cancelFadeIn();
      try {
        playerRef.current?.destroy();
      } catch {
        // Ignore destroy errors
      }
      playerRef.current = null;
    };
  }, [applyEffectiveVolume, cancelFadeIn, mountRef, startFadeIn]);

  // Gentle progress, metadata, and safety unmute/seek poll
  useEffect(() => {
    const id = window.setInterval(() => {
      const player = playerRef.current;
      if (!player) return;

      try {
        const data = player.getVideoData?.() ?? {};
        const ct = player.getCurrentTime?.() || 0;
        const dur = player.getDuration?.() || 0;

        // Safety net: never leave music stuck at 0 volume if playing without an active fade
        if (
          isPlayingRef.current &&
          fadeInMultiplierRef.current < 0.05 &&
          fadeRafRef.current === null &&
          fadeDelayTimerRef.current === null
        ) {
          fadeInMultiplierRef.current = 1;
          applyEffectiveVolume();
        }

        // Fallback mid-song seek if duration wasn't ready on the first PLAYING tick
        if (pendingRandomSeekRef.current && isPlayingRef.current && !isSwitchingRef.current && dur > 25) {
          pendingRandomSeekRef.current = false;
          try {
            player.seekTo(pickRandomMidPoint(dur), true);
          } catch {
            // Ignore
          }
        }

        setStatus((prev) => {
          const vid = data.video_id || prev.currentVideoId;
          const title = data.title || prev.currentTitle;
          const author = data.author || prev.currentAuthor;
          if (
            Math.abs(prev.currentTime - ct) < 0.2 &&
            Math.abs(prev.duration - dur) < 0.2 &&
            prev.currentVideoId === vid &&
            prev.currentTitle === title &&
            prev.currentAuthor === author
          ) {
            return prev;
          }
          return {
            ...prev,
            currentTime: ct,
            duration: dur,
            currentVideoId: vid,
            currentTitle: title,
            currentAuthor: author,
          };
        });
      } catch {
        // Ignore transient player polling errors
      }
    }, 450);

    return () => window.clearInterval(id);
  }, [applyEffectiveVolume]);

  const tuneIn = useCallback(() => {
    hasTunedInRef.current = true;
    radioEngine.unlock();
    radioEngine.setVolume(userVolumeRef.current / 100);
    radioEngine.setEnabled(radioEnabledRef.current);

    // Play a short dial static burst right on initial Tune In before the song emerges
    const sweepMs = radioEnabledRef.current
      ? radioEngine.triggerStationSweep({ minSec: 0.95, maxSec: 1.3 })
      : 0;
    fadeStartAtRef.current =
      sweepMs > 0 ? performance.now() + Math.min(950, sweepMs * 0.72) : 0;

    setStatus((prev) => ({
      ...prev,
      hasTunedIn: true,
      errorMessage: null,
      statusNote: null,
    }));

    const player = playerRef.current;
    if (player) {
      consecutiveErrorsRef.current = 0;
      lastVideoIdRef.current = null;
      if (supportsVolumeRef.current && radioEnabledRef.current && sweepMs > 0) {
        cancelFadeIn();
        fadeInMultiplierRef.current = 0;
      } else {
        fadeInMultiplierRef.current = 1;
      }
      try {
        if (userVolumeRef.current > 0) player.unMute();
        applyEffectiveVolume();
        player.playVideo();
      } catch {
        // Fallback if cuePlaylist wasn't ready
        try {
          if (videoIdsRef.current && videoIdsRef.current.length > 0) {
            player.loadPlaylist({
              playlist: videoIdsRef.current,
              index: 0,
              startSeconds: 0,
            });
          } else {
            player.loadPlaylist({
              listType: 'playlist',
              list: playlistIdRef.current,
              index: 0,
              startSeconds: 0,
            });
          }
        } catch {
          // Ignore
        }
      }
    } else {
      pendingAutoPlayRef.current = true;
    }
  }, [applyEffectiveVolume, cancelFadeIn]);

  const togglePlay = useCallback(() => {
    if (!hasTunedInRef.current) {
      tuneIn();
      return;
    }
    const player = playerRef.current;
    if (!player) return;

    if (isPlayingRef.current) {
      player.pauseVideo();
    } else {
      radioEngine.unlock();
      fadeInMultiplierRef.current = 1;
      applyEffectiveVolume();
      player.playVideo();
    }
  }, [applyEffectiveVolume, tuneIn]);

  const next = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    consecutiveErrorsRef.current = 0;
    lastVideoIdRef.current = null;
    if (!hasTunedInRef.current) {
      hasTunedInRef.current = true;
      radioEngine.unlock();
      setStatus((prev) => ({ ...prev, hasTunedIn: true }));
    }
    try {
      const list = player.getPlaylist?.();
      const idx = player.getPlaylistIndex?.();
      if (
        Array.isArray(list) &&
        list.length > 0 &&
        typeof idx === 'number' &&
        idx >= list.length - 1
      ) {
        player.playVideoAt(0);
        return;
      }
    } catch {
      // Fall through to nextVideo
    }
    player.nextVideo();
  }, []);

  const prev = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    consecutiveErrorsRef.current = 0;
    lastVideoIdRef.current = null;
    if (!hasTunedInRef.current) {
      hasTunedInRef.current = true;
      radioEngine.unlock();
      setStatus((prev) => ({ ...prev, hasTunedIn: true }));
    }
    try {
      const list = player.getPlaylist?.();
      const idx = player.getPlaylistIndex?.();
      if (
        Array.isArray(list) &&
        list.length > 0 &&
        typeof idx === 'number' &&
        idx <= 0
      ) {
        player.playVideoAt(list.length - 1);
        return;
      }
    } catch {
      // Fall through to previousVideo
    }
    player.previousVideo();
  }, []);

  const seekTo = useCallback((seconds: number) => {
    const player = playerRef.current;
    if (!player) return;
    player.seekTo(seconds, true);
    setStatus((prev) => ({ ...prev, currentTime: seconds }));
  }, []);

  const setVolume = useCallback(
    (vol: number) => {
      const clamped = Math.max(0, Math.min(100, Math.round(vol)));
      userVolumeRef.current = clamped;
      // Scale BOTH the YouTube player AND the Web Audio static/hiss/crackle/sweep layer
      radioEngine.setVolume(clamped / 100);
      applyEffectiveVolume();
      setStatus((prev) => ({ ...prev, volume: clamped }));
    },
    [applyEffectiveVolume]
  );

  const setRadioEffectsEnabled = useCallback(
    (enabled: boolean) => {
      radioEnabledRef.current = enabled;
      radioEngine.setEnabled(enabled);
      if (!enabled) {
        cancelFadeIn();
        fadeInMultiplierRef.current = 1;
      }
      applyEffectiveVolume();
      setStatus((prev) => ({ ...prev, radioEffectsEnabled: enabled }));
    },
    [applyEffectiveVolume, cancelFadeIn]
  );

  const switchStation = useCallback(
    (
      playlistId: string,
      options?: { randomEntry?: boolean; videoIds?: string[] }
    ) => {
      const randomEntry = options?.randomEntry ?? true;
      const curatedIds =
        options?.videoIds && options.videoIds.length > 0 ? options.videoIds : null;

      playlistIdRef.current = playlistId;
      videoIdsRef.current = curatedIds;
      consecutiveErrorsRef.current = 0;

      if (switchTimerRef.current !== null) {
        window.clearTimeout(switchTimerRef.current);
        switchTimerRef.current = null;
      }

      const player = playerRef.current;
      try {
        const prevData = player?.getVideoData?.();
        lastSwitchVideoIdRef.current = prevData?.video_id ?? null;
      } catch {
        lastSwitchVideoIdRef.current = null;
      }
      lastVideoIdRef.current = null;

      setStatus((prev) => ({
        ...prev,
        errorMessage: null,
        statusNote: null,
        currentTime: 0,
        duration: 0,
        currentVideoId: null,
        currentTitle: '',
        currentAuthor: '',
      }));

      if (!player) return;

      const startIdx =
        curatedIds && randomEntry
          ? Math.floor(Math.random() * curatedIds.length)
          : 0;

      if (hasTunedInRef.current) {
        isSwitchingRef.current = true;
        // For curated arrays we already pick a random startIdx directly — no double hop needed
        pendingRandomPickRef.current = randomEntry && !curatedIds;
        pendingRandomSeekRef.current = randomEntry;

        radioEngine.unlock();
        const sweepMs = radioEngine.triggerStationSweep();
        fadeStartAtRef.current =
          sweepMs > 0 ? performance.now() + Math.min(1000, sweepMs * 0.65) : 0;

        if (supportsVolumeRef.current && radioEnabledRef.current && sweepMs > 0) {
          cancelFadeIn();
          fadeInMultiplierRef.current = 0;
        } else {
          fadeInMultiplierRef.current = 1;
        }

        // Call loadPlaylist synchronously inside the user-gesture handler so mobile/iOS
        // browsers preserve playback permission instead of stalling in CUED state.
        try {
          if (userVolumeRef.current > 0) player.unMute();
          applyEffectiveVolume();
          if (curatedIds) {
            player.loadPlaylist({
              playlist: curatedIds,
              index: startIdx,
              startSeconds: 0,
            });
          } else {
            player.loadPlaylist({
              listType: 'playlist',
              list: playlistId,
              index: 0,
              startSeconds: 0,
            });
            try {
              player.setShuffle(true);
            } catch {
              // Ignore
            }
          }
          try {
            player.setLoop(true);
          } catch {
            // Ignore
          }
        } catch {
          isSwitchingRef.current = false;
          pendingRandomPickRef.current = false;
          pendingRandomSeekRef.current = false;
        }
      } else {
        try {
          if (curatedIds) {
            player.cuePlaylist({
              playlist: curatedIds,
              index: startIdx,
              startSeconds: 0,
            });
          } else {
            player.cuePlaylist({
              listType: 'playlist',
              list: playlistId,
              index: 0,
            });
          }
        } catch {
          // Ignore
        }
      }
    },
    [applyEffectiveVolume, cancelFadeIn]
  );

  return {
    status,
    tuneIn,
    togglePlay,
    next,
    prev,
    seekTo,
    setVolume,
    setRadioEffectsEnabled,
    switchStation,
  };
}
