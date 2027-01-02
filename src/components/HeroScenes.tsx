import React, { useEffect, useState } from 'react';
import type { HeroSceneItem } from '../config/scenes';

interface HeroScenesProps {
  scenes: HeroSceneItem[];
  activeIndex: number;
  isPlaying: boolean;
}

/**
 * Full-bleed cross-fading painted hero scenes.
 * No carousel buttons or dots — scenes quietly evolve as playback progresses.
 */
export const HeroScenes: React.FC<HeroScenesProps> = ({
  scenes,
  activeIndex,
  isPlaying,
}) => {
  const safeIndex = scenes.length > 0 ? activeIndex % scenes.length : 0;

  // Preload all images in the active orientation set so cross-fades never flash
  const [loaded, setLoaded] = useState<Record<string, boolean>>({});
  useEffect(() => {
    scenes.forEach((scene) => {
      const img = new Image();
      img.src = scene.src;
      if (img.complete) {
        setLoaded((prev) => (prev[scene.id] ? prev : { ...prev, [scene.id]: true }));
      } else {
        img.onload = () => {
          setLoaded((prev) => (prev[scene.id] ? prev : { ...prev, [scene.id]: true }));
        };
      }
    });
  }, [scenes]);

  return (
    <div
      className={`hero-scenes ${isPlaying ? 'is-playing' : ''}`}
      aria-hidden="true"
    >
      {scenes.map((scene, idx) => {
        const isActive = idx === safeIndex;
        return (
          <img
            key={scene.id}
            src={scene.src}
            alt=""
            decoding="async"
            loading={idx === 0 ? 'eager' : 'lazy'}
            className={`hero-scene-img ${isActive ? 'is-active' : ''} ${
              loaded[scene.id] ? 'is-loaded' : ''
            }`}
            style={{ objectPosition: scene.objectPosition || 'center center' }}
          />
        );
      })}

      {/* Very soft dark scrim at top and bottom edge so wordmark & pill stay legible */}
      <div className="hero-scrim-top" />
      <div className="hero-scrim-bottom" />
      <div className="hero-vignette" />
    </div>
  );
};
