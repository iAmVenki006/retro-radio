import React, { useCallback, useEffect, useRef, useState } from 'react';
import { radioEngine } from '../audio/radioEngine';

interface RotaryKnobProps {
  id: string;
  label: string;
  /** Optional shorter label shown on narrow mobile screens */
  mobileLabel?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  /** Optional subtle arc scale above the knob (e.g. for OFF · VOLUME) */
  showArc?: boolean;
  /** Optional notch positions along [min, max] where a stronger detent pulse fires */
  detents?: number[];
  onChange: (value: number) => void;
  onCommit?: (value: number) => void;
  valueText?: string;
  minAngle?: number;
  maxAngle?: number;
  powerThreshold?: number;
}

function triggerVibrate(pattern: number | number[]) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Unsupported or blocked silently
  }
}

// Precompute 36 fine precision knurl lines around the outer rim (r = 33.5..37.5)
const KNURL_TICKS = Array.from({ length: 36 }, (_, i) => {
  const rad = (i * 10 * Math.PI) / 180;
  return {
    i,
    x1: 42 + Math.cos(rad) * 33.5,
    y1: 42 + Math.sin(rad) * 33.5,
    x2: 42 + Math.cos(rad) * 37.5,
    y2: 42 + Math.sin(rad) * 37.5,
  };
});

