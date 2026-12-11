import type { Attachment } from 'svelte/attachments';

const timeFormatter = new Intl.DateTimeFormat('en-GB', {
	timeZone: 'Asia/Jakarta',
	hourCycle: 'h23',
	year: 'numeric',
	month: 'numeric',
	day: 'numeric',
	hour: 'numeric',
	minute: 'numeric',
	second: 'numeric'
});

/** Sky gradient stops as [hour of day, color], painted on the clock face while scrubbing. */
const skyStops: [number, string][] = [
	[0, '#0b1433'],
	[4.5, '#1d2a7a'],
	[6.5, '#ff6a3d'],
	[9, '#2f86ff'],
	[16, '#2a7bff'],
	[18.5, '#ff5a5f'],
	[20, '#8a3ffc'],
	[21.5, '#1a1f66'],
	[24, '#0b1433']
];

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
/** Frame-rate independent blend factor: 1 - exp(-dt / tau). */
const blendFactor = (deltaSeconds: number, tau: number) => 1 - Math.exp(-deltaSeconds / tau);
const percent = (fraction: number) => (100 * fraction).toFixed(1) + '%';
const rotateHand = (handEl: SVGLineElement | null, degrees: number) =>
	handEl?.setAttribute('transform', 'rotate(' + degrees.toFixed(2) + ' 12 12)');

/** Interpolate the sky-stop gradient at an hour of day into a color-mix() string. */
const skyColorAt = (hourOfDay: number): string => {
	let stopIndex = 0;
	while (stopIndex < skyStops.length - 2 && hourOfDay >= skyStops[stopIndex + 1][0]) stopIndex++;
	const [stopStart, currentColor] = skyStops[stopIndex];
	const [nextStart, nextColor] = skyStops[stopIndex + 1];
	return (
		'color-mix(in oklab, ' +
		nextColor +
		' ' +
		percent(clamp01((hourOfDay - stopStart) / (nextStart - stopStart))) +
		', ' +
		currentColor +
		')'
	);
};

/**
 * Compose the face background layers: a conic trail behind the minute hand
 * (direction depends on scrub velocity) plus the sky glow tint.
 */
const buildFaceBackground = (
	minuteAngleDeg: number,
	velocity: number,
	trailWidthDeg: number,
	trailAlpha: number,
	glowAmount: number,
	sky: string
): string => {
	const layers: string[] = [];
	if (trailAlpha > 0.004) {
		const border = 'color-mix(in srgb, currentColor ' + percent(trailAlpha) + ', transparent)';
		layers.push(
			velocity >= 0
				? 'conic-gradient(from ' +
						(minuteAngleDeg - trailWidthDeg).toFixed(1) +
						'deg, transparent, ' +
						border +
						' ' +
						trailWidthDeg.toFixed(1) +
						'deg, transparent ' +
						trailWidthDeg.toFixed(1) +
						'deg)'
				: 'conic-gradient(from ' +
						minuteAngleDeg.toFixed(1) +
						'deg, ' +
						border +
						', transparent ' +
						trailWidthDeg.toFixed(1) +
						'deg)'
		);
	}
	if (glowAmount > 0)
		layers.push('color-mix(in oklab, ' + sky + ' ' + percent(glowAmount) + ', transparent)');
	return layers.join(', ');
};

/**
 * Attach the animated Jakarta clock to its root element.
 * Hands track real time; hovering or pressing fast-forwards time with a
 * sky-glow trail, and releasing springs back to the current 12-hour mark.
 */
