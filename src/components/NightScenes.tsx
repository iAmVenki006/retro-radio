import React from 'react';

export interface SceneMeta {
  id: 'terrace' | 'banyan' | 'crossing' | 'ghat';
  label: string;
}

export const SCENES: SceneMeta[] = [
  { id: 'terrace', label: 'Terrace · power cut' },
  { id: 'banyan', label: 'Banyan · village fire' },
  { id: 'crossing', label: 'Night crossing' },
  { id: 'ghat', label: 'River ghat' },
];

interface NightScenesProps {
  activeSceneIndex: number;
  isPlaying: boolean;
}

/**
 * Hand-crafted nocturnal silhouette cinema stills.
 * Quiet dark palettes, realistic proportions, minimal light sources,
 * no visible moon, no loud neon or cliché sunset gradients.
 */
export const NightScenes: React.FC<NightScenesProps> = ({
  activeSceneIndex,
  isPlaying,
}) => {
  return (
    <div
      className={`night-scenes ${isPlaying ? 'is-playing' : ''}`}
      aria-hidden="true"
    >
      {/* ── Scene 1: Small-town terrace during a power cut (no moon shown) ── */}
      <div className={`scene-layer ${activeSceneIndex === 0 ? 'is-active' : ''}`}>
        <div className="sky sky-terrace" />
        <svg className="scene-svg" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice">
          <defs>
            {/* Diffused cool moonlight from high off-frame (no moon drawn) */}
            <radialGradient id="moonWash" cx="72%" cy="6%" r="65%">
              <stop offset="0%" stopColor="#6c8094" stopOpacity="0.24" />
              <stop offset="48%" stopColor="#2f3f50" stopOpacity="0.1" />
              <stop offset="100%" stopColor="#0d131a" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="terraceWall" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1d242c" />
              <stop offset="16%" stopColor="#10151b" />
              <stop offset="100%" stopColor="#090c10" />
            </linearGradient>
            <linearGradient id="parapetRim" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#3c4c5c" stopOpacity="0.32" />
              <stop offset="65%" stopColor="#5e7286" stopOpacity="0.5" />
              <stop offset="100%" stopColor="#3b4b5c" stopOpacity="0.28" />
            </linearGradient>
          </defs>

          {/* Soft off-frame moon wash */}
          <rect width="1440" height="900" fill="url(#moonWash)" />

          {/* Tiny sparse stars */}
          <g fill="#cfd8e3">
            <circle cx="192" cy="96" r="1.2" opacity="0.45" />
            <circle cx="348" cy="144" r="0.9" opacity="0.32" />
            <circle cx="516" cy="78" r="1.1" opacity="0.4" />
            <circle cx="690" cy="132" r="0.8" opacity="0.28" />
            <circle cx="884" cy="68" r="1.2" opacity="0.35" />
            <circle cx="1090" cy="118" r="0.9" opacity="0.26" />
            <circle cx="1272" cy="84" r="1.1" opacity="0.34" />
            <circle cx="428" cy="212" r="0.8" opacity="0.22" />
            <circle cx="964" cy="196" r="0.8" opacity="0.24" />
          </g>

          {/* Distant dark town treeline & uneven low roofs (small town, not city) */}
          <path
            d="M0 578 Q120 554 220 568 L220 552 L286 552 L286 566 L360 566 L360 546 L396 546 L396 558 L468 558 Q560 540 650 562 L650 550 L702 550 L702 564 Q800 548 910 566 L910 542 L958 542 L958 560 L1035 560 Q1135 538 1228 564 L1228 548 L1280 548 L1280 566 Q1370 552 1440 564 L1440 680 L0 680 Z"
            fill="#0d1218"
          />

          {/* Sparse, faint distant town lights (power cut / inverter bulbs far away) */}
          <g fill="#f0c88c">
            <circle cx="242" cy="560" r="1.3" opacity="0.46" />
            <circle cx="272" cy="561" r="1" opacity="0.28" />
            <circle cx="378" cy="555" r="1.2" opacity="0.38" />
            <circle cx="672" cy="558" r="1.1" opacity="0.42" />
            <circle cx="688" cy="559" r="0.9" opacity="0.22" />
            <circle cx="932" cy="552" r="1.3" opacity="0.44" />
            <circle cx="944" cy="554" r="0.9" opacity="0.24" />
            <circle cx="1018" cy="566" r="1" opacity="0.32" />
            <circle cx="1248" cy="557" r="1.2" opacity="0.36" />
            <circle cx="1266" cy="559" r="0.9" opacity="0.2" />
            <circle cx="110" cy="574" r="0.9" opacity="0.25" />
            <circle cx="518" cy="569" r="1" opacity="0.2" />
          </g>

          {/* Overhead sagging town wires */}
          <g stroke="#0e141b" strokeWidth="1.2" fill="none" opacity="0.72">
            <path d="M0 326 Q420 404 920 342 T1440 318" />
            <path d="M0 344 Q460 422 960 364 T1440 338" opacity="0.65" />
          </g>

          {/* Neighboring dark roof corner & old overhead water tank on legs */}
          <g fill="#0c1015">
            <rect x="1116" y="452" width="128" height="72" rx="4" />
            <rect x="1126" y="446" width="108" height="8" rx="2" fill="#171f27" />
            <rect x="1128" y="524" width="8" height="106" />
            <rect x="1224" y="524" width="8" height="106" />
            <rect x="1174" y="524" width="6" height="106" opacity="0.75" />
            {/* Thin moonlit rim on tank */}
            <path d="M1118 452 L1242 452" stroke="#536678" strokeWidth="1.4" opacity="0.48" />
          </g>

          {/* Old Yagi TV antenna on terrace corner */}
          <g stroke="#1b232c" strokeLinecap="round" fill="none">
            <line x1="258" y1="612" x2="258" y2="392" strokeWidth="3.2" />
            <line x1="226" y1="406" x2="294" y2="394" strokeWidth="2.4" />
            <line x1="234" y1="392" x2="238" y2="416" strokeWidth="1.8" />
            <line x1="252" y1="386" x2="256" y2="414" strokeWidth="1.8" />
            <line x1="270" y1="384" x2="274" y2="408" strokeWidth="1.8" />
            <line x1="286" y1="385" x2="288" y2="402" strokeWidth="1.5" />
          </g>

          {/* Bamboo clothesline pole & softly fluttering cloth */}
          <g>
            <line x1="94" y1="646" x2="108" y2="442" stroke="#141a20" strokeWidth="4" strokeLinecap="round" />
            <path d="M107 458 Q208 490 318 468" stroke="#1d2630" strokeWidth="1.2" fill="none" opacity="0.7" />
            <path
              className="cloth-flutter"
              d="M148 469 L198 478 C196 508, 192 528, 186 552 C172 544, 158 552, 146 544 C144 516, 147 492, 148 469 Z"
              fill="#19212a"
              stroke="#4f6375"
              strokeWidth="0.9"
              strokeOpacity="0.35"
            />
          </g>

          {/* Main terrace parapet wall & floor */}
          <rect x="0" y="622" width="1440" height="278" fill="url(#terraceWall)" />
          {/* Uneven coping ledge lip */}
          <path
            d="M0 622 L420 620 L424 622 L910 621 L914 622 L1440 622 L1440 632 L0 632 Z"
            fill="#1a222b"
          />
          <line x1="0" y1="622" x2="1440" y2="622" stroke="url(#parapetRim)" strokeWidth="1.4" />

          {/* Silhouette 1: Person seated on the parapet edge looking out */}
          <g transform="translate(532, 514)">
            {/* Subtle cool moonlight edge highlight */}
            <path
              d="M44 10 C55 10, 62 20, 60 32 C58 40, 52 44, 52 49 C64 58, 70 78, 69 112 L16 112 C18 82, 26 60, 36 48 C34 40, 30 34, 31 24 C32 14, 37 10, 44 10 Z"
              fill="#0b0f14"
            />
            <path
              d="M46 11 C55 11, 61 20, 59 31 C57 38, 52 44, 52 49 C63 58, 68 78, 68 106"
              fill="none"
              stroke="#6c8296"
              strokeWidth="1.4"
              strokeOpacity="0.45"
              strokeLinecap="round"
            />
            {/* Dangling legs softly against parapet wall */}
            <path
              d="M24 110 L20 156 L30 156 L36 112 Z"
              fill="#090c10"
            />
            <path
              d="M44 110 L46 164 L56 164 L58 112 Z"
              fill="#090c10"
            />
            {/* One resting arm back on ledge */}
            <path d="M26 70 L6 108 L15 110 L32 82 Z" fill="#0b0f14" />
          </g>

          {/* Silhouette 2: Two people sitting quietly near a woven charpai (cot) */}
          <g transform="translate(760, 540)">
            {/* Charpai silhouette */}
            <rect x="0" y="92" width="186" height="8" rx="2" fill="#0d1116" />
            <rect x="8" y="100" width="6" height="44" fill="#0b0e12" />
            <rect x="170" y="100" width="6" height="44" fill="#0b0e12" />
            <line x1="2" y1="92" x2="184" y2="92" stroke="#536678" strokeWidth="1" strokeOpacity="0.32" />

            {/* Elder/figure leaning slightly forward with shawl */}
            <path
              d="M44 16 C54 16, 61 24, 60 35 C59 42, 54 46, 56 52 C70 60, 82 76, 86 94 L16 94 C18 72, 26 56, 36 48 C33 40, 31 32, 33 24 C35 18, 39 16, 44 16 Z"
              fill="#0a0e12"
            />
            <path
              d="M46 17 C54 17, 60 24, 59 35 C59 41, 55 46, 57 52 C68 60, 79 75, 84 91"
              fill="none"
              stroke="#6c8296"
              strokeWidth="1.3"
              strokeOpacity="0.4"
            />

            {/* Second figure resting arms on knees */}
            <path
              d="M128 24 C138 24, 144 32, 143 42 C142 49, 138 52, 138 56 C150 62, 158 76, 160 94 L98 94 C100 78, 108 62, 118 55 C115 48, 113 40, 115 33 C117 27, 122 24, 128 24 Z"
              fill="#0b0f14"
            />
            <path
              d="M130 25 C137 25, 143 32, 142 42 C141 48, 138 52, 138 56 C149 62, 156 76, 158 92"
              fill="none"
              stroke="#6c8296"
              strokeWidth="1.2"
              strokeOpacity="0.38"
            />
          </g>
        </svg>
      </div>

      {/* ── Scene 2: Village evening under a banyan tree with small bonfire & chai shop ── */}
      <div className={`scene-layer ${activeSceneIndex === 1 ? 'is-active' : ''}`}>
        <div className="sky sky-banyan" />
        <svg className="scene-svg" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice">
          <defs>
            <radialGradient id="fireGlow" cx="50%" cy="62%" r="48%">
              <stop offset="0%" stopColor="#e88c3a" stopOpacity="0.48" />
              <stop offset="34%" stopColor="#b45622" stopOpacity="0.22" />
              <stop offset="68%" stopColor="#4f2714" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#0a0908" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="lanternGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#f2b862" stopOpacity="0.42" />
              <stop offset="42%" stopColor="#b86d28" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0d0b09" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Subtle warm firelight pool illuminating ground, stone rim & lower banyan */}
          <ellipse className="fire-glow-pulse" cx="468" cy="614" rx="310" ry="188" fill="url(#fireGlow)" />

          {/* Background village treeline & faint distant hut */}
          <path
            d="M0 578 Q120 536 260 554 Q410 518 570 556 Q720 538 890 564 Q1060 526 1220 558 Q1350 538 1440 556 L1440 760 L0 760 Z"
            fill="#0d1112"
          />

          {/* Humble chai tapri / tea shop in background right */}
          <g transform="translate(970, 488)">
            {/* Lantern halo */}
            <circle className="lantern-glow-pulse" cx="98" cy="78" r="108" fill="url(#lanternGlow)" />
            {/* Slanted corrugated tin roof */}
            <path d="M-12 46 L236 18 L244 28 L-8 56 Z" fill="#171412" />
            <line x1="-8" y1="47" x2="236" y2="19" stroke="#7d5836" strokeWidth="1" strokeOpacity="0.35" />
            {/* Bamboo/wood posts */}
            <rect x="6" y="54" width="7" height="122" fill="#100d0b" />
            <rect x="208" y="31" width="7" height="145" fill="#100d0b" />
            {/* Dark interior back wall & counter */}
            <rect x="13" y="50" width="195" height="126" fill="#0d0a09" />
            <rect x="10" y="114" width="204" height="62" fill="#16110e" />
            <line x1="10" y1="114" x2="214" y2="114" stroke="#8a6037" strokeWidth="1.2" strokeOpacity="0.4" />
            {/* Kettle & gentle steam wisp */}
            <path d="M138 102 C142 98, 152 98, 156 102 L158 114 L136 114 Z" fill="#221913" />
            <path className="steam-rise" d="M148 96 Q142 84 150 72 Q156 62 148 52" stroke="#d8c3a5" strokeWidth="1.2" fill="none" opacity="0.22" strokeLinecap="round" />
            {/* Hanging hurricane lantern */}
            <g className="lantern-sway" transform="translate(98, 36)">
              <line x1="0" y1="0" x2="0" y2="30" stroke="#181310" strokeWidth="1.5" />
              <path d="M-7 32 L7 32 L9 46 L-9 46 Z" fill="#231912" stroke="#c98e46" strokeWidth="0.9" strokeOpacity="0.55" />
              <ellipse cx="0" cy="40" rx="4" ry="5" fill="#ffd28a" opacity="0.9" />
            </g>
            {/* Tea shopkeeper silhouette behind counter */}
            <path d="M58 68 C64 68, 69 74, 68 82 C67 86, 65 89, 65 92 C73 96, 78 105, 79 114 L42 114 C44 104, 49 95, 55 91 C53 87, 51 81, 52 75 C53 71, 55 68, 58 68 Z" fill="#18120e" />
            {/* Simple wooden bench in front */}
            <rect x="28" y="156" width="112" height="5" fill="#130f0c" />
            <rect x="38" y="161" width="5" height="22" fill="#0d0a08" />
            <rect x="124" y="161" width="5" height="22" fill="#0d0a08" />
          </g>

          {/* Village ground */}
          <path d="M0 656 Q360 644 720 658 T1440 652 L1440 900 L0 900 Z" fill="#0b0908" />

          {/* Monumental old Banyan Tree */}
          <g fill="#090808">
            {/* Sprawling irregular canopy */}
            <path d="M-60 220 C-40 90, 90 16, 260 28 C340 -10, 490 -4, 590 42 C720 26, 860 88, 886 196 C908 264, 846 314, 766 306 C710 342, 616 336, 560 302 C486 332, 356 328, 286 298 C206 332, 82 324, 18 286 C-34 276, -68 254, -60 220 Z" />

            {/* Thick gnarled banyan trunk & buttressed roots */}
            <path d="M276 266 C268 380, 246 476, 206 588 L412 588 C382 486, 376 384, 384 268 Z" />
            {/* Faint warm firelight edge rim on right side of trunk */}
            <path
              d="M380 330 C376 426, 384 504, 408 584"
              fill="none"
              stroke="#cf7c34"
              strokeWidth="2.4"
              strokeOpacity="0.34"
            />

            {/* Thick spreading main branches */}
            <path d="M332 320 C440 278, 566 268, 728 284" stroke="#090808" strokeWidth="24" fill="none" strokeLinecap="round" />
            <path d="M300 332 C210 288, 120 282, 24 294" stroke="#090808" strokeWidth="22" fill="none" strokeLinecap="round" />

            {/* Hanging aerial roots swaying gently */}
            <g className="roots-sway" stroke="#090808" fill="none" strokeLinecap="round">
              <path d="M126 286 C122 396, 134 486, 128 588" strokeWidth="5.5" />
              <path d="M174 282 C182 372, 166 472, 174 584" strokeWidth="4" />
              <path d="M472 280 C464 388, 480 482, 474 548" strokeWidth="3.2" opacity="0.88" />
              <path d="M538 278 C544 374, 526 456, 536 530" strokeWidth="4.2" />
              <path d="M618 282 C612 394, 628 492, 620 606" strokeWidth="5.5" />
              <path d="M684 288 C692 384, 676 476, 686 588" strokeWidth="3.8" />
              <path d="M744 294 C738 362, 748 430, 742 504" strokeWidth="2.8" opacity="0.78" />
            </g>
            {/* Tiny warm rim catches on aerial roots near the fire */}
            <path d="M474 446 C479 488, 476 520, 474 544" stroke="#d88234" strokeWidth="1.2" strokeOpacity="0.32" fill="none" />
          </g>

          {/* Rough stone chabutra platform around the banyan tree */}
          <path d="M108 586 L618 586 L640 622 L92 622 Z" fill="#13100e" />
          <path d="M108 586 L618 586" stroke="#b86b2d" strokeWidth="1.3" strokeOpacity="0.3" />
          <rect x="92" y="622" width="548" height="36" fill="#0d0a09" />

          {/* Seated villager silhouettes facing the bonfire */}
          {/* Elder on stone platform left */}
          <g transform="translate(268, 488)">
            <path d="M40 16 C49 16, 56 24, 55 34 C54 41, 49 45, 51 50 C63 58, 70 76, 72 100 L14 100 C16 78, 22 58, 32 49 C29 42, 28 34, 30 26 C32 19, 35 16, 40 16 Z" fill="#090808" />
            <path d="M42 17 C50 17, 55 24, 54 34 C53 40, 49 45, 51 50 C61 58, 68 74, 70 96" fill="none" stroke="#e08938" strokeWidth="1.5" strokeOpacity="0.48" />
          </g>

          {/* Person crouched warming hands left-of-fire */}
          <g transform="translate(342, 518)">
            <path d="M34 12 C42 12, 48 19, 47 28 C46 34, 42 38, 44 42 C56 48, 64 60, 68 76 L76 74 L76 80 L58 84 L54 78 L12 78 C14 58, 20 44, 28 38 C25 32, 24 25, 26 19 C27 14, 30 12, 34 12 Z" fill="#080707" />
            <path d="M36 13 C43 13, 47 19, 46 28 C45 34, 42 38, 44 42 C54 48, 62 60, 66 74" fill="none" stroke="#e59340" strokeWidth="1.6" strokeOpacity="0.54" />
          </g>

          {/* Two silhouettes seated right-of-fire */}
          <g transform="translate(524, 510)">
            <path d="M34 14 C25 14, 19 22, 20 32 C21 39, 25 42, 24 47 C13 55, 7 72, 6 92 L62 92 C60 72, 54 54, 43 46 C46 39, 47 32, 45 25 C43 18, 39 14, 34 14 Z" fill="#080707" />
            <path d="M32 15 C24 15, 20 22, 21 32 C21 38, 25 42, 24 47 C15 55, 9 71, 8 90" fill="none" stroke="#e59340" strokeWidth="1.6" strokeOpacity="0.5" />
          </g>

          <g transform="translate(588, 520)">
            <path d="M28 16 C20 16, 15 23, 16 32 C17 38, 20 41, 20 45 C10 52, 6 66, 5 84 L52 84 C50 67, 45 52, 36 45 C38 39, 39 32, 37 26 C36 19, 32 16, 28 16 Z" fill="#090808" />
          </g>

          {/* Small crackling bonfire on ground */}
          <g transform="translate(468, 636)">
            {/* Crossed dry twigs */}
            <path d="M-26 6 L24 -3 M-20 -4 L26 6" stroke="#1d130c" strokeWidth="4" strokeLinecap="round" />
            {/* Flame layers */}
            <path className="flame-outer" d="M-16 2 C-18 -14, -8 -24, -2 -34 C4 -22, 16 -14, 14 2 Z" fill="#c95b1d" opacity="0.9" />
            <path className="flame-mid" d="M-9 2 C-10 -9, -4 -18, 0 -26 C5 -16, 10 -8, 8 2 Z" fill="#f09a3c" />
            <path className="flame-core" d="M-4 2 C-5 -5, -2 -11, 0 -15 C3 -10, 5 -4, 4 2 Z" fill="#ffd98a" />
          </g>
        </svg>
      </div>

      {/* ── Scene 3: Sleepy small-town railway crossing / empty platform at night ── */}
      <div className={`scene-layer ${activeSceneIndex === 2 ? 'is-active' : ''}`}>
        <div className="sky sky-crossing" />
        <svg className="scene-svg" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice">
          <defs>
            <linearGradient id="lampCone" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f0cb88" stopOpacity="0.24" />
              <stop offset="55%" stopColor="#d49c54" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#101318" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Distant field mist & dark babool trees */}
          <path d="M0 572 Q220 538 420 564 Q640 532 880 560 Q1160 534 1440 558 L1440 680 L0 680 Z" fill="#0d1217" />

          {/* Tiny distant railway signal speck */}
          <line x1="1194" y1="566" x2="1194" y2="486" stroke="#182028" strokeWidth="2.4" />
          <circle cx="1194" cy="492" r="2.5" fill="#d96b47" opacity="0.72" />
          <circle cx="1194" cy="492" r="10" fill="#d96b47" opacity="0.14" />

          {/* Telegraph poles & sagging wires receding right */}
          <g stroke="#121820" fill="none">
            <line x1="210" y1="628" x2="210" y2="338" strokeWidth="4.5" />
            <line x1="186" y1="354" x2="234" y2="354" strokeWidth="3" />
            <line x1="940" y1="600" x2="940" y2="424" strokeWidth="2.6" />
            <line x1="926" y1="436" x2="954" y2="436" strokeWidth="2" />
            <path d="M0 364 Q105 398 210 356 Q580 468 940 436 Q1200 478 1440 456" strokeWidth="1.1" opacity="0.65" />
          </g>

          {/* Old platform lamp post & muted tungsten cone */}
          <g transform="translate(598, 250)">
            <polygon points="0,34 -180,390 180,390" fill="url(#lampCone)" />
            <line x1="0" y1="0" x2="0" y2="386" stroke="#14191f" strokeWidth="6" />
            <path d="M-26 24 L26 24 L14 14 L-14 14 Z" fill="#181d24" />
            <ellipse cx="0" cy="28" rx="9" ry="5" fill="#ffe1a4" opacity="0.9" />
          </g>

          {/* Level crossing boom arm */}
          <g stroke="#151b22" strokeLinecap="round">
            <line x1="820" y1="620" x2="820" y2="544" strokeWidth="7" />
            <line x1="820" y1="560" x2="1080" y2="532" strokeWidth="5.5" />
          </g>

          {/* Embankment & track bed */}
          <rect x="0" y="616" width="1440" height="284" fill="#090b0f" />
          <line x1="0" y1="620" x2="1440" y2="620" stroke="#4c453a" strokeWidth="1.2" strokeOpacity="0.4" />
          <line x1="0" y1="638" x2="1440" y2="638" stroke="#2d343d" strokeWidth="1.5" opacity="0.6" />

          {/* Concrete bench & lone waiting silhouette */}
          <g transform="translate(468, 522)">
            <rect x="0" y="72" width="148" height="8" rx="2" fill="#14181f" />
            <rect x="18" y="80" width="10" height="24" fill="#0d1015" />
            <rect x="120" y="80" width="10" height="24" fill="#0d1015" />
            <line x1="2" y1="72" x2="146" y2="72" stroke="#c8a878" strokeWidth="1" strokeOpacity="0.28" />

            {/* Seated traveler */}
            <path d="M84 4 C93 4, 98 11, 97 21 C96 28, 92 31, 93 36 C104 44, 110 60, 112 74 L60 74 C62 56, 68 42, 76 35 C74 28, 73 21, 75 14 C77 8, 80 4, 84 4 Z" fill="#0a0c10" />
            <path d="M84 5 C92 5, 97 11, 96 21 C95 27, 92 31, 93 36 C103 44, 109 58, 111 72" fill="none" stroke="#d8b57d" strokeWidth="1.2" strokeOpacity="0.38" />

            {/* Small bag beside them */}
            <rect x="26" y="54" width="24" height="19" rx="3" fill="#0c0f14" />
            <path d="M32 54 C32 48, 44 48, 44 54" stroke="#1d222b" strokeWidth="2" fill="none" />
          </g>
        </svg>
      </div>

      {/* ── Scene 4: Quiet river ghat steps at night ── */}
      <div className={`scene-layer ${activeSceneIndex === 3 ? 'is-active' : ''}`}>
        <div className="sky sky-ghat" />
        <svg className="scene-svg" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice">
          <defs>
            <linearGradient id="waterDark" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#121c26" />
              <stop offset="100%" stopColor="#070a0f" />
            </linearGradient>
          </defs>

          {/* Far bank treeline & tiny temple shikhara silhouette */}
          <path
            d="M0 492 Q180 468 360 486 Q560 460 760 486 L760 462 L772 430 L784 462 L784 486 Q980 462 1180 484 Q1340 466 1440 484 L1440 520 L0 520 Z"
            fill="#0b1118"
          />
          {/* Faint single light across river */}
          <circle cx="772" cy="472" r="1.4" fill="#f0c580" opacity="0.58" />

          {/* Still night river */}
          <rect x="0" y="514" width="1440" height="386" fill="url(#waterDark)" />
          {/* Subtle reflection line from far bank lamp */}
          <line x1="772" y1="520" x2="772" y2="574" stroke="#e4b46c" strokeWidth="1.2" opacity="0.2" strokeDasharray="3 7" />

          {/* Moored wooden rowboat gently bobbing */}
          <g className="boat-bob" transform="translate(970, 568)">
            <path d="M-86 0 Q0 34 86 0 L68 18 Q0 34 -68 18 Z" fill="#090c11" />
            <line x1="-60" y1="-2" x2="-46" y2="10" stroke="#2c3a48" strokeWidth="1.4" opacity="0.45" />
          </g>

          {/* Two quiet floating diyas drifting slowly */}
          <g className="diya-drift-a" transform="translate(680, 622)">
            <ellipse cx="0" cy="4" rx="8" ry="2.2" fill="#1b120b" />
            <circle cx="0" cy="0" r="2.2" fill="#ffd892" />
            <circle cx="0" cy="0" r="12" fill="#e6983e" opacity="0.18" />
            <line x1="0" y1="6" x2="0" y2="34" stroke="#e6983e" strokeWidth="1.4" opacity="0.22" strokeDasharray="2 5" />
          </g>
          <g className="diya-drift-b" transform="translate(838, 668)">
            <ellipse cx="0" cy="4" rx="7" ry="2" fill="#1b120b" />
            <circle cx="0" cy="0" r="1.9" fill="#ffd892" />
            <circle cx="0" cy="0" r="10" fill="#e6983e" opacity="0.16" />
          </g>

          {/* Wide worn stone ghat steps foreground left */}
          <g fill="#0c1016">
            <path d="M0 578 L340 578 L322 612 L0 612 Z" />
            <path d="M0 612 L396 612 L374 652 L0 652 Z" />
            <path d="M0 652 L456 652 L428 700 L0 700 Z" />
            <path d="M0 700 L520 700 L488 760 L0 760 Z" />
            <path d="M0 760 L588 760 L552 900 L0 900 Z" />
            {/* Faint moonlit edges of steps */}
            <g stroke="#4e6276" strokeWidth="1" strokeOpacity="0.28">
              <line x1="0" y1="578" x2="340" y2="578" />
              <line x1="0" y1="612" x2="396" y2="612" />
              <line x1="0" y1="652" x2="456" y2="652" />
              <line x1="0" y1="700" x2="520" y2="700" />
            </g>
          </g>

          {/* Two quiet figures sitting on the middle ghat steps */}
          <g transform="translate(212, 502)">
            <path d="M36 16 C45 16, 51 23, 50 33 C49 40, 44 44, 46 49 C58 56, 66 72, 68 110 L14 110 C16 78, 22 58, 32 48 C29 41, 27 33, 29 25 C31 19, 33 16, 36 16 Z" fill="#080b10" />
            <path d="M38 17 C46 17, 50 23, 49 33 C48 39, 44 44, 46 49 C56 56, 64 72, 66 106" fill="none" stroke="#62788c" strokeWidth="1.2" strokeOpacity="0.38" />
            <path d="M98 22 C106 22, 111 29, 110 38 C109 44, 105 48, 106 52 C116 58, 122 72, 124 110 L76 110 C78 80, 84 62, 92 52 C89 46, 88 39, 90 32 C91 26, 94 22, 98 22 Z" fill="#090c11" />
          </g>
        </svg>
      </div>

      {/* Subtle cinema film grain */}
      <svg className="night-grain" width="100%" height="100%">
        <filter id="cinemaGrain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.85"
            numOctaves="2"
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter="url(#cinemaGrain)" opacity="0.16" />
      </svg>

      {/* Soft dark edge vignette */}
      <div className="night-vignette" />
    </div>
  );
};
