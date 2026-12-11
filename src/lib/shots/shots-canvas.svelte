<script lang="ts">
	import { shotsEngine } from './shots-engine.svelte';
	import type { ShotDef } from './shots-engine.svelte';

	let { shots, class: className = '' }: { shots: ShotDef[]; class?: string } = $props();
</script>

<canvas {@attach shotsEngine(shots)} aria-hidden="true" class={className}></canvas>

<style>
	.shots {
		display: none;
	}
	@media (min-width: 1024px) {
		.shots {
			pointer-events: none;
			width: 100%;
			height: 100%;
			display: block;
			position: fixed;
			inset: 0;
		}
	}
</style>
