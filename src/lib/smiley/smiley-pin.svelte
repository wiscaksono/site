<script lang="ts">
	import { smileyEngine } from './smiley-engine.svelte';

	let {
		frame = [-1.1, 0.6, 0, 1.1],
		radius = 'var(--home-pin-r)',
		turn = 90,
		lightKey = [-0.38, 0.38, 0.09],
		class: className = '',
		flatClassName = ''
	}: {
		frame?: number[];
		radius?: string;
		turn?: number;
		lightKey?: [number, number, number];
		class?: string;
		flatClassName?: string;
	} = $props();
	let overlayEl = $state<HTMLSpanElement | null>(null);
	let flatEl = $state<HTMLSpanElement | null>(null);

	const cursorSvg =
		"<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'><g fill='none' stroke='#fff' stroke-width='4.5' stroke-linecap='round' stroke-linejoin='round'><path d='M8.5 13.3A8 8 0 0 1 22.1 10.9M23.5 18.7A8 8 0 0 1 9.9 21.1'/><path d='M24.1 13.2 24.1 8.6 19.5 12.4ZM7.9 18.8 7.9 23.5 12.5 19.6Z' fill='#fff'/><circle cx='16' cy='16' r='2'/></g><g stroke='#000' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'><path d='M8.5 13.3A8 8 0 0 1 22.1 10.9M23.5 18.7A8 8 0 0 1 9.9 21.1' fill='none'/><path d='M24.1 13.2 24.1 8.6 19.5 12.4ZM7.9 18.8 7.9 23.5 12.5 19.6Z' fill='#000'/><circle cx='16' cy='16' r='1.2' fill='#000'/></g></svg>";
	const cursorCss = 'url("data:image/svg+xml,' + encodeURIComponent(cursorSvg) + '") 16 16, grab';

	/** Convert a pin-local unit (disc radius 1) to a CSS length. */
	const calc = (units: number) => 'calc(' + radius + ' * ' + Number(units.toFixed(4)) + ')';
</script>

<div
	class={className}
	style:width={calc(frame[1] - frame[0])}
	style:height={calc(frame[3] - frame[2])}
>
	<canvas
		{@attach smileyEngine({
			getOverlay: () => overlayEl,
			getFlat: () => flatEl,
			frame,
			turn,
			getLightKey: () => lightKey
		})}
		class="pin-canvas"
	></canvas>
	<span
		bind:this={overlayEl}
		hidden
		class="pin-hit"
		style:left={calc(-frame[0] - 0.97)}
		style:top={calc(frame[3] - 0.97)}
		style:width={calc(1.94)}
		style:height={calc(1.94)}
		style:cursor={cursorCss}
	></span>
</div>
<span bind:this={flatEl} hidden class={flatClassName}>
	<svg viewBox="0 0 200 200" aria-hidden="true">
		<circle cx="100" cy="100" r="96" fill="#000" />
		<circle cx="100" cy="100" r="88" fill="#ffb900" />
		<ellipse cx="71" cy="82" rx="9" ry="15" fill="#000" />
		<ellipse cx="129" cy="82" rx="9" ry="15" fill="#000" />
		<path
			d="M48 102 C70 142 88 158 100 160 C112 158 130 142 152 102 C150 96 146 97 143 100 C124 138 112 148 100 148 C88 148 76 138 57 100 C54 97 50 96 48 102 Z"
			fill="#000"
		/>
	</svg>
</span>

<style>
	.pin-canvas {
		display: block;
		width: 100%;
		height: 100%;
		opacity: 0;
		transition: opacity 0.8s ease;
	}
	.pin-hit {
		position: absolute;
		border-radius: 50%;
		pointer-events: auto;
		touch-action: pan-y;
	}
</style>
