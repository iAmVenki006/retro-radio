import React, { useEffect, useState } from 'react';

interface EarphonesIntroProps {
  onDone: () => void;
}

/**
 * Calm black opening screen (~4.1s total, strictly under 5s):
 * - Headphones drop gently from above and settle at center.
 * - "Trust me, this hits different with earphones." fades in below.
 * - Fades smoothly out to reveal the evening scene.
 * Tap or click anywhere to skip immediately.
 */
export const EarphonesIntro: React.FC<EarphonesIntroProps> = ({ onDone }) => {
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => {
      setFadingOut(true);
    }, 3250);

    const doneTimer = window.setTimeout(() => {
      onDone();
    }, 4100);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onDone]);

  const handleSkip = () => {
    if (!fadingOut) {
      setFadingOut(true);
      window.setTimeout(onDone, 400);
    }
  };

  return (
    <div
      className={`earphones-intro ${fadingOut ? 'is-exiting' : ''}`}
      onClick={handleSkip}
      role="status"
      aria-live="polite"
      aria-label="Trust me, this hits different with earphones."
    >
      <div className="earphones-drop">
        <svg
          className="earphones-svg"
          viewBox="0 0 120 120"
          width="88"
          height="88"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {/* Headband arch */}
          <path d="M22 64 C22 36, 39 18, 60 18 C81 18, 98 36, 98 64" />
          {/* Left cushion */}
          <rect x="14" y="60" width="16" height="32" rx="8" fill="rgba(255,255,255,0.08)" />
          <path d="M30 64 L30 88" strokeWidth="2.4" opacity="0.65" />
          {/* Right cushion */}
          <rect x="90" y="60" width="16" height="32" rx="8" fill="rgba(255,255,255,0.08)" />
          <path d="M90 64 L90 88" strokeWidth="2.4" opacity="0.65" />
          {/* Subtle delicate cord hint */}
          <path
            d="M22 92 C22 104, 34 108, 44 106"
            strokeWidth="1.8"
            opacity="0.45"
          />
        </svg>
      </div>

      <p className="earphones-text">
        Trust me, this hits different with earphones.
      </p>
    </div>
  );
};
