<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import ClockIcon from './clock-icon.svelte';
	import GlitchText from '#lib/glitch/glitch-text.svelte';
	import { TIME_AT } from '#lib/glitch/timing';

	const dateFormatter = new Intl.DateTimeFormat('en-GB', {
		hour: '2-digit',
		minute: '2-digit',
		timeZone: 'Asia/Jakarta',
		timeZoneName: 'short'
	});
	let timeText = $state('');

	$effect(() => {
		const format = () => dateFormatter.format(new Date());
		timeText = format();
		const id = window.setInterval(() => {
			timeText = format();
		}, 1000);
		return () => window.clearInterval(id);
	});

	/**
	 * Align this clock note's letter animations to the page intro timeline
	 * once the first formatted time is available.
	 */
	const syncAnimations: Attachment<HTMLSpanElement> = (rootEl) => {
		let synced = false;
		$effect(() => {
			if (!timeText || synced) return;
			synced = true;
			const anims = rootEl
				.getAnimations({ subtree: true })
				.filter((anim) => anim.startTime === null);
			let start = Number(document.timeline.currentTime ?? 0) - TIME_AT;
			if (!anims.length) return;
			const main = rootEl.closest('main') ?? document;
			const others = main
				.getAnimations({ subtree: true })
				.filter(
					(anim) =>
						!rootEl.contains(
							((anim.effect as unknown as { target?: Element | null } | null)?.target ??
								null) as Element
						)
				);
			if (others.some((a) => a.startTime === null)) return;
			const starts = others
				.map((anim) => anim.startTime)
				.filter((value): value is number => value !== null);
			if (starts.length) start = Math.max(start, Math.min(...starts));
			for (const anim of anims) anim.startTime = start;
		});
	};
</script>

<span {@attach syncAnimations} class="time" style:--d={TIME_AT + 'ms'}>
	<ClockIcon class="home-clock" />
	{#if timeText}<GlitchText text={timeText + ' in Jakarta'} seq={0} base={TIME_AT} />{/if}
</span>

<style>
	.time {
		align-items: center;
		gap: 10px;
		display: inline-flex;
	}
</style>
