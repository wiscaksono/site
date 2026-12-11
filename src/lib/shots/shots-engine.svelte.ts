import type { Attachment } from 'svelte/attachments';

/** Static description of one hover shot, supplied by the page. */
export type ShotDef = {
	/** Poster image; also the still frame shown while a video loads. */
	src: string;
	/** Title drawn in the fake window title bar. */
	title: string;
	/** Optional looping video played once the window comes to rest. */
	video?: string;
	drop?: boolean;
	/** Optional fixed window width in CSS pixels. */
	w?: number;
};

type ImageCrop = [number, number, number, number];
type ShotWindow = {
	w: number;
	h: number;
	bar: number;
	title: string;
	bitmap: HTMLCanvasElement;
	live: HTMLCanvasElement | null;
	look: WindowLook;
};
type WindowLook = { pixelRatio: number; ink: string; paper: string; font: string };
type LoadedShot = ShotDef & {
	ready: boolean;
	lookKey: string;
	shotWindow: ShotWindow | null;
	image: CanvasImageSource | null;
	crop: ImageCrop | null;
	aspect: number;
	clip: HTMLVideoElement | null;
	videoElement: HTMLVideoElement | null;
	asked: boolean;
};
type ActiveShot = {
	shot: LoadedShot;
	text: () => DOMRect;
	phase: 'wait' | 'fly' | 'rest';
	t0: number;
	stay: number;
	stamped: number;
	moving: number[];
	path: (step: number) => [number, number];
	shotWindow: ShotWindow;
	showing: boolean;
	playing: boolean;
};
type DepartedShot = {
	shotWindow: ShotWindow;
	snapshotWindow: ShotWindow | null;
	stay: number;
	path: (step: number) => [number, number];
	stepIndices: number[];
	t0: number;
};

const titleBarColors = ['#ff5f57', '#febc2e', '#28c840'];
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const makeCanvas = (width: number, height: number) => {
	const canvasEl = document.createElement('canvas');
	canvasEl.width = Math.max(1, Math.round(width));
	canvasEl.height = Math.max(1, Math.round(height));
	return canvasEl;
};
const rr = (
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	width: number,
	height: number,
	radius: number
) => {
	ctx.beginPath();
	ctx.roundRect(x, y, width, height, radius);
};

/**
 * Attach the flying-screenshot engine to a full-screen fixed canvas.
 * Hovering or focusing an element with [data-shot] flies in that shot's
 * window; it stamps a motion trail, rests, then falls away on leave.
 */
