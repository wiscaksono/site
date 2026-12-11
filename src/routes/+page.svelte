<script lang="ts">
	import SmileyPin from '#lib/smiley/smiley-pin.svelte';
	import GlitchText from '#lib/glitch/glitch-text.svelte';
	import Pointer from '#lib/pointer/pointer.svelte';
	import SelectionOverlay from '#lib/selection/selection-overlay.svelte';
	import ShotsCanvas from '#lib/shots/shots-canvas.svelte';
	import Time from '#lib/clock/time.svelte';

	// Hover shots by index: 0-2 are projects, 3 is the name photo.
	const shots = [
		{ src: '/projects/mxcontrol.webp', title: 'MXControl' },
		{ src: '/projects/bigfriend.webp', title: 'BigFriend' },
		{ src: '/projects/lapormas.webp', title: 'Lapormas' },
		{ src: '/projects/wisnu.webp', title: 'Wisnu Wicaksono', w: 260 }
	];

	/** Structured data for search engines and link previews. Static content, safe to inject. */
	const personJsonLd = JSON.stringify({
		'@context': 'https://schema.org',
		'@type': 'Person',
		name: 'Wisnu Wicaksono',
		url: 'https://wiscaksono.com',
		image: 'https://wiscaksono.com/opengraph-image.png',
		jobTitle: 'Full-Stack Developer',
		address: { '@type': 'PostalAddress', addressLocality: 'Jakarta', addressCountry: 'ID' },
		worksFor: { '@type': 'Organization', name: 'MSIG Life' },
		sameAs: [
			'https://x.com/wiscaksono',
			'https://www.linkedin.com/in/wiscaksono',
			'https://github.com/wiscaksono'
		],
		knowsAbout: ['React', 'Next.js', 'TypeScript', 'SvelteKit']
	});
</script>

<svelte:head>
	<title>Wisnu Wicaksono - Full-Stack Developer in Jakarta</title>
	<meta
		name="description"
		content="Full-stack developer in Jakarta building web apps with React, Next.js, and TypeScript - currently at MSIG Life (Sinarmas MSIG), previously at Selego."
	/>
	<meta name="author" content="Wisnu Wicaksono" />
	<meta name="robots" content="index, follow" />
	<meta name="theme-color" media="(prefers-color-scheme: light)" content="#fafafa" />
	<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#1e1e1e" />
	<link rel="canonical" href="https://wiscaksono.com/" />
	<meta property="og:title" content="Wisnu Wicaksono - Full-Stack Developer in Jakarta" />
	<meta
		property="og:description"
		content="Jakarta-based full-stack developer crafting web experiences with React, Next.js, and TypeScript. Currently at MSIG Life (Sinarmas MSIG), ex-Selego, freelance on Upwork."
	/>
	<meta property="og:url" content="https://wiscaksono.com/" />
	<meta property="og:site_name" content="Wiscaksono" />
	<meta property="og:locale" content="en_US" />
	<meta property="og:type" content="website" />
	<meta property="og:image" content="https://wiscaksono.com/opengraph-image.png" />
	<meta property="og:image:type" content="image/png" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta
		property="og:image:alt"
		content="Yellow smiley enamel pin cropped in the corner of a dark background"
	/>
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:creator" content="@wiscaksono" />
	<meta name="twitter:title" content="Wisnu Wicaksono - Full-Stack Developer in Jakarta" />
	<meta
		name="twitter:description"
		content="Jakarta-based full-stack developer crafting web experiences with React, Next.js, and TypeScript. Currently at MSIG Life (Sinarmas MSIG), ex-Selego, freelance on Upwork."
	/>
	<meta name="twitter:image" content="https://wiscaksono.com/opengraph-image.png" />
	<meta
		name="twitter:image:alt"
		content="Yellow smiley enamel pin cropped in the corner of a dark background"
	/>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html '<script type="application/ld+json">' + personJsonLd + '</script>'}
</svelte:head>