export function clockEngine(): Attachment<HTMLSpanElement> {
	return (clockEl) => {
		const bodyEl = clockEl.querySelector<HTMLElement>('[data-clock="body"]');
		const faceEl = clockEl.querySelector<HTMLElement>('[data-clock="face"]');
		const hourHand = clockEl.querySelector<SVGLineElement>('[data-clock="hour"]');
		const minuteHand = clockEl.querySelector<SVGLineElement>('[data-clock="min"]');
		const secondHand = clockEl.querySelector<SVGLineElement>('[data-clock="sec"]');
		if (!bodyEl || !faceEl || !hourHand || !minuteHand || !secondHand) return;

		const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		// Cache the Jakarta UTC offset, refreshed at most once a minute.
		let cachedOffsetMs = 0;
		let cachedAtMs = -1 / 0;
		const zonedSecondsOfDay = () => {
			const nowMs = Date.now();
			if (nowMs - cachedAtMs > 6e4) {
				const parts: Record<string, number> = {};
				for (const part of timeFormatter.formatToParts(nowMs))
					parts[part.type] = Number(part.value);
				cachedOffsetMs =
					Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) -
					(nowMs - (nowMs % 1e3));
				cachedAtMs = nowMs;
			}
			return ((((nowMs + cachedOffsetMs) / 1e3) % 86400) + 86400) % 86400;
		};

		let scrubOffset = reducedMotion ? 0 : -(zonedSecondsOfDay() % 43200);
		let scrubVelocity = 0;
		let scrubTarget = 0;
		let scrubEnabled = reducedMotion;
		let fastForwarding = false;
		let fastForwardSeconds = 0;
		let glowAmount = 0;
		let clockScale = 1;
		let scaleVelocity = 0;
		let lastSecondOpacity = -1;
		let frameId = 0;
		let tickTimerId = 0;
		let stopTimerId = 0;
		let isInViewport = false;
		let lastTimestamp = 0;

		const frame = (now: number) => {
			frameId = 0;
			const deltaSeconds = lastTimestamp ? Math.min(0.1, (now - lastTimestamp) / 1e3) : 0;
			lastTimestamp = now;
			const secondsOfDay = zonedSecondsOfDay();

			// Advance the display time: fast-forward ramp, spring settle, or real time.
			if (scrubEnabled) {
				if (fastForwarding) {
					fastForwardSeconds += deltaSeconds;
					const rampProgress = Math.min(1, fastForwardSeconds / 2.5);
					const targetSpeed = 1800 + 19800 * (rampProgress * rampProgress * (3 - 2 * rampProgress));
					scrubVelocity += (targetSpeed - scrubVelocity) * blendFactor(deltaSeconds, 0.25);
					scrubOffset += scrubVelocity * deltaSeconds;
				} else if (scrubOffset !== scrubTarget || scrubVelocity !== 0) {
					scrubVelocity += (49 * (scrubTarget - scrubOffset) - 14 * scrubVelocity) * deltaSeconds;
					scrubVelocity = Math.max(-21600, Math.min(21600, scrubVelocity));
					scrubOffset += scrubVelocity * deltaSeconds;
					if (Math.abs(scrubTarget - scrubOffset) < 0.05 && Math.abs(scrubVelocity) < 1) {
						scrubOffset = scrubTarget;
						scrubVelocity = 0;
					}
				}
			} else {
				scrubOffset = -(secondsOfDay % 43200);
			}

			// Rotate the hands to the display time.
			const displaySeconds = secondsOfDay + scrubOffset;
			const minuteAngle = (((displaySeconds / 10) % 360) + 360) % 360;
			rotateHand(hourHand, (((displaySeconds / 120) % 360) + 360) % 360);
			rotateHand(minuteHand, minuteAngle);
			rotateHand(secondHand, (((6 * displaySeconds) % 360) + 360) % 360);

			// Fade the second hand out as scrub speed rises.
			const speedAbs = Math.abs(scrubVelocity);
			const secondOpacity = clamp01((speedAbs - 20) / 280);
			if (secondOpacity !== lastSecondOpacity) {
				lastSecondOpacity = secondOpacity;
				secondHand.style.opacity = String(1 - secondOpacity);
			}

			// Glow and scale springs react only while fast-forwarding.
			glowAmount +=
				((fastForwarding ? 1 : 0) - glowAmount) *
				blendFactor(deltaSeconds, fastForwarding ? 0.12 : 0.25);
			if (!fastForwarding && glowAmount < 0.003) glowAmount = 0;
			scaleVelocity +=
				(300 * ((fastForwarding ? 1.4 : 1) - clockScale) - 19 * scaleVelocity) * deltaSeconds;
			clockScale += scaleVelocity * deltaSeconds;
			if (!fastForwarding && Math.abs(clockScale - 1) < 5e-4 && Math.abs(scaleVelocity) < 0.005) {
				clockScale = 1;
				scaleVelocity = 0;
			}

			// Paint the minute-hand trail and sky glow on the face.
			const trailAmount = speedAbs / 10;
			const trailWidthDeg = Math.min(160, 0.07 * trailAmount);
			const trailAlpha = 0.55 * clamp01(trailAmount / 600);
			const hourOfDay = (((displaySeconds / 3600) % 24) + 24) % 24;
			const sky = glowAmount > 0 ? skyColorAt(hourOfDay) : '';
			if (trailAlpha > 0.004 || glowAmount > 0) {
				faceEl.style.background = buildFaceBackground(
					minuteAngle,
					scrubVelocity,
					trailWidthDeg,
					trailAlpha,
					glowAmount,
					sky
				);
			} else if (faceEl.style.background) {
				faceEl.style.background = '';
			}

			// Apply body scale/glow, or clear inline styles once fully at rest.
			const isScrubbing = scrubEnabled && (scrubOffset !== 0 || scrubVelocity !== 0);
			if (!fastForwarding && glowAmount === 0 && clockScale === 1 && !isScrubbing) {
				if (bodyEl.style.transform) bodyEl.style.transform = '';
				if (bodyEl.style.color) bodyEl.style.color = '';
				if (bodyEl.style.filter) bodyEl.style.filter = '';
			} else {
				bodyEl.style.transform = 'scale(' + clockScale.toFixed(4) + ')';
				bodyEl.style.color = 'color-mix(in srgb, #fff ' + percent(glowAmount) + ', currentColor)';
				bodyEl.style.filter =
					glowAmount > 0.02
						? 'drop-shadow(0 0 ' +
							(6 * glowAmount).toFixed(2) +
							'px color-mix(in oklab, ' +
							sky +
							' ' +
							percent(0.8 * glowAmount) +
							', transparent))'
						: '';
			}

			if (fastForwarding || glowAmount > 0 || clockScale !== 1 || isScrubbing) requestFrame();
			else scheduleTick();
		};

		const requestFrame = () => {
			if (!frameId && isInViewport) frameId = requestAnimationFrame(frame);
		};
		const scheduleTick = () => {
			if (!tickTimerId && isInViewport)
				tickTimerId = window.setTimeout(
					() => {
						tickTimerId = 0;
						requestFrame();
					},
					reducedMotion ? 1000 : 50
				);
		};
		const wakeClock = () => {
			window.clearTimeout(tickTimerId);
			tickTimerId = 0;
			requestFrame();
		};

		const startFastForward = () => {
			if (reducedMotion) return;
			scrubEnabled = true;
			if (!fastForwarding) {
				fastForwarding = true;
				fastForwardSeconds = 0;
			}
			wakeClock();
		};
		const stopFastForward = () => {
			window.clearTimeout(stopTimerId);
			fastForwarding = false;
			scrubTarget = 43200 * Math.round(scrubOffset / 43200);
			wakeClock();
		};
		const onEnter = (event: PointerEvent) => {
			if (event.pointerType !== 'touch') startFastForward();
		};
		const onLeave = (event: PointerEvent) => {
			if (event.pointerType !== 'touch') stopFastForward();
		};
		const onDown = (event: PointerEvent) => {
			if (event.pointerType === 'touch') {
				startFastForward();
				window.clearTimeout(stopTimerId);
				stopTimerId = window.setTimeout(stopFastForward, 1600);
			} else {
				startFastForward();
			}
		};
		clockEl.addEventListener('pointerenter', onEnter);
		clockEl.addEventListener('pointerleave', onLeave);
		clockEl.addEventListener('pointerdown', onDown);

		const viewportObserver = new IntersectionObserver(([entry]) => {
			isInViewport = entry.isIntersecting;
			if (isInViewport) {
				wakeClock();
			} else {
				cancelAnimationFrame(frameId);
				window.clearTimeout(tickTimerId);
				frameId = 0;
				tickTimerId = 0;
			}
		});
		viewportObserver.observe(clockEl);

		// Enable scrubbing once the intro animation finishes (or immediately).
		if (!reducedMotion) {
			const enableScrubbing = () => {
				scrubEnabled = true;
				wakeClock();
			};
			const introAnimation = clockEl.getAnimations().find((anim) => 'animationName' in anim);
			if (introAnimation) introAnimation.finished.then(enableScrubbing, enableScrubbing);
			else enableScrubbing();
		}

		return () => {
			isInViewport = false;
			cancelAnimationFrame(frameId);
			window.clearTimeout(tickTimerId);
			window.clearTimeout(stopTimerId);
			viewportObserver.disconnect();
			clockEl.removeEventListener('pointerenter', onEnter);
			clockEl.removeEventListener('pointerleave', onLeave);
			clockEl.removeEventListener('pointerdown', onDown);
		};
	};
}
