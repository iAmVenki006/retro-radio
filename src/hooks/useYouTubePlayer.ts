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
  cuePlaylist: (config: {
    listType: 'playlist';
    list: string;
    index?: number;
    startSeconds?: number;
  }) => void;
  loadPlaylist: (config: {
    listType: 'playlist';
    list: string;
    index?: number;
    startSeconds?: number;
  }) => void;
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

/**
 * iOS & iPadOS WebKit ignore programmatic setVolume() calls.
 * Detecting this lets us cleanly skip volume dips & ducking without breaking anything.
 */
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
  onAutoSkip?: () => void;
}

const MAX_CONSECUTIVE_SKIPS = 12;
const FADE_IN_DURATION_MS = 3000;

export function useYouTubePlayer(
  mountRef: React.RefObject<HTMLDivElement | null>,
  { initialPlaylistId }: UseYouTubePlayerOptions
) {
  const playerRef = useRef<YTPlayer | null>(null);
  const playlistIdRef = useRef(initialPlaylistId);
  const hasTunedInRef = useRef(false);
  const isPlayingRef = useRef(false);
  const radioEnabledRef = useRef(true);
  const userVolumeRef = useRef(78);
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
  const playlistPollTimerRef = useRef<number | null>(null);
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
    volume: 78,
    supportsVolumeControl: supportsVolumeRef.current,
    radioEffectsEnabled: true,
    isSweeping: false,
    isDipping: false,
    statusNote: null,
    errorMessage: null,
  });

  const applyEffectiveVolume = useCallback(() => {
    const player = playerRef.current;
    if (!player || !supportsVolumeRef.current) return;

    const base = userVolumeRef.current;
    const mod = radioEnabledRef.current
      ? modulationRef.current.dipMultiplier * modulationRef.current.sweepDuckMultiplier
      : 1;
    const fade = radioEnabledRef.current ? fadeInMultiplierRef.current : 1;
    const effective = Math.round(Math.max(0, Math.min(100, base * mod * fade)));

    try {
      if (effective === 0 && base === 0) {
        if (!player.isMuted()) player.mute();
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
          // Warm ease-out so the broadcast emerges smoothly from the static
          fadeInMultiplierRef.current = Math.pow(p, 0.85);
          applyEffectiveVolume();
          if (p < 1) {
            fadeRafRef.current = requestAnimationFrame(step);
          } else {
            fadeRafRef.current = null;
          }
        };
        fadeRafRef.current = requestAnimationFrame(step);
      };

      if (delayMs > 30) {
        fadeDelayTimerRef.current = window.setTimeout(beginRamp, delayMs);
      } else {
        beginRamp();
      }
    },
    [applyEffectiveVolume, cancelFadeIn]
  );

  // Subscribe once to radioEngine modulation updates
  useEffect(() => {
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

    // Fresh inner div so StrictMode cleanup never collides with iframe replacement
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

              // Cue the first playlist immediately (no autoplay with sound)
              player.cuePlaylist({
                listType: 'playlist',
                list: playlistIdRef.current,
                index: 0,
              });

              applyEffectiveVolume();

              setStatus((prev) => ({
                ...prev,
                isApiReady: true,
                errorMessage: null,
              }));

              if (pendingAutoPlayRef.current) {
                pendingAutoPlayRef.current = false;
                player.playVideo();
              }
            },
            onStateChange: (event) => {
              if (cancelled) return;
              const s = event.data;

              if (s === YT.PlayerState.PLAYING) {
                consecutiveErrorsRef.current = 0;
                isPlayingRef.current = true;
                radioEngine.setPlaying(true);

                const data = player.getVideoData?.() ?? {};
                const vid = data.video_id ?? null;

                // Ignore stale playing event if a station switch just started with the old video
                if (
                  isSwitchingRef.current &&
                  lastSwitchVideoIdRef.current &&
                  vid === lastSwitchVideoIdRef.current
                ) {
                  return;
                }
                isSwitchingRef.current = false;

                // On station switches, jump once into a random mid-song timestamp
                // and fade in right after the static sweep finishes.
                const dur = player.getDuration?.() || 0;
                if (pendingRandomSeekRef.current && dur > 25) {
                  pendingRandomSeekRef.current = false;
                  const minStart = dur * 0.12;
                  const maxStart = Math.max(minStart + 1, Math.min(dur * 0.68, dur - 35));
                  const targetSec = Math.floor(minStart + Math.random() * (maxStart - minStart));
                  try {
                    player.seekTo(targetSec, true);
                  } catch {
                    // Ignore seek errors
                  }
                }

                if (vid && vid !== lastVideoIdRef.current) {
                  lastVideoIdRef.current = vid;
                  const remainingStatic = Math.max(0, fadeStartAtRef.current - performance.now());
                  fadeStartAtRef.current = 0;
                  startFadeIn(remainingStatic);
                } else {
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
                setStatus((prev) => ({
                  ...prev,
                  isPlaying: false,
                  isBuffering: false,
                }));
              } else if (s === YT.PlayerState.ENDED) {
                if (isSwitchingRef.current) return;
                // Playlist advances automatically; only pause if it stops completely
                isPlayingRef.current = false;
                radioEngine.setPlaying(false);
                setStatus((prev) => ({
                  ...prev,
                  isPlaying: false,
                  isBuffering: false,
                }));
              } else if (s === YT.PlayerState.CUED) {
                const data = player.getVideoData?.() ?? {};
                if (pendingRandomPickRef.current) {
                  pendingRandomPickRef.current = false;
                  if (playlistPollTimerRef.current !== null) {
                    window.clearInterval(playlistPollTimerRef.current);
                    playlistPollTimerRef.current = null;
                  }
                  const list = player.getPlaylist?.();
                  const idx =
                    Array.isArray(list) && list.length > 1
                      ? Math.floor(Math.random() * list.length)
                      : 0;
                  try {
                    player.playVideoAt(idx);
                  } catch {
                    try {
                      player.playVideo();
                    } catch {
                      // Ignore
                    }
                  }
                  return;
                }
                setStatus((prev) => ({
                  ...prev,
                  isBuffering: false,
                  currentVideoId: data.video_id || prev.currentVideoId,
                  currentTitle: data.title || prev.currentTitle,
                  currentAuthor: data.author || prev.currentAuthor,
                }));
              }
            },
            onError: (event) => {
              if (cancelled) return;
              // 2 = invalid param, 5 = HTML5 error, 100 = removed/private, 101/150 = embed disabled
              const code = event.data;
              if (![2, 5, 100, 101, 150].includes(code)) return;

              consecutiveErrorsRef.current += 1;
              if (consecutiveErrorsRef.current >= MAX_CONSECUTIVE_SKIPS) {
                isPlayingRef.current = false;
                radioEngine.setPlaying(false);
                setStatus((prev) => ({
                  ...prev,
                  isPlaying: false,
                  isBuffering: false,
                  statusNote: null,
                  errorMessage:
                    'This station’s videos couldn’t be embedded right now. Try another station on the dial.',
                }));
                return;
              }

              setStatus((prev) => ({
                ...prev,
                statusNote: 'Skipping an unavailable track…',
              }));

              if (hasTunedInRef.current) {
                window.setTimeout(() => {
                  try {
                    player.nextVideo();
                  } catch {
                    // Ignore
                  }
                }, 320);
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
      if (playlistPollTimerRef.current !== null) {
        window.clearInterval(playlistPollTimerRef.current);
        playlistPollTimerRef.current = null;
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

  // Gentle progress & metadata poll while playing
  useEffect(() => {
    const id = window.setInterval(() => {
      const player = playerRef.current;
      if (!player) return;

      try {
        const data = player.getVideoData?.() ?? {};
        const ct = player.getCurrentTime?.() || 0;
        const dur = player.getDuration?.() || 0;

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
  }, []);

  const tuneIn = useCallback(() => {
    hasTunedInRef.current = true;
    radioEngine.unlock();
    radioEngine.setEnabled(radioEnabledRef.current);

    setStatus((prev) => ({
      ...prev,
      hasTunedIn: true,
      errorMessage: null,
      statusNote: null,
    }));

    const player = playerRef.current;
    if (player) {
      consecutiveErrorsRef.current = 0;
      lastVideoIdRef.current = null; // triggers 3 s fade-in on first playing song
      player.playVideo();
    } else {
      pendingAutoPlayRef.current = true;
    }
  }, []);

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
      player.playVideo();
    }
  }, [tuneIn]);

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
    (playlistId: string, options?: { randomEntry?: boolean }) => {
      const randomEntry = options?.randomEntry ?? true;
      playlistIdRef.current = playlistId;
      consecutiveErrorsRef.current = 0;

      if (switchTimerRef.current !== null) {
        window.clearTimeout(switchTimerRef.current);
        switchTimerRef.current = null;
      }
      if (playlistPollTimerRef.current !== null) {
        window.clearInterval(playlistPollTimerRef.current);
        playlistPollTimerRef.current = null;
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

      if (hasTunedInRef.current) {
        isSwitchingRef.current = true;
        pendingRandomPickRef.current = randomEntry;
        pendingRandomSeekRef.current = randomEntry;

        radioEngine.unlock();
        const sweepMs = radioEngine.triggerStationSweep();
        // Hold song muted under the initial static burst, then fade in cleanly
        fadeStartAtRef.current = sweepMs > 0 ? performance.now() + sweepMs * 0.72 : 0;
        if (supportsVolumeRef.current && radioEnabledRef.current && sweepMs > 0) {
          cancelFadeIn();
          fadeInMultiplierRef.current = 0;
          applyEffectiveVolume();
        }

        // Clear the old queue pointer before loading the new playlist
        try {
          player.stopVideo();
        } catch {
          // Ignore
        }

        const targetId = playlistId;
        switchTimerRef.current = window.setTimeout(() => {
          switchTimerRef.current = null;
          if (playlistIdRef.current !== targetId) return;
          const p = playerRef.current;
          if (!p) return;

          if (randomEntry) {
            try {
              p.cuePlaylist({
                listType: 'playlist',
                list: targetId,
                index: 0,
              });
            } catch {
              isSwitchingRef.current = false;
              pendingRandomPickRef.current = false;
              pendingRandomSeekRef.current = false;
              return;
            }

            // Fallback poll in case CUED fires early before getPlaylist() populates
            let attempts = 0;
            playlistPollTimerRef.current = window.setInterval(() => {
              attempts += 1;
              if (playlistIdRef.current !== targetId || !pendingRandomPickRef.current) {
                if (playlistPollTimerRef.current !== null) {
                  window.clearInterval(playlistPollTimerRef.current);
                  playlistPollTimerRef.current = null;
                }
                return;
              }
              try {
                const list = p.getPlaylist?.();
                if ((Array.isArray(list) && list.length > 0) || attempts >= 10) {
                  pendingRandomPickRef.current = false;
                  if (playlistPollTimerRef.current !== null) {
                    window.clearInterval(playlistPollTimerRef.current);
                    playlistPollTimerRef.current = null;
                  }
                  const idx =
                    Array.isArray(list) && list.length > 1
                      ? Math.floor(Math.random() * list.length)
                      : 0;
                  p.playVideoAt(idx);
                }
              } catch {
                if (attempts >= 10) {
                  pendingRandomPickRef.current = false;
                  isSwitchingRef.current = false;
                  if (playlistPollTimerRef.current !== null) {
                    window.clearInterval(playlistPollTimerRef.current);
                    playlistPollTimerRef.current = null;
                  }
                }
              }
            }, 140);
          } else {
            try {
              p.loadPlaylist({
                listType: 'playlist',
                list: targetId,
                index: 0,
                startSeconds: 0,
              });
            } catch {
              isSwitchingRef.current = false;
            }
          }
        }, 220);
      } else {
        try {
          player.cuePlaylist({
            listType: 'playlist',
            list: playlistId,
            index: 0,
          });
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
