import type { Attachment } from 'svelte/attachments';
import { SvelteSet } from 'svelte/reactivity';

/**
 * Attach the custom text-selection rendering to a container element.
 * Draws highlight bands and edge handles over the selected glitch letters
 * inside the container's parent column. Handles are created in `getHandles`.
 */
export function selectionEngine(
	getHandles: () => HTMLDivElement | null
): Attachment<HTMLDivElement> {
	return (bandsEl) => {
		const bandsContainer = bandsEl;
		const handlesContainer = getHandles();
		if (!bandsContainer || !handlesContainer) return;
		const column = bandsContainer.parentElement;
		if (!column || !window.matchMedia('(pointer: fine)').matches) return;
		column.dataset.selection = '';

		type Band = { top: number; bottom: number; left: number; right: number; mid: number };

		const bands: HTMLDivElement[] = [];
		const [startHandle, endHandle] = (['start', 'end'] as const).map((kind) => {
			const handleEl = document.createElement('div');
			handleEl.className = 'sel-handle sel-' + kind;
			handleEl.hidden = true;
			handlesContainer.append(handleEl);
			return handleEl;
		});
		const handles = [startHandle, endHandle];
		// The letter spans are static after mount, so cache them once.
		const letterSpans = [...column.querySelectorAll('.word > span')];
		let selectedLetters = new SvelteSet<Element>();
		let scheduledFrame = 0;

		/** Letters whose single text node is (partially) inside the selection range. */
		const collectSelectedLetters = (range: Range | null): Element[] => {
			const letters: Element[] = [];
			if (!range || !range.intersectsNode(column)) return letters;
			for (const letterEl of letterSpans) {
				const textNode = letterEl.firstChild as Text | null;
				if (!textNode) continue;
				if (range.comparePoint(textNode, textNode.length) < 0) continue;
				if (range.comparePoint(textNode, 0) > 0) continue;
				if (range.startContainer === textNode && range.startOffset >= textNode.length) continue;
				if (range.endContainer === textNode && range.endOffset <= 0) continue;
				letters.push(letterEl);
			}
			return letters;
		};

		/** Merge letter rects into one band per visual line, relative to the column. */
		const mergeLetterBands = (letters: Element[]): Band[] => {
			const columnRect = column.getBoundingClientRect();
			const merged: Band[] = [];
			let currentBand: Band | null = null;
			for (const letterEl of letters) {
				const rect = letterEl.getBoundingClientRect();
				if (!rect.width) continue;
				const top = rect.top - columnRect.top;
				const bottom = rect.bottom - columnRect.top;
				const left = rect.left - columnRect.left;
				const right = rect.right - columnRect.left;
				const mid = (top + bottom) / 2;
				if (
					currentBand &&
					Math.abs(mid - currentBand.mid) < (bottom - top) / 2 &&
					left - currentBand.right < 14
				) {
					currentBand.right = Math.max(currentBand.right, right);
					currentBand.top = Math.min(currentBand.top, top);
					currentBand.bottom = Math.max(currentBand.bottom, bottom);
				} else {
					currentBand = { top, bottom, left, right, mid };
					merged.push(currentBand);
				}
			}
			return merged;
		};

		/** Show one reused band element per merged line, hide the leftovers. */
		const syncBandElements = (merged: Band[]) => {
			merged.forEach((band, bandIndex) => {
				let bandEl = bands[bandIndex];
				if (!bandEl) {
					bandEl = document.createElement('div');
					bandEl.className = 'sel-band';
					bandEl.hidden = true;
					bandsContainer.append(bandEl);
					bands[bandIndex] = bandEl;
				}
				bandEl.style.translate = band.left + 'px ' + (band.top - 2) + 'px';
				bandEl.style.width = band.right - band.left + 'px';
				bandEl.style.height = band.bottom - band.top + 4 + 'px';
				bandEl.hidden = false;
			});
			for (let bandIndex = merged.length; bandIndex < bands.length; bandIndex++)
				bands[bandIndex].hidden = true;
		};

		/** Place the start handle on the first band and the end handle on the last. */
		const syncHandles = (merged: Band[]) => {
			const firstBand = merged[0];
			const lastBand = merged[merged.length - 1];
			(
				[
					[handles[0], firstBand, firstBand?.left],
					[handles[1], lastBand, lastBand?.right]
				] as [HTMLDivElement, Band | undefined, number | undefined][]
			).forEach(([handleEl, band, edgeX]) => {
				if (!band) {
					handleEl.hidden = true;
					return;
				}
				handleEl.style.translate = edgeX + 'px ' + (band.top - 2) + 'px';
				handleEl.style.height = band.bottom - band.top + 4 + 'px';
				handleEl.hidden = false;
			});
		};

		const update = () => {
			scheduledFrame = 0;
			const selection = window.getSelection();
			const range =
				selection && selection.rangeCount && !selection.isCollapsed
					? selection.getRangeAt(0)
					: null;
			const letters = collectSelectedLetters(range);
			const merged = mergeLetterBands(letters);

			// Stagger the flash animation over letters selected for the first time.
			const currentSelection = new SvelteSet<Element>(letters);
			const freshLetters = letters.filter((letterEl) => !selectedLetters.has(letterEl));
			const staggerStepMs = freshLetters.length ? Math.min(12, 320 / freshLetters.length) : 0;
			freshLetters.forEach((letterEl, freshIndex) => {
				(letterEl as HTMLElement).style.setProperty(
					'--s',
					Math.round(freshIndex * staggerStepMs) + 'ms'
				);
				letterEl.setAttribute('data-sel', '');
			});
			for (const letterEl of selectedLetters)
				if (!currentSelection.has(letterEl)) letterEl.removeAttribute('data-sel');
			selectedLetters = currentSelection;

			syncBandElements(merged);
			syncHandles(merged);
		};

		const schedule = () => {
			if (!scheduledFrame) scheduledFrame = requestAnimationFrame(update);
		};
		document.addEventListener('selectionchange', schedule);
		window.addEventListener('resize', schedule);
		return () => {
			document.removeEventListener('selectionchange', schedule);
			window.removeEventListener('resize', schedule);
			cancelAnimationFrame(scheduledFrame);
			for (const letterEl of selectedLetters) letterEl.removeAttribute('data-sel');
			delete column.dataset.selection;
			bandsContainer.replaceChildren();
			handlesContainer.replaceChildren();
		};
	};
}
