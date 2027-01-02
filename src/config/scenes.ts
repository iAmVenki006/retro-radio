export interface HeroSceneItem {
  id: string;
  src: string;
  alt: string;
  objectPosition?: string;
}

/**
 * Interval for cross-fading across the 5 hero paintings (30 seconds).
 * Set to `null` to tie scene changes to song progress instead.
 */
export const PREVIEW_ROTATE_MS: number | null = 30000;

/**
 * Landscape (16:9) hero paintings for desktop / laptop viewports.
 */
export const DESKTOP_SCENES: HeroSceneItem[] = [
  {
    id: 'desktop-courtyard',
    src: '/scenes/desktop-courtyard.jpg',
    alt: 'Quiet Indian courtyard at dusk as a boy tunes a glowing vintage radio',
    objectPosition: 'center center',
  },
  {
    id: 'desktop-rain-tea-shop',
    src: '/scenes/desktop-rain-tea-shop.jpg',
    alt: 'Monsoon evening at a roadside tea stall by a passing train with a radio on the bench',
    objectPosition: 'center center',
  },
  {
    id: 'desktop-banyan-sunset',
    src: '/scenes/desktop-banyan-sunset.jpg',
    alt: 'Villagers gathered beneath a banyan tree at sunset listening to a glowing radio',
    objectPosition: 'center center',
  },
  {
    id: 'desktop-cycle-shop',
    src: '/scenes/desktop-cycle-shop.jpg',
    alt: 'Small-town cycle repair shop at dusk beneath a hanging vintage radio',
    objectPosition: 'center center',
  },
  {
    id: 'desktop-terrace-moon',
    src: '/scenes/desktop-terrace-moon.jpg',
    alt: 'Family resting on charpais on a moonlit terrace around a glowing radio',
    objectPosition: 'center center',
  },
];

/**
 * Portrait (9:16) hero paintings for mobile viewports.
 */
export const MOBILE_SCENES: HeroSceneItem[] = [
  {
    id: 'mobile-courtyard',
    src: '/scenes/mobile-courtyard.jpg',
    alt: 'Quiet Indian courtyard at dusk as a boy tunes a glowing vintage radio',
    objectPosition: 'center 58%',
  },
  {
    id: 'mobile-rain-tea-shop',
    src: '/scenes/mobile-rain-tea-shop.jpg',
    alt: 'Monsoon evening at a roadside tea stall by a passing train with a radio on the bench',
    objectPosition: 'center 56%',
  },
  {
    id: 'mobile-banyan-sunset',
    src: '/scenes/mobile-banyan-sunset.jpg',
    alt: 'Villagers gathered beneath a banyan tree at sunset listening to a glowing radio',
    objectPosition: 'center 56%',
  },
  {
    id: 'mobile-cycle-shop',
    src: '/scenes/mobile-cycle-shop.jpg',
    alt: 'Small-town cycle repair shop at dusk beneath a hanging vintage radio',
    objectPosition: 'center 58%',
  },
  {
    id: 'mobile-terrace-moon',
    src: '/scenes/mobile-terrace-moon.jpg',
    alt: 'Family resting on charpais on a moonlit terrace around a glowing radio',
    objectPosition: 'center 56%',
  },
];