export function shotsEngine(shots: ShotDef[]): Attachment<HTMLCanvasElement> {
	return (canvasEl) => {
		const canvas = canvasEl;
		if (!canvas) return;
		const hoverMediaQuery = window.matchMedia(
			'(hover: hover) and (pointer: fine) and (min-width: 1024px)'
		);
		const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const mainCtx = canvas.getContext('2d');
		if (!mainCtx) return;
		const trailCanvas = makeCanvas(1, 1);
		const trailCtx = trailCanvas.getContext('2d');
		if (!trailCtx) return;
		const shotStates: LoadedShot[] = shots.map((s) => ({
			...s,
			ready: false,
			lookKey: '',
			shotWindow: null,
			image: null,
			crop: null,
			aspect: 1,
			clip: null,
			videoElement: null,
			asked: false
		}));
		let pixelRatio = 1;
		let cssWidth = 0;
		let cssHeight = 0;
		let frameId = 0;
		let activeShot: ActiveShot | null = null;
		let departedShots: DepartedShot[] = [];
		let engineDisposed = false;
		let engineEnabled = false;
		let preloadTimerId = 0;
		let currentShotEl: Element | null = null;

		const snap = ([posX, posY]: [number, number]): [number, number] => [
			Math.round(posX * pixelRatio) / pixelRatio,
			Math.round(posY * pixelRatio) / pixelRatio
		];
		const clearAll = (context: CanvasRenderingContext2D, canvasEl: HTMLCanvasElement) => {
			context.setTransform(1, 0, 0, 1, 0, 0);
			context.clearRect(0, 0, canvasEl.width, canvasEl.height);
		};
		const schedule = () => {
			if (!frameId && engineEnabled) frameId = requestAnimationFrame(render);
		};
		const visible = (shotWindow: ShotWindow, [posX, posY]: [number, number]) =>
			posX + shotWindow.w > 0 && posX < cssWidth && posY + shotWindow.h > 0 && posY < cssHeight;
		const drawAt = (
			ctx: CanvasRenderingContext2D,
			shotWindow: ShotWindow,
			pos: [number, number]
		) => {
			if (!visible(shotWindow, pos)) return;
			const [posX, posY] = snap(pos);
			ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
			ctx.imageSmoothingEnabled = true;
			ctx.drawImage(shotWindow.bitmap, posX, posY, shotWindow.w, shotWindow.h);
		};
		const drawLive = (
			ctx: CanvasRenderingContext2D,
			shotWindow: ShotWindow,
			x: number,
			y: number
		) => {
			if (!shotWindow.live) return;
			ctx.save();
			ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
			rr(ctx, x + 1, y + 1, shotWindow.w - 2, shotWindow.h - 2, 11);
			ctx.clip();
			ctx.beginPath();
			ctx.rect(x, y + shotWindow.bar, shotWindow.w, shotWindow.h - shotWindow.bar);
			ctx.clip();
			ctx.drawImage(
				shotWindow.live,
				x,
				y + shotWindow.bar,
				shotWindow.w,
				shotWindow.h - shotWindow.bar
			);
			ctx.restore();
		};

		/** Paint one shot's static window bitmap: rounded chrome, poster, title bar. */
		const paintWindowBitmap = (
			shot: LoadedShot,
			width: number,
			height: number,
			titleBarHeight: number,
			windowLook: WindowLook
		): HTMLCanvasElement => {
			const bitmapCanvas = makeCanvas(width * pixelRatio, height * pixelRatio);
			const bitmapCtx = bitmapCanvas.getContext('2d') as CanvasRenderingContext2D;
			bitmapCtx.scale(pixelRatio, pixelRatio);
			bitmapCtx.save();
			rr(bitmapCtx, 0, 0, width, height, 12);
			bitmapCtx.clip();
			bitmapCtx.imageSmoothingQuality = 'high';
			if (shot.image && shot.crop)
				bitmapCtx.drawImage(
					shot.image,
					...shot.crop,
					0,
					titleBarHeight,
					width,
					height - titleBarHeight
				);
			bitmapCtx.fillStyle = windowLook.paper;
			bitmapCtx.fillRect(0, 0, width, titleBarHeight);
			bitmapCtx.fillStyle = windowLook.ink;
			bitmapCtx.globalAlpha = 0.132;
			bitmapCtx.fillRect(0, titleBarHeight - 1, width, 1);
			bitmapCtx.globalAlpha = 1;
			titleBarColors.forEach((color, dotIndex) => {
				bitmapCtx.fillStyle = color;
				bitmapCtx.beginPath();
				bitmapCtx.arc(
					0.55 * titleBarHeight + dotIndex * titleBarHeight * 0.62,
					titleBarHeight / 2,
					0.2 * titleBarHeight,
					0,
					2 * Math.PI
				);
				bitmapCtx.fill();
			});
			bitmapCtx.font = '500 ' + Math.round(0.46 * titleBarHeight) + 'px ' + windowLook.font;
			bitmapCtx.textAlign = 'center';
			bitmapCtx.textBaseline = 'middle';
			bitmapCtx.fillStyle = windowLook.ink;
			bitmapCtx.globalAlpha = 0.55;
			bitmapCtx.fillText(shot.title, width / 2, titleBarHeight / 2 + 0.5);
			bitmapCtx.restore();
			bitmapCtx.strokeStyle = windowLook.ink;
			bitmapCtx.globalAlpha = 0.22;
			bitmapCtx.lineWidth = 1;
			rr(bitmapCtx, 0.5, 0.5, width - 1, height - 1, 11.5);
			bitmapCtx.stroke();
			return bitmapCanvas;
		};

		const buildWin = (shot: LoadedShot): ShotWindow => {
			const style = getComputedStyle(canvas);
			const windowLook: WindowLook = {
				pixelRatio,
				ink: style.color,
				paper: getComputedStyle(canvas.parentElement as Element).backgroundColor,
				font: style.fontFamily
			};
			const windowWidth = Math.round(shot.w ?? clamp(0.27 * cssWidth, 260, 430));
			const titleBarHeight = windowWidth >= 300 ? 24 : 20;
			const windowHeight = Math.round(windowWidth / shot.aspect) + titleBarHeight;
			const key = [
				windowWidth,
				windowHeight,
				windowLook.pixelRatio,
				windowLook.ink,
				windowLook.paper,
				windowLook.font
			].join();
			if (shot.lookKey !== key) {
				const bitmap = paintWindowBitmap(
					shot,
					windowWidth,
					windowHeight,
					titleBarHeight,
					windowLook
				);
				shot.shotWindow = {
					w: windowWidth,
					h: windowHeight,
					bar: titleBarHeight,
					title: shot.title,
					bitmap,
					live: shot.clip
						? makeCanvas(windowWidth * pixelRatio, (windowHeight - titleBarHeight) * pixelRatio)
						: null,
					look: windowLook
				};
				shot.lookKey = key;
			}
			return shot.shotWindow as ShotWindow;
		};

		const makePath = (): boolean => {
			if (!activeShot) return false;
			const shotWindow = buildWin(activeShot.shot);
			const textRect = activeShot.text();
			const verticalSlackPx = cssHeight - shotWindow.h;
			if (verticalSlackPx < 160) return false;
			const restX = Math.max(0, textRect.left - 24 - shotWindow.w);
			const landCenterY = clamp(
				textRect.top + textRect.height / 2 - shotWindow.h / 2,
				0,
				verticalSlackPx - 120
			);
			const arcSteps = Math.round(13 / 0.7);
			const gravityPerStep = (2 * (verticalSlackPx - landCenterY)) / 182;
			const startX = -shotWindow.w - 20;
			const arcStartY = verticalSlackPx - (gravityPerStep * arcSteps * (arcSteps - 1)) / 2;
			const arcSpeedX = (restX - startX) / (arcSteps + 7.8);
			activeShot.shotWindow = shotWindow;
			activeShot.stay = arcSteps + 13;
			activeShot.stamped = -1;
			activeShot.moving = [];
			activeShot.path = (stepIndex) => {
				if (stepIndex <= arcSteps)
					return [
						startX + arcSpeedX * stepIndex,
						arcStartY + (gravityPerStep * stepIndex * (stepIndex - 1)) / 2
					];
				const stepsPastArc = stepIndex - arcSteps;
				return [
					startX + arcSpeedX * arcSteps + 0.6 * arcSpeedX * stepsPastArc,
					verticalSlackPx -
						(stepsPastArc * gravityPerStep * 13 -
							(gravityPerStep * stepsPastArc * (stepsPastArc - 1)) / 2)
				];
			};
			clearAll(trailCtx, trailCanvas);
			return true;
		};

		const pauseClip = (departingShot: ActiveShot | null) => {
			const clip = departingShot?.shot.clip;
			if (!clip || !departingShot) return;
			clip.pause();
			clip.currentTime = 0;
			departingShot.playing = false;
			departingShot.showing = false;
		};

		/** Stamp trail frames up to a step; start the live clip at the rest step. */
		const stampUpTo = (upToStep: number) => {
			if (!activeShot) return;
			const currentShot = activeShot;
			for (; currentShot.stamped < upToStep;) {
				currentShot.stamped += 1;
				drawAt(trailCtx, currentShot.shotWindow, currentShot.path(currentShot.stamped));
				if (currentShot.stamped !== currentShot.stay) continue;
				const clip = currentShot.shot.clip;
				if (reducedMotion || !clip || currentShot.playing) return;
				currentShot.playing = true;
				clip.play().catch(() => {
					if (activeShot === currentShot) currentShot.playing = false;
				});
				const drawLiveFrame = () => {
					if (!currentShot.playing || activeShot !== currentShot || engineDisposed) return;
					const liveCanvas = currentShot.shotWindow.live;
					if (liveCanvas) {
						const liveCtx = liveCanvas.getContext('2d') as CanvasRenderingContext2D;
						liveCtx.imageSmoothingQuality = 'high';
						if (currentShot.shot.crop)
							liveCtx.drawImage(
								clip,
								...currentShot.shot.crop,
								0,
								0,
								liveCanvas.width,
								liveCanvas.height
							);
					}
					currentShot.showing = true;
					if (!frameId) schedule();
					waitForVideoFrame();
				};
				const waitForVideoFrame = () => {
					const clipWithFrameCallback = clip as HTMLVideoElement & {
						requestVideoFrameCallback?: (callback: () => void) => void;
					};
					if (clipWithFrameCallback.requestVideoFrameCallback)
						clipWithFrameCallback.requestVideoFrameCallback(drawLiveFrame);
					else
						requestAnimationFrame(() =>
							clip.readyState >= 2 && !clip.paused ? drawLiveFrame() : waitForVideoFrame()
						);
				};
				waitForVideoFrame();
			}
		};

		/** Send the active shot falling and remember its stamped trail steps. */
		const depart = () => {
			if (!activeShot) return;
			const departingShot = activeShot;
			if (departingShot.phase === 'fly' || departingShot.phase === 'rest') {
				let snapshotWindow: ShotWindow | null = null;
				if (departingShot.showing && departingShot.shotWindow.live) {
					const snapshotCanvas = makeCanvas(
						departingShot.shotWindow.bitmap.width,
						departingShot.shotWindow.bitmap.height
					);
					const snapshotCtx = snapshotCanvas.getContext('2d') as CanvasRenderingContext2D;
					snapshotCtx.drawImage(departingShot.shotWindow.bitmap, 0, 0);
					drawLive(snapshotCtx, departingShot.shotWindow, 0, 0);
					snapshotWindow = { ...departingShot.shotWindow, bitmap: snapshotCanvas };
				}
				const visibleSteps: number[] = [];
				for (let stepIndex = 0; stepIndex <= departingShot.stamped; stepIndex++)
					if (visible(departingShot.shotWindow, departingShot.path(stepIndex)))
						visibleSteps.push(stepIndex);
				for (const stepIndex of departingShot.moving)
					if (visible(departingShot.shotWindow, departingShot.path(stepIndex)))
						visibleSteps.push(stepIndex);
				if (visibleSteps.length)
					departedShots.push({
						shotWindow: departingShot.shotWindow,
						snapshotWindow,
						stay: departingShot.stay,
						path: departingShot.path,
						stepIndices: visibleSteps,
						t0: performance.now()
					});
				while (departedShots.length > 16) departedShots.shift();
			}
			pauseClip(departingShot);
			activeShot = null;
		};

		/** Advance the flying shot; returns true while more frames are needed. */
		const advanceActiveFlight = (timestamp: number): boolean => {
			if (!activeShot || activeShot.phase !== 'fly') return false;
			const flightStep = Math.max(0, (timestamp - activeShot.t0) / 30);
			const wholeStep = Math.floor(flightStep);
			stampUpTo(Math.min(wholeStep, activeShot.stay));
			const movingSteps: number[] = [];
			if (flightStep > activeShot.stay) {
				for (
					let stepIndex = Math.max(activeShot.stay + 1, wholeStep - 6 + 2);
					stepIndex <= wholeStep;
					stepIndex++
				)
					movingSteps.push(stepIndex);
			}
			movingSteps.push(flightStep);
			const flightFinished =
				flightStep > activeShot.stay &&
				movingSteps.every((step) => activeShot && activeShot.path(step)[1] >= cssHeight);
			if (flightFinished) {
				activeShot.phase = 'rest';
				activeShot.moving = [];
				return false;
			}
			activeShot.moving = movingSteps;
			return true;
		};

		/** Advance departed shots along their paths; collect still-visible windows. */
		const collectFallingWindows = (timestamp: number): [ShotWindow, [number, number]][][] => {
			const fallingWindows: [ShotWindow, [number, number]][][] = [];
			departedShots = departedShots.filter((departedShot) => {
				const elapsedSteps = 1.5 * Math.max(0, (timestamp - departedShot.t0) / 30);
				const items = departedShot.stepIndices.map(
					(stepIndex) =>
						[
							departedShot.snapshotWindow && stepIndex === departedShot.stay
								? departedShot.snapshotWindow
								: departedShot.shotWindow,
							departedShot.path(stepIndex + elapsedSteps)
						] as [ShotWindow, [number, number]]
				);
				if (items.every(([, [, posY]]) => posY >= cssHeight)) return false;
				fallingWindows.push(items);
				return true;
			});
			return fallingWindows;
		};

		const render = (timestamp: number) => {
			frameId = 0;
			const flightActive = advanceActiveFlight(timestamp);
			const fallingWindows = collectFallingWindows(timestamp);
			const needsRender = flightActive || fallingWindows.length > 0;
			clearAll(mainCtx, canvas);
			if (activeShot && activeShot.phase !== 'wait') {
				mainCtx.drawImage(trailCanvas, 0, 0);
				if (activeShot.showing) {
					const [restX, restY] = activeShot.path(activeShot.stay);
					drawLive(mainCtx, activeShot.shotWindow, restX, restY);
				}
				for (const stepIndex of activeShot.moving)
					drawAt(mainCtx, activeShot.shotWindow, activeShot.path(stepIndex));
			}
			for (const items of fallingWindows)
				for (const [shotWindow, pos] of items) drawAt(mainCtx, shotWindow, pos);
			if (needsRender) schedule();
		};

		const startFlight = () => {
			if (!activeShot) return;
			if (!makePath()) {
				activeShot = null;
				schedule();
				return;
			}
			if (reducedMotion) {
				stampUpTo(activeShot.stay);
				activeShot.phase = 'rest';
			} else {
				activeShot.phase = 'fly';
				activeShot.t0 = performance.now();
			}
			schedule();
		};

		const finishLoad = (shot: LoadedShot, image: CanvasImageSource, crop: ImageCrop) => {
			shot.image = image;
			shot.crop = crop;
			shot.aspect = crop[2] / crop[3];
			shot.ready = true;
			if (activeShot?.shot === shot && activeShot.phase === 'wait') startFlight();
			else if (engineEnabled) buildWin(shot);
		};

		const loadImage = (shot: LoadedShot) => {
			const img = new Image();
			img.decoding = 'async';
			img.src = shot.src;
			img
				.decode()
				.then(() => {
					if (engineDisposed || shot.ready) return;
					finishLoad(shot, img, [
						0.02 * img.naturalWidth,
						0.02 * img.naturalHeight,
						0.96 * img.naturalWidth,
						0.96 * img.naturalHeight
					]);
				})
				.catch(() => {});
		};

		const loadShot = (shot: LoadedShot) => {
			if (shot.asked) return;
			shot.asked = true;
			if (!shot.video) return loadImage(shot);
			const video = document.createElement('video');
			shot.videoElement = video;
			video.muted = true;
			video.playsInline = true;
			video.loop = true;
			video.preload = 'auto';
			let loadSettled = false;
			const fallback = () => {
				if (loadSettled) return;
				loadSettled = true;
				window.clearTimeout(fallbackTimerId);
				if (!engineDisposed) loadImage(shot);
			};
			const fallbackTimerId = window.setTimeout(fallback, 6000);
			video.addEventListener(
				'error',
				() => {
					loadSettled = true;
					window.clearTimeout(fallbackTimerId);
					video.remove();
					if (!engineDisposed) loadImage(shot);
				},
				{ once: true }
			);
			video.addEventListener(
				'loadeddata',
				() => {
					if (loadSettled || engineDisposed) return;
					if (!video.videoWidth || !video.videoHeight) return fallback();
					loadSettled = true;
					window.clearTimeout(fallbackTimerId);
					const posterCanvas = makeCanvas(video.videoWidth, video.videoHeight);
					(posterCanvas.getContext('2d') as CanvasRenderingContext2D).drawImage(
						video,
						0,
						0,
						video.videoWidth,
						video.videoHeight
					);
					shot.clip = video;
					finishLoad(shot, posterCanvas, [0, 0, video.videoWidth, video.videoHeight]);
				},
				{ once: true }
			);
			video.src = shot.video;
		};

		const showShot = (index: number, text: () => DOMRect) => {
			if (!engineEnabled) return;
			const shot = shotStates[index];
			if (!shot || engineDisposed) return;
			loadShot(shot);
			if (activeShot?.shot === shot) {
				activeShot.text = text;
				return;
			}
			if (reducedMotion) activeShot = null;
			else depart();
			activeShot = {
				shot,
				text,
				phase: 'wait',
				t0: 0,
				stay: 0,
				stamped: -1,
				moving: [],
				path: () => [0, 0],
				shotWindow: shot.shotWindow as ShotWindow,
				showing: false,
				playing: false
			};
			if (shot.ready) startFlight();
			else schedule();
		};

		const hideShot = () => {
			if (!activeShot) return;
			if (reducedMotion) activeShot = null;
			else depart();
			schedule();
		};

		const resize = () => {
			pixelRatio = Math.min(2, window.devicePixelRatio || 1);
			cssWidth = canvas.clientWidth;
			cssHeight = canvas.clientHeight;
			canvas.width = trailCanvas.width = Math.max(1, Math.round(cssWidth * pixelRatio));
			canvas.height = trailCanvas.height = Math.max(1, Math.round(cssHeight * pixelRatio));
			clearAll(mainCtx, canvas);
			clearAll(trailCtx, trailCanvas);
			departedShots = [];
			if (activeShot && activeShot.phase !== 'wait') {
				if (makePath()) {
					stampUpTo(activeShot.stay);
					activeShot.phase = 'rest';
				} else {
					pauseClip(activeShot);
					activeShot = null;
				}
			}
			schedule();
		};

		const destroy = () => {
			engineDisposed = true;
			cancelAnimationFrame(frameId);
			frameId = 0;
			pauseClip(activeShot);
			activeShot = null;
			departedShots = [];
			clearAll(mainCtx, canvas);
			clearAll(trailCtx, trailCanvas);
			for (const shot of shotStates) {
				if (shot.videoElement) {
					shot.videoElement.pause();
					shot.videoElement.removeAttribute('src');
					shot.videoElement.load();
				}
			}
		};

		const ensure = () => {
			if (engineEnabled || !hoverMediaQuery.matches) return;
			engineEnabled = true;
			engineDisposed = false;
			resize();
			preloadTimerId = window.setTimeout(() => shotStates.forEach(loadShot), 1500);
		};
		const teardown = () => {
			window.clearTimeout(preloadTimerId);
			engineEnabled = false;
			destroy();
			engineDisposed = false;
		};
		const onHoverQueryChange = () => (hoverMediaQuery.matches ? ensure() : teardown());

		const shotFromEvent = (event: Event) =>
			(event.target as Element | null)?.closest?.('[data-shot]') ?? null;
		const onOver = (event: PointerEvent) => {
			const shotEl = shotFromEvent(event);
			if (shotEl && shotEl !== currentShotEl && event.pointerType !== 'touch') {
				currentShotEl = shotEl;
				ensure();
				const listEl = shotEl.closest('ul') ?? shotEl;
				showShot(Number((shotEl as HTMLElement).dataset.shot), () =>
					listEl.getBoundingClientRect()
				);
			}
		};
		const onOut = (event: Event) => {
			const shotEl = shotFromEvent(event);
			if (!shotEl) return;
			const related = (event as FocusEvent).relatedTarget as Node | null;
			if (shotEl === currentShotEl && !(related && shotEl.contains(related))) {
				currentShotEl = null;
				hideShot();
			}
		};
		const onFocusIn = (event: FocusEvent) => {
			const shotEl = shotFromEvent(event);
			if (shotEl && (event.target as Element).matches(':focus-visible')) {
				currentShotEl = shotEl;
				ensure();
				const listEl = shotEl.closest('ul') ?? shotEl;
				showShot(Number((shotEl as HTMLElement).dataset.shot), () =>
					listEl.getBoundingClientRect()
				);
			}
		};

		const resizeObserver = new ResizeObserver(() => {
			if (engineEnabled) resize();
		});
		resizeObserver.observe(canvas);
		hoverMediaQuery.addEventListener('change', onHoverQueryChange);
		document.addEventListener('pointerover', onOver);
		document.addEventListener('pointerout', onOut);
		document.addEventListener('focusin', onFocusIn);
		document.addEventListener('focusout', onOut);
		ensure();
		return () => {
			resizeObserver.disconnect();
			hoverMediaQuery.removeEventListener('change', onHoverQueryChange);
			document.removeEventListener('pointerover', onOver);
			document.removeEventListener('pointerout', onOut);
			document.removeEventListener('focusin', onFocusIn);
			document.removeEventListener('focusout', onOut);
			window.clearTimeout(preloadTimerId);
			engineEnabled = false;
			destroy();
		};
	};
}
