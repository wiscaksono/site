<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import GlitchText from '#lib/glitch/glitch-text.svelte';
	import Pointer from '#lib/pointer/pointer.svelte';

	const status = page.status;
	const statusText = String(status);
	const message =
		status === 404
			? 'Page not found.'
			: (page.error?.message ?? 'Something went wrong. Try again later.');
	const backSeq = statusText.length + message.replaceAll(' ', '').length;
</script>

<svelte:head>
	<title>{status} · Wisnu Wicaksono</title>
</svelte:head>

<main class="page">
	<div class="column">
		<h1 class="code"><GlitchText seq={0} text={statusText} /></h1>
		<p class="message"><GlitchText seq={statusText.length} text={message} /></p>
		<p class="back">
			<a class="row" href={resolve('/')}>
				<GlitchText seq={backSeq} class="title" text="Back home" />
			</a>
		</p>
	</div>
</main>

<Pointer />

<style>
	.page {
		background: var(--home-bg);
		min-height: 100svh;
		color: var(--home-fg);
		color-scheme: light dark;
		flex-direction: column;
		font-size: 15px;
		line-height: 1.55;
		display: flex;
		position: relative;
	}
	.column {
		width: 100%;
		max-width: 618px;
		padding: 96px 24px;
		margin: 0 auto;
		position: relative;
	}
	.code {
		font-size: clamp(56px, 12vw, 96px);
		font-weight: 500;
		line-height: 1;
	}
	.message {
		color: var(--home-muted);
		margin-top: 14px;
	}
	.back {
		margin-top: 36px;
	}
	.row {
		align-items: baseline;
		gap: 0 8px;
		padding: 2px 0;
		display: inline-flex;
	}
	:global(.title) {
		flex: none;
	}
	.back a:focus-visible {
		outline-offset: 2px;
		border-radius: 4px;
		outline: 2px solid #0a84ff;
	}
</style>
