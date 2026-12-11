import type { Attachment } from 'svelte/attachments';
import { SvelteMap } from 'svelte/reactivity';

/** One animated scalar: current value plus velocity, integrated by stepSpring. */
type Spring = { value: number; velocity: number };
const makeSpring = (value: number): Spring => ({ value, velocity: 0 });
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const round2 = (value: number) => Math.round(100 * value) / 100;

/** Advance a spring toward its target with stiffness/damping over deltaSeconds. */
const stepSpring = (
	spring: Spring,
	targetValue: number,
	[stiffness, damping]: [number, number],
	deltaSeconds: number
) => {
	spring.velocity +=
		(stiffness * (targetValue - spring.value) - damping * spring.velocity) * deltaSeconds;
	spring.value += spring.velocity * deltaSeconds;
};
const settled = (spring: Spring, targetValue: number) =>
	Math.abs(targetValue - spring.value) < 0.01 && Math.abs(spring.velocity) < 0.05;
/** Critical damping ratio for a stiffness: fastest settle without oscillation. */
const criticalDamping = ([stiffness]: [number, number]): [number, number] => [
	stiffness,
	2 * Math.sqrt(stiffness)
];

/**
 * Attach the custom pointer cursor to an anchor element.
 * The element is restyled as a spring-driven dot that expands into a
 * magnetic highlight over interactive targets. Native cursor is hidden
 * via the `pointer-on` class on the root element while active.
 */
