<script lang="ts">
	import { pointerEngine } from './pointer-engine.svelte';
</script>

<span {@attach pointerEngine()}></span>

<style>
	/* Custom pointer cursor (anchor span styled by the pointer engine) */
	:global(.custom-pointer) {
		z-index: 2147483647;
		opacity: 0;
		pointer-events: none;
		will-change: transform;
		background: #fff;
		border-radius: 9px;
		width: 18px;
		height: 18px;
		position: fixed;
		top: 0;
		left: 0;
	}
	@media (prefers-color-scheme: light) {
		:global(.custom-pointer) {
			background: #1e1e1e;
		}
	}
	:global(html.pointer-on, html.pointer-on *) {
		cursor: none;
	}
</style>
