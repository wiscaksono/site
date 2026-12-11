/** Animation delay (ms) of the first glitch letter on the page. */
export const INTRO_BASE = 120;

/**
 * Total non-space letters across every GlitchText chunk on the home page
 * (excluding the Time component, which restarts from its own base).
 * Recompute this when page chunk texts change.
 */
export const TOTAL_LETTERS = 376;

/**
 * Delay (ms) at which the clock note starts glitching in.
 * Derived from INTRO_BASE plus the per-letter stagger of every earlier chunk.
 */
export const TIME_AT = Math.round(INTRO_BASE + TOTAL_LETTERS * 1.8);