<main class="page">
	<ShotsCanvas {shots} class="shots" />
	<div class="column">
		<SelectionOverlay />
		<h1 class="name" data-shot="3" data-pointer="magnet">
			<GlitchText seq={0} text="Wisnu Wicaksono" />
		</h1>
		<p class="bio">
			<GlitchText
				seq={14}
				text="I'm a full-stack developer based in Jakarta, Indonesia, building engaging interfaces for the web. In my spare time I explore tech-related stuff, play video games, watch movies, and of course doom scroll."
			/>
		</p>
		<section class="section">
			<h2 class="label"><GlitchText seq={186} text="Work" /></h2>
			<ul>
				<li>
					<a
						href="https://www.msiglife.co.id"
						target="_blank"
						rel="noopener noreferrer"
						class="row"
					>
						<GlitchText seq={190} class="title" text="MSIG Life" />
						<GlitchText seq={198} class="what" text="Fullstack Developer" />
						<GlitchText seq={216} class="when" text="2023 - Present" />
					</a>
				</li>
				<li>
					<a href="https://www.upwork.com" target="_blank" rel="noopener noreferrer" class="row">
						<GlitchText seq={228} class="title" text="Upwork" />
						<GlitchText seq={234} class="what" text="Frontend Developer" />
						<GlitchText seq={251} class="when" text="2022 - Present" />
					</a>
				</li>
				<li>
					<a href="https://selego.co" target="_blank" rel="noopener noreferrer" class="row">
						<GlitchText seq={263} class="title" text="Selego" />
						<GlitchText seq={269} class="what" text="Frontend Developer" />
						<GlitchText seq={286} class="when" text="2022 - 2024" />
					</a>
				</li>
			</ul>
		</section>
		<section id="projects" class="section">
			<h2 class="label"><GlitchText seq={295} text="Featured" /></h2>
			<ul>
				<li data-shot="0">
					<a
						href="https://github.com/wiscaksono/MXControl"
						target="_blank"
						rel="noopener noreferrer"
						class="row"
					>
						<GlitchText seq={303} class="title" text="MXControl" />
						<GlitchText seq={312} class="what" text="macOS app for Logitech MX devices" />
						<svg
							stroke="currentColor"
							fill="none"
							stroke-width="2"
							viewBox="0 0 24 24"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
							class="icon"
							style:--d="665ms"
							height="1em"
							width="1em"
							xmlns="http://www.w3.org/2000/svg"
						>
							<path d="M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3Z"
							></path><path d="m6.2 5.3 3.1 3.9"></path><path d="m12.4 3.4 3.1 4"></path><path
								d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"
							></path>
						</svg>
					</a>
				</li>
				<li data-shot="1">
					<a href="https://bigfriend.fr/" target="_blank" rel="noopener noreferrer" class="row">
						<GlitchText seq={340} class="title" text="BigFriend" />
						<GlitchText seq={349} class="what" text="communication agencies community" />
						<svg
							stroke="currentColor"
							fill="none"
							stroke-width="2"
							viewBox="0 0 24 24"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
							class="icon"
							style:--d="732ms"
							height="1em"
							width="1em"
							xmlns="http://www.w3.org/2000/svg"
						>
							<path d="M18 22H4a2 2 0 0 1-2-2V6"></path><path
								d="m22 13-1.296-1.296a2.41 2.41 0 0 0-3.408 0L11 18"
							></path><circle cx="12" cy="8" r="2"></circle><rect
								width="16"
								height="16"
								x="6"
								y="2"
								rx="2"
							></rect>
						</svg>
					</a>
				</li>
				<li data-shot="2">
					<a href="https://lapor-mas.id" target="_blank" rel="noopener noreferrer" class="row">
						<GlitchText seq={379} class="title" text="Lapormas" />
						<GlitchText seq={387} class="what" text="fault reporting app for PT PLN" />
						<svg
							stroke="currentColor"
							fill="none"
							stroke-width="2"
							viewBox="0 0 24 24"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
							class="icon"
							style:--d="802ms"
							height="1em"
							width="1em"
							xmlns="http://www.w3.org/2000/svg"
						>
							<path
								d="m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72"
							></path><path d="m14 7 3 3"></path><path d="M5 6v4"></path><path d="M19 14v4"
							></path><path d="M10 2v2"></path><path d="M7 8H3"></path><path d="M21 16h-4"
							></path><path d="M11 3H9"></path>
						</svg>
					</a>
				</li>
			</ul>
		</section>
		<section class="section">
			<h2 class="label"><GlitchText seq={412} text="Elsewhere" /></h2>
			<ul class="links">
				<li>
					<a href="https://x.com/wiscaksono" target="_blank" rel="noopener noreferrer">
						<GlitchText seq={421} text="X" />
					</a>
				</li>
				<li>
					<a
						href="https://www.linkedin.com/in/wiscaksono"
						target="_blank"
						rel="noopener noreferrer"
					>
						<GlitchText seq={422} text="LinkedIn" />
					</a>
				</li>
				<li>
					<a href="https://github.com/wiscaksono" target="_blank" rel="noopener noreferrer">
						<GlitchText seq={430} text="GitHub" />
					</a>
				</li>
			</ul>
		</section>
		<p class="note"><Time /></p>
	</div>
	<div aria-hidden="true" class="pin-clip">
		<SmileyPin
			frame={[-1.1, 0.6, -0.48, 1.25]}
			radius="var(--home-pin-r)"
			turn={600}
			lightKey={[-0.38, 0.38, 0.09]}
			class="home-plastic"
			flatClassName="home-pin"
		/>
	</div>