export const RotaryKnob: React.FC<RotaryKnobProps> = ({
  id,
  label,
  mobileLabel,
  value,
  min,
  max,
  step = 1,
  showArc = false,
  detents,
  onChange,
  onCommit,
  valueText,
  minAngle = -135,
  maxAngle = 135,
  powerThreshold,
}) => {
  const knobRef = useRef<HTMLDivElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [pulseKind, setPulseKind] = useState<'none' | 'soft' | 'detent'>('none');
  const pulseTimerRef = useRef<number | null>(null);
  const lastVibrateAtRef = useRef(0);

  const dragStateRef = useRef<{
    active: boolean;
    mode: 'radial' | 'vertical';
    cx: number;
    cy: number;
    startY: number;
    startValue: number;
    lastAngle: number;
    accumValue: number;
  }>({
    active: false,
    mode: 'radial',
    cx: 0,
    cy: 0,
    startY: 0,
    startValue: value,
    lastAngle: 0,
    accumValue: value,
  });

  const lastValueRef = useRef(value);
  const lastStepBucketRef = useRef(
    Math.round((value - min) / Math.max(step * 4, (max - min) / 18))
  );
  const lastDetentRef = useRef<number | null>(null);
  const wheelCommitTimerRef = useRef<number | null>(null);
  const valueRef = useRef(value);
  valueRef.current = value;

  // Keep internal haptic/step refs synced when value changes externally (e.g. from the player slider)
  useEffect(() => {
    if (!dragStateRef.current.active) {
      lastValueRef.current = value;
      lastStepBucketRef.current = Math.round(
        (value - min) / Math.max(step * 4, (max - min) / 18)
      );
    }
  }, [max, min, step, value]);

  const firePulse = useCallback((kind: 'soft' | 'detent' | 'power') => {
    const now = performance.now();
    // Small spacing so Android motors never swallow rapid back-to-back buzzes
    const minGap = kind === 'soft' ? 48 : 20;
    if (now - lastVibrateAtRef.current >= minGap) {
      lastVibrateAtRef.current = now;
      if (kind === 'power') {
        triggerVibrate([30, 22, 18]);
      } else if (kind === 'detent') {
        triggerVibrate(26);
      } else {
        triggerVibrate(14);
      }
    }

    radioEngine.playKnobTick(kind);
    setPulseKind(kind === 'soft' ? 'soft' : 'detent');

    if (pulseTimerRef.current !== null) {
      window.clearTimeout(pulseTimerRef.current);
    }
    pulseTimerRef.current = window.setTimeout(() => {
      setPulseKind('none');
      pulseTimerRef.current = null;
    }, 95);
  }, []);

  const emitValueWithHaptics = useCallback(
    (raw: number) => {
      const clamped = Math.max(min, Math.min(max, raw));
      const stepped = Math.round(clamped / step) * step;
      const rounded = Math.round(stepped * 100) / 100;
      const prev = lastValueRef.current;

      if (Math.abs(rounded - prev) < 1e-4) return;
      lastValueRef.current = rounded;

      if (
        powerThreshold !== undefined &&
        ((prev > powerThreshold && rounded <= powerThreshold) ||
          (prev <= powerThreshold && rounded > powerThreshold))
      ) {
        firePulse('power');
      } else {
        let hitDetent: number | null = null;
        if (detents && detents.length > 0) {
          const tol = (max - min) * 0.022;
          for (const d of detents) {
            if (Math.abs(rounded - d) <= tol) {
              hitDetent = d;
              break;
            }
          }
        }

        if (hitDetent !== null && hitDetent !== lastDetentRef.current) {
          lastDetentRef.current = hitDetent;
          firePulse('detent');
        } else {
          if (hitDetent === null) lastDetentRef.current = null;
          const bucket = Math.round((rounded - min) / ((max - min) / 18));
          if (bucket !== lastStepBucketRef.current) {
            lastStepBucketRef.current = bucket;
            firePulse('soft');
          }
        }
      }

      onChange(rounded);
    },
    [detents, firePulse, max, min, onChange, powerThreshold, step]
  );

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
      if (wheelCommitTimerRef.current !== null) window.clearTimeout(wheelCommitTimerRef.current);
    };
  }, []);

  // Trackpad two-finger scroll / mouse wheel support
  useEffect(() => {
    const el = knobRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      radioEngine.unlock();
      // Scroll up / right = clockwise (increase); down / left = counter-clockwise (decrease)
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? -e.deltaY : e.deltaX;
      const range = max - min;
      const next = valueRef.current + (delta / 260) * range;
      emitValueWithHaptics(next);

      if (wheelCommitTimerRef.current !== null) {
        window.clearTimeout(wheelCommitTimerRef.current);
      }
      wheelCommitTimerRef.current = window.setTimeout(() => {
        wheelCommitTimerRef.current = null;
        onCommit?.(lastValueRef.current);
      }, 280);
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [emitValueWithHaptics, max, min, onCommit]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    radioEngine.unlock();

    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);

    // Pure radial twist anywhere outside dead-center so the notch follows your finger 1:1
    // clockwise = always increase, counter-clockwise = always decrease.
    const mode: 'radial' | 'vertical' = dist >= 12 ? 'radial' : 'vertical';

    dragStateRef.current = {
      active: true,
      mode,
      cx,
      cy,
      startY: e.clientY,
      startValue: valueRef.current,
      lastAngle: Math.atan2(dy, dx),
      accumValue: valueRef.current,
    };
    lastValueRef.current = valueRef.current;
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors on older mobile browsers
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state.active) return;

    const range = max - min;

    if (state.mode === 'radial') {
      const dx = e.clientX - state.cx;
      const dy = e.clientY - state.cy;
      // Ignore micro-jitter right at the dead center pivot point
      if (Math.hypot(dx, dy) < 8) return;

      const angle = Math.atan2(dy, dx);
      let diff = angle - state.lastAngle;
      if (diff > Math.PI) diff -= Math.PI * 2;
      if (diff < -Math.PI) diff += Math.PI * 2;
      state.lastAngle = angle;

      // Positive angle delta in screen coords (x right, y down) IS clockwise!
      const spanRad = ((maxAngle - minAngle) * Math.PI) / 180;
      state.accumValue = Math.max(
        min,
        Math.min(max, state.accumValue + (diff / spanRad) * range)
      );
      emitValueWithHaptics(state.accumValue);
    } else {
      // Pure vertical fallback when user presses dead center
      const deltaY = state.startY - e.clientY;
      const next = state.startValue + (deltaY / 140) * range;
      emitValueWithHaptics(next);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active) return;
    dragStateRef.current.active = false;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    onCommit?.(lastValueRef.current);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const multiplier = e.shiftKey ? 4 : 1;
    const keyStep = Math.max(step, (max - min) / 24) * multiplier;
    let next: number | null = null;

    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      next = value + keyStep;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      next = value - keyStep;
    } else if (e.key === 'Home') {
      next = min;
    } else if (e.key === 'End') {
      next = max;
    }

    if (next !== null) {
      e.preventDefault();
      radioEngine.unlock();
      emitValueWithHaptics(next);
      onCommit?.(lastValueRef.current);
    }
  };

  const ratio = (value - min) / (max - min || 1);
  const angle = minAngle + ratio * (maxAngle - minAngle);

  return (
    <div className="knob-assembly">
      <div className="knob-stage">
        {showArc && (
          <svg className="knob-arc" viewBox="0 0 100 38" aria-hidden="true">
            <path
              d="M14 34 A38 38 0 0 1 86 34"
              fill="none"
              stroke="rgba(232, 224, 210, 0.24)"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            <circle cx="14" cy="34" r="1.5" fill="rgba(232, 224, 210, 0.35)" />
            <circle cx="86" cy="34" r="2" fill="rgba(232, 224, 210, 0.55)" />
          </svg>
        )}

        <div
          id={id}
          ref={knobRef}
          role="slider"
          tabIndex={0}
          aria-label={label}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={Math.round(value * 10) / 10}
          aria-valuetext={valueText}
          className={`dial-knob ${isDragging ? 'is-dragging' : ''} ${
            pulseKind !== 'none' ? `is-pulse-${pulseKind}` : ''
          }`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onKeyDown={handleKeyDown}
        >
          <svg
            viewBox="0 0 84 84"
            className="dial-knob-svg"
            style={{ transform: `rotate(${angle}deg)` }}
            aria-hidden="true"
          >
            <circle cx="42" cy="42" r="39.5" fill="#0b0c0d" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
            <g stroke="rgba(235,228,216,0.24)" strokeWidth="1" strokeLinecap="round">
              {KNURL_TICKS.map((t) => (
                <line key={t.i} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} />
              ))}
            </g>
            <circle cx="42" cy="42" r="30" fill="#1d1e20" stroke="rgba(255,255,255,0.13)" strokeWidth="0.9" />
            <circle cx="42" cy="42" r="24" fill="none" stroke="rgba(0,0,0,0.42)" strokeWidth="0.8" />
            <line
              x1="42"
              y1="15"
              x2="42"
              y2="27"
              stroke={pulseKind === 'detent' ? '#f5c784' : '#ece3d2'}
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>

      <span className="knob-label">
        {mobileLabel ? (
          <>
            <span className="label-desktop">{label}</span>
            <span className="label-mobile">{mobileLabel}</span>
          </>
        ) : (
          label
        )}
      </span>
    </div>
  );
};
