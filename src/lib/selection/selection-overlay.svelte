<script lang="ts">
	import { selectionEngine } from './selection.svelte';

	let handlesEl = $state<HTMLDivElement | null>(null);
</script>

<div aria-hidden="true" class="sel-bands" {@attach selectionEngine(() => handlesEl)}></div>
<div bind:this={handlesEl} aria-hidden="true" class="sel-handles"></div>

<style>
	/* Custom text selection (bands + handles created imperatively) */
	.sel-bands,
	.sel-handles {
		pointer-events: none;
		position: absolute;
		inset: 0;
	}
	.sel-bands {
		z-index: -1;
	}
	.sel-handles {
		z-index: 1;
	}
	:global(.sel-band),
	:global(.sel-handle) {
		position: absolute;
		top: 0;
		left: 0;
	}
	:global(.sel-band) {
		background: var(--sel-band, #0a84ff57);
		border-radius: 3px;
		animation: sel-band-in 0.12s ease-out;
	}
	:global(.sel-handle) {
		width: var(--sel-bar, 2px);
		margin-left: calc(var(--sel-bar, 2px) / -2);
		background: var(--sel-blue, #0a84ff);
		border-radius: 1px;
		animation: sel-bar-in 0.18s cubic-bezier(0.2, 0.8, 0.3, 1) backwards;
	}
	:global(.sel-handle::before) {
		content: '';
		width: var(--sel-dot, 10px);
		height: var(--sel-dot, 10px);
		margin-left: calc(var(--sel-dot, 10px) / -2);
		background: var(--sel-blue, #0a84ff);
		border-radius: 50%;
		animation: sel-dot-in 0.34s cubic-bezier(0.34, 1.7, 0.5, 1) 60ms backwards;
		position: absolute;
		left: 50%;
		box-shadow: 0 1px 3px #00000059;
	}
	:global(.sel-start::before) {
		margin-bottom: -2px;
		bottom: 100%;
	}
	:global(.sel-end::before) {
		margin-top: -2px;
		top: 100%;
	}
	@keyframes -global-sel-band-in {
		0% {
			opacity: 0;
		}
	}
	@keyframes -global-sel-bar-in {
		0% {
			scale: 1 0;
		}
	}
	@keyframes -global-sel-dot-in {
		0% {
			scale: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		:global(.sel-band),
		:global(.sel-handle),
		:global(.sel-handle::before) {
			animation: none;
		}
	}
</style>
