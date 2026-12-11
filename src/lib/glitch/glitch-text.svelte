<script lang="ts">
	import { INTRO_BASE } from './timing';
	let {
		text,
		seq = 0,
		base = INTRO_BASE,
		class: className = ''
	}: { text: string; seq?: number; base?: number; class?: string } = $props();

	/** Deterministic 0..1 hash used to jitter each letter's intro delay. */
	const hash = (seed: number) => (Math.imul(seed, 0x9e3779b1) >>> 0) / 0x100000000;

	/** One rendered letter. Field names map to the CSS variables --d/--h/--j/--r below. */
	type Letter = { ch: string; delay: number; hue: number; wordIndex: number; rank: number };
	type Seg = { kind: 'sep'; text: string } | { kind: 'word'; letters: Letter[] };

	const segments = $derived.by((): Seg[] => {
		let letterCounter = 0;
		let hoverRank = 0;
		return text.split(/(\s+)/).map((part): Seg => {
			if (!part.trim()) return { kind: 'sep', text: part };
			const letters = [...part].map((ch, letterInWord): Letter => {
				const letterIndex = seq + letterCounter++;
				return {
					ch,
					delay: Math.round(base + letterIndex * 1.8 + hash(letterIndex + 1) * 30),
					hue: (11 * letterIndex) % 360,
					wordIndex: letterInWord,
					rank: hoverRank++
				};
			});
			return { kind: 'word', letters };
		});
	});

	/** Delay of this chunk as a whole, exposed to CSS as --d0. */
	const rootDelay = $derived(Math.round(base + seq * 1.8));
</script>

<span class={className} style:--d0={rootDelay + 'ms'}>
	<span class="sr-only select-none">{text}</span><span aria-hidden="true" class="glitch-text">
		{#each segments as seg, i (i)}{#if seg.kind === 'sep'}{seg.text}{:else}<span class="word">
					{#each seg.letters as letter, li (li)}<span
							style:--d={letter.delay + 'ms'}
							style:--h={letter.hue + 'deg'}
							style:--j={letter.wordIndex}
							style:--r={letter.rank}
						>
							{letter.ch}
						</span>{/each}
				</span>{/if}{/each}
	</span>
</span>

<style>
	.word {
		white-space: nowrap;
	}
	.word > span {
		animation: letter 0.23s steps(1, end) var(--d) backwards;
		position: relative;
	}
	.word > span::before,
	.word > span::after {
		content: '';
		opacity: 0;
		pointer-events: none;
		position: absolute;
		inset: 0.22em -0.03em 0.12em;
	}
	.word > span::after {
		animation: block 0.23s steps(1, end) var(--d) backwards;
	}
	:global(a:hover) .word > span {
		animation:
			letter 0.23s steps(1, end) var(--d) backwards,
			flash 0.19s steps(1, end) calc(var(--r) * 12ms);
	}
	:global(a:hover) .word > span::before {
		animation: block 0.19s steps(1, end) calc(var(--r) * 12ms) backwards;
	}
	:global([data-shot]:hover) .word > span {
		animation:
			letter 0.23s steps(1, end) var(--d) backwards,
			flash 0.19s steps(1, end) calc(var(--r) * 12ms);
	}
	:global([data-shot]:hover) .word > span::before {
		animation: block 0.19s steps(1, end) calc(var(--r) * 12ms) backwards;
	}
	.glitch-text::selection,
	.word > span::selection {
		text-shadow: none;
		background: #0a84ff57;
	}
	:global([data-selection]) .glitch-text::selection,
	:global([data-selection]) .word > span::selection {
		background: transparent;
	}
	:global(.word > span[data-sel]) {
		animation:
			letter 0.23s steps(1, end) var(--d) backwards,
			flash 0.19s steps(1, end) var(--s, 0s);
	}
	:global(.word > span[data-sel]::before) {
		animation: block 0.19s steps(1, end) var(--s, 0s) backwards;
	}
	@keyframes -global-letter {
		0% {
			color: transparent;
		}
		40% {
			color: oklch(0.72 0.2 var(--h));
		}
		70%,
		to {
			color: oklch(0.72 0.2 calc(var(--h) + 60deg));
		}
	}
	@keyframes -global-flash {
		0% {
			color: transparent;
		}
		40% {
			color: oklch(0.72 0.2 var(--h));
		}
		70%,
		to {
			color: oklch(0.72 0.2 calc(var(--h) + 60deg));
		}
	}
	@keyframes -global-block {
		0% {
			opacity: 0;
		}
		1% {
			opacity: 1;
			background: oklch(0.72 0.2 var(--h));
			translate: 0;
			scale: 1;
		}
		15% {
			background: oklch(0.78 0.17 calc(var(--h) + 40deg));
			translate: 28%;
			scale: 0.5 1;
		}
		29% {
			background: oklch(0.68 0.22 calc(var(--h) - 40deg));
			translate: -12%;
			scale: 1 0.3;
		}
		42%,
		to {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.word > span,
		.word > span::before,
		.word > span::after {
			animation: none !important;
		}
	}
</style>