</main>
<Pointer />

<style>
	.page {
		--home-pin: #1590ff;
		--home-fr: clamp(150px, calc(33.3vw - 190px), 380px);
		--home-pin-r: calc(var(--home-fr) * 0.84);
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
		isolation: isolate;
		width: 100%;
		max-width: 618px;
		padding: 96px 24px calc(var(--home-fr) + 40px);
		margin: 0 auto;
		position: relative;
	}
	@media (min-width: 1024px) {
		.column {
			text-shadow: 0 0 1.5px var(--home-bg);
			filter: drop-shadow(0 0 4px var(--home-bg));
			padding-top: 120px;
			padding-bottom: 64px;
		}
	}
	.name {
		font-weight: 500;
		width: fit-content;
	}
	.bio {
		color: var(--home-muted);
		text-wrap: pretty;
		margin-top: 14px;
	}
	.section {
		margin-top: 31px;
	}
	.label {
		color: var(--home-muted);
		margin-bottom: 7px;
	}
	.row {
		align-items: baseline;
		gap: 0 8px;
		padding: 2px 0;
		display: flex;
	}
	:global(.title) {
		flex: none;
	}
	:global(.what) {
		min-width: 0;
		color: var(--home-muted);
	}
	:global(.when) {
		color: var(--home-muted);
		font-variant-numeric: tabular-nums;
		flex: none;
		margin-left: auto;
		padding-left: 16px;
	}
	.icon {
		width: 16px;
		height: 16px;
		color: var(--home-icon);
		animation: pop 0.23s steps(1, end) var(--d) backwards;
		flex: none;
		align-self: center;
		margin-left: auto;
	}
	.links {
		flex-wrap: wrap;
		gap: 2px 24px;
		display: flex;
	}
	.links a {
		display: inline-block;
	}
	.note {
		min-height: 1.55em;
		color: var(--home-muted);
		margin-top: 36px;
		font-size: 14px;
	}
	.column a:focus-visible {
		outline-offset: 2px;
		border-radius: 4px;
		outline: 2px solid #0a84ff;
	}
	.pin-clip {
		pointer-events: none;
		position: absolute;
		inset: 0;
		overflow: hidden;
	}
	@media (max-width: 1023px) {
		.column {
			padding-bottom: 64px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.icon {
			animation: none;
		}
	}
</style>
