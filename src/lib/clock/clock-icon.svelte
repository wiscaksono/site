<script lang="ts">
	import { clockEngine } from './clock.svelte';
	let { class: className = '', style = undefined }: { class?: string; style?: string } = $props();
</script>

<span
	aria-hidden="true"
	data-pointer="circle"
	{@attach clockEngine()}
	class={'clock ' + className}
	{style}
>
	<span data-clock="body" class="body">
		<span data-clock="face" class="face"></span>
		<svg viewBox="0 0 24 24" class="svg">
			<circle cx="12" cy="12" r="10"></circle>
			<line x1="12" y1="12" x2="12" y2="7.2" data-clock="hour"></line>
			<line x1="12" y1="12" x2="12" y2="4.6" data-clock="min"></line>
			<line x1="12" y1="13.8" x2="12" y2="3.6" data-clock="sec" class="second"></line>
		</svg>
	</span>
</span>

<style>
	.clock {
		-webkit-tap-highlight-color: transparent;
		touch-action: manipulation;
		flex: none;
		display: inline-block;
		position: relative;
	}
	.clock::before {
		content: '';
		position: absolute;
		inset: -6px;
	}
	.body {
		width: 100%;
		height: 100%;
		display: block;
		position: relative;
	}
	.face {
		border-radius: 50%;
		position: absolute;
		inset: 12.5%;
	}
	.svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 2px;
		stroke-linecap: round;
		width: 100%;
		height: 100%;
		display: block;
		position: relative;
		overflow: visible;
	}
	.second {
		stroke: #ff9500;
		stroke-width: 1.2px;
	}
	@media (prefers-reduced-motion: reduce) {
		.second {
			display: none;
		}
	}
</style>
