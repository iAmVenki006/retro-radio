import React, { useEffect, useRef, useState } from 'react';
import {
  RADIO_EDITIONS,
  RADIO_LANGUAGE_ORDER,
  type RadioLanguage,
} from '../config/stations';
import { radioEngine } from '../audio/radioEngine';

interface LanguageSwitcherProps {
  activeLanguage: RadioLanguage;
  onSelectLanguage: (lang: RadioLanguage) => void;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  activeLanguage,
  onSelectLanguage,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const current = RADIO_EDITIONS[activeLanguage];

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  const handleToggle = () => {
    radioEngine.playKnobTick('soft');
    setOpen((prev) => !prev);
  };

  const handlePick = (lang: RadioLanguage) => {
    radioEngine.unlock();
    radioEngine.playKnobTick('detent');
    try {
      navigator.vibrate?.(14);
    } catch {
      // Ignore
    }
    setOpen(false);
    if (lang !== activeLanguage) {
      onSelectLanguage(lang);
    }
  };

  return (
    <div ref={containerRef} className="lang-switcher">
      <div className="lang-pill-wrap">
        <span className="lang-glow-dot" aria-hidden="true" />
        <button
          type="button"
          className={`lang-pill-btn ${open ? 'is-open' : ''}`}
          onClick={handleToggle}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={`Language station: ${current.label}. Switch radio language`}
        >
          <span className="lang-pill-label">{current.label}</span>
          <svg
            className={`lang-pill-chevron ${open ? 'is-open' : ''}`}
            viewBox="0 0 16 16"
            width="12"
            height="12"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M4 6l4 4 4-4" />
          </svg>
        </button>
      </div>

      {open && (
        <div className="lang-menu" role="listbox" aria-label="Select radio language">
          {RADIO_LANGUAGE_ORDER.map((lang) => {
            const edition = RADIO_EDITIONS[lang];
            const isSelected = lang === activeLanguage;
            return (
              <button
                key={lang}
                type="button"
                role="option"
                aria-selected={isSelected}
                className={`lang-menu-item ${isSelected ? 'is-active' : ''}`}
                onClick={() => handlePick(lang)}
              >
                <span
                  className={`lang-menu-dot ${isSelected ? 'is-active' : ''}`}
                  aria-hidden="true"
                />
                <span className="lang-menu-label">{edition.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