export function pointerEngine(): Attachment<HTMLElement> {
	return (cursorEl: HTMLElement) => {
		const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const positionSpringSet: [number, number] = reducedMotion
			? criticalDamping([560, 38])
			: [560, 38];
		const sizeSpringSet: [number, number] = reducedMotion ? criticalDamping([480, 32]) : [480, 32];
		const emphasisSpringSet: [number, number] = reducedMotion ? [480, 32] : [800, 40];
		const rootEl = document.documentElement;
		cursorEl.classList.add('custom-pointer');
		cursorEl.setAttribute('aria-hidden', 'true');
		cursorEl.hidden = false;

		// Cursor pose springs: center position, size, corner radius, opacity, scale.
		const springX = makeSpring(0);
		const springY = makeSpring(0);
		const springWidth = makeSpring(18);
		const springHeight = makeSpring(18);
		const springRadius = makeSpring(9);
		const springOpacity = makeSpring(0.5);
		const springScale = makeSpring(0);
		// Per-element magnetic offset springs, keyed by hovered interactive element.
		const magneticOffsets = new SvelteMap<
			Element,
			{ offsetX: Spring; offsetY: Spring; applied: [number, number] }
		>();
		const styleCache: Record<string, string> = {};
		let pointerStarted = false;
		let pointerInside = false;
		let mouseX = 0;
		let mouseY = 0;
		let prevMouseX = 0;
		let prevMouseY = 0;
		let mode: 'hidden' | 'dot' | 'highlight' = 'hidden';
		let hoveredTarget: Element | null = null;
		let frameId = 0;
		let lastTimestamp = 0;
		let pressed = false;
		let pressedWasHidden = false;
		let needsDetect = true;
		let cursorCache = new WeakMap<Element, boolean>();

		/** Classify what is under the pointer: native cursor, dot, or highlight target. */
		const detect = () => {
			const hitElement =
				pointerInside && mouseX < rootEl.clientWidth && mouseY < rootEl.clientHeight
					? document.elementFromPoint(mouseX, mouseY)
					: null;
			const interactiveElement = hitElement?.closest(
				'a[href], button:not(:disabled), [role="button"], summary, label[for], [data-pointer]'
			);
			hoveredTarget = null;
			let hasNativeCursor = false;
			if (hitElement) {
				const cached = cursorCache.get(hitElement);
				if (cached === undefined) {
					const has = getComputedStyle(hitElement).cursor !== 'none';
					cursorCache.set(hitElement, has);
					hasNativeCursor = has;
				} else {
					hasNativeCursor = cached;
				}
			}
			if (!hitElement || (pressed && pressedWasHidden) || hasNativeCursor) {
				mode = 'hidden';
			} else if (
				interactiveElement &&
				(interactiveElement as HTMLElement).dataset.pointer !== 'dot'
			) {
				mode = 'highlight';
				hoveredTarget = interactiveElement;
			} else {
				mode = 'dot';
			}
		};

		const setStyle = (key: string, value: string) => {
			if (styleCache[key] !== value) {
				styleCache[key] = value;
				(cursorEl.style as unknown as Record<string, string>)[key] = value;
			}
		};

		/** Snap every spring straight to its target value (used when fully hidden). */
		const resetSprings = () => {
			for (const [spring, targetValue] of [
				[springX, mouseX],
				[springY, mouseY],
				[springWidth, 18],
				[springHeight, 18],
				[springRadius, 9],
				[springOpacity, 0.5],
				[springScale, 0]
			] as [Spring, number][]) {
				spring.value = targetValue;
				spring.velocity = 0;
			}
		};

		/** Integrate all springs in fixed substeps for frame-rate independence. */
		const stepAllSprings = (
			targets: number[],
			magneticOffset: [number, number] | null,
			activeSizeSet: [number, number],
			deltaMs: number
		) => {
			const substeps = Math.ceil(deltaMs / (1000 / 240));
			for (let substep = 0; substep < substeps; substep++) {
				const stepSeconds = deltaMs / 1000 / substeps;
				stepSpring(springX, targets[0], positionSpringSet, stepSeconds);
				stepSpring(springY, targets[1], positionSpringSet, stepSeconds);
				stepSpring(springWidth, targets[2], activeSizeSet, stepSeconds);
				stepSpring(springHeight, targets[3], activeSizeSet, stepSeconds);
				stepSpring(springRadius, targets[4], activeSizeSet, stepSeconds);
				stepSpring(springOpacity, targets[5], emphasisSpringSet, stepSeconds);
				stepSpring(springScale, targets[6] ?? 0, emphasisSpringSet, stepSeconds);
				for (const [element, magnet] of magneticOffsets) {
					const isHoverTarget = element === hoveredTarget && magneticOffset !== null;
					stepSpring(
						magnet.offsetX,
						isHoverTarget && magneticOffset ? magneticOffset[0] : 0,
						positionSpringSet,
						stepSeconds
					);
					stepSpring(
						magnet.offsetY,
						isHoverTarget && magneticOffset ? magneticOffset[1] : 0,
						positionSpringSet,
						stepSeconds
					);
				}
			}
		};

		/** Write the current spring values to the cursor element and magnetic offsets. */
		const applyPointerStyles = () => {
			const widthNow = Math.max(0, springWidth.value);
			const heightNow = Math.max(0, springHeight.value);
			setStyle(
				'transform',
				'translate3d(' +
					round2(springX.value - widthNow / 2) +
					'px, ' +
					round2(springY.value - heightNow / 2) +
					'px, 0) scale(' +
					round2(Math.max(0, springScale.value)) +
					')'
			);
			setStyle('width', round2(widthNow) + 'px');
			setStyle('height', round2(heightNow) + 'px');
			setStyle('borderRadius', round2(Math.max(0, springRadius.value)) + 'px');
			setStyle('opacity', String(round2(clamp(springOpacity.value, 0, 1))));
			for (const [element, magnet] of magneticOffsets) {
				if (element !== hoveredTarget && settled(magnet.offsetX, 0) && settled(magnet.offsetY, 0)) {
					(element as HTMLElement).style.translate = '';
					magneticOffsets.delete(element);
					continue;
				}
				const appliedOffset: [number, number] = [
					round2(magnet.offsetX.value),
					round2(magnet.offsetY.value)
				];
				if (appliedOffset[0] !== magnet.applied[0] || appliedOffset[1] !== magnet.applied[1]) {
					(element as HTMLElement).style.translate =
						appliedOffset[0] + 'px ' + appliedOffset[1] + 'px';
					magnet.applied = appliedOffset;
				}
			}
		};

		const frame = (now: number) => {
			frameId = 0;
			const deltaMs = lastTimestamp ? Math.min(now - lastTimestamp, 50) : 1000 / 60;
			lastTimestamp = now;
			if (needsDetect || (hoveredTarget && !hoveredTarget.isConnected)) {
				needsDetect = false;
				detect();
			}
			const pointerDeltaX = mouseX - prevMouseX;
			const pointerDeltaY = mouseY - prevMouseY;
			prevMouseX = mouseX;
			prevMouseY = mouseY;
			// Pose targets, indexed: [x, y, width, height, radius, opacity, scale].
			let targets = [mouseX, mouseY, 18, 18, 9, 0.5];
			let magneticOffset: [number, number] | null = null;
			if (mode === 'highlight' && hoveredTarget) {
				const rect = hoveredTarget.getBoundingClientRect();
				let magnetEntry = magneticOffsets.get(hoveredTarget);
				if (!magnetEntry) {
					magnetEntry = { offsetX: makeSpring(0), offsetY: makeSpring(0), applied: [0, 0] };
					magneticOffsets.set(hoveredTarget, magnetEntry);
				}
				const centerX = rect.left + rect.width / 2 - magnetEntry.applied[0];
				const centerY = rect.top + rect.height / 2 - magnetEntry.applied[1];
				const isCircle = (hoveredTarget as HTMLElement).dataset.pointer === 'circle';
				const rangeMax: [number, number] = isCircle ? [2, 2] : [4, 2];
				const magnetX = reducedMotion
					? 0
					: clamp((mouseX - centerX) / (rect.width / 2 || 1), -1, 1) * rangeMax[0];
				const magnetY = reducedMotion
					? 0
					: clamp((mouseY - centerY) / (rect.height / 2 || 1), -1, 1) * rangeMax[1];
				if (isCircle) {
					const circleSize = Math.max(rect.width, rect.height) + 12;
					targets = [
						centerX + magnetX,
						centerY + magnetY,
						circleSize,
						circleSize,
						circleSize / 2,
						0.12
					];
				} else {
					const targetHeight = rect.height + 4;
					targets = [
						centerX + magnetX,
						centerY + magnetY,
						rect.width + 16,
						targetHeight,
						Math.min(0.3 * targetHeight, 12),
						0.12
					];
				}
				magneticOffset = [0.5 * magnetX, 0.5 * magnetY];
			} else {
				springX.value += pointerDeltaX;
				springY.value += pointerDeltaY;
			}
			if (pressed && (mode === 'dot' || mode === 'highlight')) {
				targets[2] -= Math.min(0.15 * targets[2], 6);
				targets[3] -= Math.min(0.15 * targets[3], 6);
				targets[5] += 0.06;
			}
			const visibilityTarget = mode !== 'hidden' ? 1 : 0;
			targets.push(visibilityTarget);
			if (!visibilityTarget && springScale.value < 0.02) resetSprings();
			const activeSizeSet = mode === 'highlight' ? emphasisSpringSet : sizeSpringSet;
			stepAllSprings(targets, magneticOffset, activeSizeSet, deltaMs);
			applyPointerStyles();
			const allSettled =
				mode !== 'highlight' &&
				!magneticOffsets.size &&
				[springX, springY, springWidth, springHeight, springRadius, springOpacity].every(
					(spring, index) => settled(spring, targets[index])
				) &&
				settled(springScale, visibilityTarget);
			if (!allSettled) frameId = requestAnimationFrame(frame);
			else lastTimestamp = 0;
		};

		const wake = () => {
			if (!frameId) frameId = requestAnimationFrame(frame);
		};
		const invalidate = () => {
			needsDetect = true;
			wake();
		};
		const deactivate = () => {
			rootEl.classList.remove('pointer-on');
			pointerStarted = false;
			invalidate();
		};
		const onMove = (event: PointerEvent) => {
			if (event.pointerType !== 'mouse') return deactivate();
			if (!pointerStarted) {
				pointerStarted = true;
				cursorCache = new WeakMap<Element, boolean>();
				rootEl.classList.add('pointer-on');
			}
			mouseX = event.clientX;
			mouseY = event.clientY;
			pointerInside = true;
			needsDetect = true;
			wake();
		};
		const onDown = (event: PointerEvent) => {
			if (event.pointerType !== 'mouse') return deactivate();
			if (event.button === 0) {
				pressed = true;
				pressedWasHidden = mode === 'hidden';
				needsDetect = true;
				wake();
			}
		};
		const onUp = () => {
			if (pressed) {
				pressed = false;
				pressedWasHidden = false;
				needsDetect = true;
				wake();
			}
		};
		const onOut = (event: MouseEvent) => {
			if (!event.relatedTarget) invalidate();
		};

		const listenerOptions: AddEventListenerOptions = { capture: true, passive: true };
		window.addEventListener('pointermove', onMove, listenerOptions);
		window.addEventListener('pointerdown', onDown, listenerOptions);
		window.addEventListener('pointerup', onUp, listenerOptions);
		window.addEventListener('pointercancel', onUp, listenerOptions);
		document.addEventListener('pointerout', onOut);
		document.addEventListener('dragstart', invalidate);
		document.addEventListener('contextmenu', invalidate);
		document.addEventListener('click', invalidate);
		window.addEventListener('scroll', invalidate, listenerOptions);
		window.addEventListener('resize', invalidate, listenerOptions);
		return () => {
			cancelAnimationFrame(frameId);
			window.removeEventListener('pointermove', onMove, listenerOptions);
			window.removeEventListener('pointerdown', onDown, listenerOptions);
			window.removeEventListener('pointerup', onUp, listenerOptions);
			window.removeEventListener('pointercancel', onUp, listenerOptions);
			document.removeEventListener('pointerout', onOut);
			document.removeEventListener('dragstart', invalidate);
			document.removeEventListener('contextmenu', invalidate);
			document.removeEventListener('click', invalidate);
			window.removeEventListener('scroll', invalidate, listenerOptions);
			window.removeEventListener('resize', invalidate, listenerOptions);
			rootEl.classList.remove('pointer-on');
			for (const element of magneticOffsets.keys()) (element as HTMLElement).style.translate = '';
			cursorEl.classList.remove('custom-pointer');
		};
	};
}
