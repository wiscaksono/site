import type { Attachment } from 'svelte/attachments';

/** Approximate an ellipse as four cubic Bezier segments (SVG path data). */
const ellipsePath = (centerX: number, centerY: number, radiusX: number, radiusY: number) => {
	const kappa = 0.5522847498307936;
	return [
		'M ' + (centerX - radiusX) + ' ' + centerY,
		'C ' +
			(centerX - radiusX) +
			' ' +
			(centerY - radiusY * kappa) +
			' ' +
			(centerX - radiusX * kappa) +
			' ' +
			(centerY - radiusY) +
			' ' +
			centerX +
			' ' +
			(centerY - radiusY),
		'C ' +
			(centerX + radiusX * kappa) +
			' ' +
			(centerY - radiusY) +
			' ' +
			(centerX + radiusX) +
			' ' +
			(centerY - radiusY * kappa) +
			' ' +
			(centerX + radiusX) +
			' ' +
			centerY,
		'C ' +
			(centerX + radiusX) +
			' ' +
			(centerY + radiusY * kappa) +
			' ' +
			(centerX + radiusX * kappa) +
			' ' +
			(centerY + radiusY) +
			' ' +
			centerX +
			' ' +
			(centerY + radiusY),
		'C ' +
			(centerX - radiusX * kappa) +
			' ' +
			(centerY + radiusY) +
			' ' +
			(centerX - radiusX) +
			' ' +
			(centerY + radiusY * kappa) +
			' ' +
			(centerX - radiusX) +
			' ' +
			centerY +
			' Z'
	].join(' ');
};

/**
 * Disc outline (SVG path data) with three shallow rim notches.
 * Sample points leave gaps at the notch centres; each gap gets a fixed
 * 2%-deep profile, then a Catmull-Rom spline smooths the closed outline.
 */
const dentedCirclePath = (radius: number) => {
	const notchCenters = [-1.0, 2.7, 4.083];
	const profile: [number, number][] = [];
	for (let sampleIndex = 0; sampleIndex < 16; sampleIndex++) {
		const angle = -Math.PI / 2 + (sampleIndex * Math.PI) / 8;
		if (notchCenters.some((center) => Math.abs(angle - center) < 0.17)) continue;
		profile.push([angle, 1]);
	}
	for (const center of notchCenters) {
		profile.push(
			[center - 0.16, 0.995],
			[center - 0.08, 0.98],
			[center, 0.98],
			[center + 0.08, 0.98],
			[center + 0.16, 0.995]
		);
	}
	profile.sort((a, b) => a[0] - b[0]);
	const outlinePoints = profile.map(
		([angle, scale]) =>
			[100 + radius * scale * Math.cos(angle), 100 + radius * scale * Math.sin(angle)] as [
				number,
				number
			]
	);
	const pointCount = outlinePoints.length;
	let pathData = 'M ' + outlinePoints[0][0] + ' ' + outlinePoints[0][1];
	for (let pointIndex = 0; pointIndex < pointCount; pointIndex++) {
		const prevPoint = outlinePoints[(pointIndex + pointCount - 1) % pointCount];
		const currPoint = outlinePoints[pointIndex];
		const nextPoint = outlinePoints[(pointIndex + 1) % pointCount];
		const next2Point = outlinePoints[(pointIndex + 2) % pointCount];
		const control1: [number, number] = [
			currPoint[0] + (nextPoint[0] - prevPoint[0]) / 6,
			currPoint[1] + (nextPoint[1] - prevPoint[1]) / 6
		];
		const control2: [number, number] = [
			nextPoint[0] - (next2Point[0] - currPoint[0]) / 6,
			nextPoint[1] - (next2Point[1] - currPoint[1]) / 6
		];
		pathData +=
			' C ' +
			control1[0] +
			' ' +
			control1[1] +
			' ' +
			control2[0] +
			' ' +
			control2[1] +
			' ' +
			nextPoint[0] +
			' ' +
			nextPoint[1];
	}
	return pathData + ' Z';
};

const DISC_BLACK = dentedCirclePath(96);
const DISC_YELLOW = dentedCirclePath(88);
const EYE_LEFT = ellipsePath(71, 82, 9, 15);
const EYE_RIGHT = ellipsePath(129, 82, 9, 15);
const SMILE =
	'M 48 102 C 70 142 88 158 100 160 C 112 158 130 142 152 102 C 150 96 146 97 143 100 C 124 138 112 148 100 148 C 88 148 76 138 57 100 C 54 97 50 96 48 102 Z';

const vertSrc = `
attribute vec3 aPos;
attribute vec3 aNor;
attribute float aTh;
uniform mat4 uMV;
uniform mat4 uP;
uniform mat3 uN;
uniform float uHalf;
uniform vec2 uShift;
varying vec3 vPos;
varying vec3 vNor;
varying vec2 vMisc;
varying vec3 vONor;
varying vec2 vObj;
// Transform to view space and pass varyings to the fragment shader.
void main() {
  vec4 mvPos = uMV * vec4(aPos, 1.0);
  vPos = mvPos.xyz;
  vNor = uN * aNor;
  vONor = aNor;
  vObj = aPos.xy;
  vMisc = vec2(aTh, aPos.z / uHalf);
  gl_Position = uP * mvPos;
  gl_Position.xy += uShift * gl_Position.w;
}`;
const fragSrc = `
precision highp float;
varying vec3 vPos;
varying vec3 vNor;
varying vec2 vMisc;
varying vec3 vONor;
varying vec2 vObj;
uniform vec3 uFace;
uniform vec3 uDeep;
uniform vec3 uPale;
uniform vec3 uKey;
uniform vec4 uTune;
uniform vec4 uTune2;
uniform float uLift;
uniform float uGlitch;
uniform float uBeat;
uniform float uTurn;
uniform vec2 uSize;
uniform vec4 uFill;
uniform mat3 uN;
// --- Color space and procedural noise helpers ---
vec3 toSrgb(vec3 colorIn) {
  colorIn = clamp(colorIn, 0.0, 1.0);
  return mix(colorIn * 12.92, 1.055 * pow(colorIn, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, colorIn));
}
float hash(float value) {
  return fract(sin(value * 12.9898 + 78.233) * 43758.5453);
}
// --- Chrome spectrum used by the spin glitch ---
vec3 chrome(float phase) {
  phase = abs(fract(phase * 0.5) * 2.0 - 1.0) * 6.0;
  vec3 color = mix(vec3(0.003, 0.002, 0.06), vec3(0.016, 0.01, 1.0), clamp(phase, 0.0, 1.0));
  color = mix(color, vec3(0.34, 0.025, 1.0), clamp(phase - 1.0, 0.0, 1.0));
  color = mix(color, vec3(1.0, 0.028, 0.51), clamp(phase - 2.0, 0.0, 1.0));
  color = mix(color, vec3(1.0, 0.144, 0.011), clamp(phase - 3.0, 0.0, 1.0));
  color = mix(color, vec3(1.0, 0.658, 0.017), clamp(phase - 4.0, 0.0, 1.0));
  return mix(color, vec3(1.0, 0.98, 0.86), clamp(phase - 5.0, 0.0, 1.0));
}
// --- Value noise feeding the orange-peel grain ---
float hash21(vec2 point) {
  return fract(sin(dot(point, vec2(127.1, 311.7))) * 43758.5453);
}
float vnoise(vec2 point) {
  vec2 cell = floor(point);
  vec2 fraction = fract(point);
  vec2 smooth = fraction * fraction * (3.0 - 2.0 * fraction);
  return mix(mix(hash21(cell), hash21(cell + vec2(1.0, 0.0)), smooth.x), mix(hash21(cell + vec2(0.0, 1.0)), hash21(cell + vec2(1.0, 1.0)), smooth.x), smooth.y);
}
float fbm(vec2 point) {
  return vnoise(point) * 0.65 + vnoise(point * 2.7) * 0.35;
}
// --- Shallow stamped dents on the enamel surface ---
vec2 dentGrad(vec2 point, vec2 center, float radius) {
  vec2 delta = point - center;
  float dist = length(delta);
  float falloff = exp(-(dist * dist) / (radius * radius));
  float strength = falloff * (2.0 * dist / (radius * radius)) * 0.05;
  if (dist <= 0.0001) return vec2(0.0);
  return (delta / dist) * strength;
}
void main() {
  if (uFill.w > 0.5) {
    gl_FragColor = vec4(uFill.rgb, 1.0);
    return;
  }
  // Orange-peel grain perturbs the object-space normal.
  float grainA = fbm(vObj * 55.0);
  float grainB = fbm(vObj * 55.0 + vec2(19.19));
  vec3 objectNormal = normalize(vONor + vec3(grainA - 0.5, grainB - 0.5, 0.0) * 0.3);
  // Stamped dents add small normal slopes.
  vec2 dentGradient = dentGrad(vObj, vec2(-0.52, 0.42), 0.09) + dentGrad(vObj, vec2(0.48, 0.52), 0.07) + dentGrad(vObj, vec2(-0.62, -0.05), 0.06) + dentGrad(vObj, vec2(0.05, 0.62), 0.075) + dentGrad(vObj, vec2(0.58, 0.05), 0.055);
  objectNormal = normalize(objectNormal - vec3(dentGradient, 0.0));
  vec3 worldNormal = normalize(uN * objectNormal);
  vec3 viewDir = normalize(-vPos);
  // Key-light diffuse ramp plus pale reflection.
  vec3 color = mix(uDeep, uFace, smoothstep(uTune.x, uTune.y, dot(worldNormal, uKey) + uLift * vMisc.y));
  vec3 reflectDir = reflect(-viewDir, worldNormal);
  color = mix(color, uPale, smoothstep(uTune2.x, uTune2.y, -reflectDir.y) * uTune.z);
  color *= 0.99 + 0.02 * grainA;
  vec3 halfDir = normalize(viewDir + uKey);
  // Specular highlight and Fresnel gloss.
  float specular = pow(max(dot(worldNormal, halfDir), 0.0), 18.0) * 0.3;
  float fresnelFactor = pow(1.0 - max(dot(worldNormal, viewDir), 0.0), 3.0) * 0.15;
  color += uPale * (specular + fresnelFactor);
  // Subtle screen-space brightness gradient.
	vec2 screenUv = gl_FragCoord.xy / uSize;
	float screenGain = clamp(0.72 + (1.0 - screenUv.x) * 0.3 + screenUv.y * 0.3, 0.72, 1.3);
	color *= screenGain;
  // Chrome channel-split glitch while spinning fast.
  if (uGlitch > 0.0) {
    vec2 uv = gl_FragCoord.xy / uSize;
    float band = floor(uv.y * (10.0 + floor(hash(uBeat) * 30.0)));
    float bandHash = hash(band + uBeat * 7.31);
    float glitchHit = step(1.0 - uGlitch * 0.7, bandHash);
    float glitchCoord = uv.x * 0.8 - uv.y * 0.5 + worldNormal.x * 0.45 + worldNormal.y * 0.35 + vMisc.y * 0.25 - uTurn * 0.2 + glitchHit * (bandHash - 0.5);
    float chromeSteps = mix(40.0, 5.0, glitchHit);
    float channelSwap = step(bandHash, uGlitch * 0.15);
    color = mix(color, color.brg, channelSwap);
    color = mix(color, chrome(floor(glitchCoord * chromeSteps) / chromeSteps), max(glitchHit, smoothstep(0.45, 0.95, uGlitch) * (1.0 - channelSwap)));
  }
  // Rim glow near the bevel edge (vMisc.x is the bevel angle).
  float rimDistance = (vMisc.x - uTune2.z) / uTune2.w;
  color += vec3(exp(-rimDistance * rimDistance) * uTune.w);
  gl_FragColor = vec4(toSrgb(color), 1.0);
}`;

const pinConfig = {
	tilt: [-18.79, 16.39],
	depth: 0.2,
	bevel: [0.035, 0.011] as [number, number],
	distance: 11,
	face: '#ffb900',
	deep: '#f59e0b',
	pale: '#fffbe8',
	keyRamp: [0.025, 0.83],
	lift: 0.07,
	paleness: 0.8,
	floor: [0.5, 0.58],
	rim: 0.07,
	rimAt: 0.47,
	rimWidth: 0.09
};
const toLinear = (hex: string) =>
	[1, 3, 5].map((offset) => {
		const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255;
		return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
	});
const hashJs = (value: number) => {
	const scaled = 43758.5453 * Math.sin(12.9898 * value + 78.233);
	return scaled - Math.floor(scaled);
};
const channelMasks: [boolean, boolean, boolean][] = [
	[true, false, false],
	[false, true, false],
	[false, false, true]
];
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
/** Frame-rate independent blend factor: 1 - exp(-dt / tau). */
const expK = (deltaSeconds: number, tau: number) => 1 - Math.exp(-deltaSeconds / tau);

/** Options for the smiley pin WebGL engine. */
export type SmileyOptions = {
	/** Circular hit overlay element (drag target), or null before mount. */
	getOverlay: () => HTMLElement | null;
	/** Flat SVG fallback element shown when WebGL is unavailable. */
	getFlat: () => HTMLElement | null;
	/** Object-space frame [left, right, top, bottom] mapped to the canvas. */
	frame: number[];
	/** Seconds per revolution at base speed. */
	turn: number;
	/** Live key-light direction; read every frame while drawing. */
	getLightKey: () => [number, number, number];
};

/**
 * Attach the volumetric smiley enamel pin renderer to a canvas.
 * Auto-spins slowly, supports drag-to-spin, and glitches chrome-style
 * while spinning fast. Falls back to the flat SVG when WebGL fails.
 */
export function smileyEngine({
	getOverlay,
	getFlat,
	frame,
	turn,
	getLightKey
}: SmileyOptions): Attachment<HTMLCanvasElement> {
	return (canvasEl) => {
		const canvas = canvasEl;
		const overlay = getOverlay();
		const flat = getFlat();
		if (!overlay || !flat) return;
		const fallback = () => {
			canvas.style.opacity = '0';
			overlay.hidden = true;
			flat.hidden = false;
		};

		const compile = (gl: WebGLRenderingContext, type: number, source: string) => {
			const shader = gl.createShader(type);
			if (!shader) throw new Error('shader creation failed');
			gl.shaderSource(shader, source);
			gl.compileShader(shader);
			if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
				throw new Error(gl.getShaderInfoLog(shader) ?? '');
			return shader;
		};

		const createGL = () => {
			const gl =
				canvas.getContext('webgl2', {
					alpha: true,
					antialias: true,
					premultipliedAlpha: true
				}) ||
				canvas.getContext('webgl', {
					alpha: true,
					antialias: true,
					premultipliedAlpha: true
				});
			if (!gl) {
				console.warn('[SmileyPin] WebGL context unavailable, using flat fallback');
				return null;
			}
			const program = gl.createProgram();
			const shaders: WebGLShader[] = [];
			try {
				for (const shader of [
					compile(gl, gl.VERTEX_SHADER, vertSrc),
					compile(gl, gl.FRAGMENT_SHADER, fragSrc)
				]) {
					gl.attachShader(program, shader);
					shaders.push(shader);
				}
				gl.linkProgram(program);
				if (!gl.getProgramParameter(program, gl.LINK_STATUS))
					throw new Error(gl.getProgramInfoLog(program) ?? '');
			} catch (error) {
				console.warn('[SmileyPin] shader failed, using flat fallback', error);
				for (const shader of shaders) gl.deleteShader(shader);
				return null;
			}
			for (const shader of shaders) gl.deleteShader(shader);
			gl.useProgram(program);

			type Mesh = {
				vertexBuffer: WebGLBuffer;
				indexBuffer: WebGLBuffer;
				count: number;
				black: boolean;
				pale: number[];
			};
			const buildGeometry = (
				path: string,
				depth: number,
				bevel: [number, number],
				zOff = 0,
				domeH = 0,
				centerPath: [number, number] = [100, 100],
				follow?: [number, number],
				smileStrip = false,
				fanBack = false
			) => {
				// Parse the SVG path data into cubic segments.
				const pathNumbers = path.match(/-?\d*\.?\d+/g)?.map(Number) ?? [];
				/** One sampled outline point: position, tangent, outward normal, miter offset. */
				type Pt = {
					pos: [number, number];
					tangent: [number, number];
					normal: [number, number];
					miter: [number, number];
				};
				const segments: number[][] = [];
				for (
					let numIndex = 2, currentX = pathNumbers[0], currentY = pathNumbers[1];
					numIndex + 5 < pathNumbers.length;
					numIndex += 6
				) {
					segments.push([
						currentX,
						currentY,
						pathNumbers[numIndex],
						pathNumbers[numIndex + 1],
						pathNumbers[numIndex + 2],
						pathNumbers[numIndex + 3],
						pathNumbers[numIndex + 4],
						pathNumbers[numIndex + 5]
					]);
					currentX = pathNumbers[numIndex + 4];
					currentY = pathNumbers[numIndex + 5];
				}
				// Sample each cubic segment into outline points with tangents.
				const points: Pt[] = [];
				for (const [x0, y0, cx1, cy1, cx2, cy2, x1, y1] of segments) {
					for (let stepIndex = 0; stepIndex <= 28; stepIndex++) {
						const blend = stepIndex / 28;
						const oneMinusBlend = 1 - blend;
						const x =
							oneMinusBlend ** 3 * x0 +
							3 * oneMinusBlend ** 2 * blend * cx1 +
							3 * oneMinusBlend * blend ** 2 * cx2 +
							blend ** 3 * x1;
						const y =
							oneMinusBlend ** 3 * y0 +
							3 * oneMinusBlend ** 2 * blend * cy1 +
							3 * oneMinusBlend * blend ** 2 * cy2 +
							blend ** 3 * y1;
						const tangentX =
							3 * oneMinusBlend ** 2 * (cx1 - x0) +
							6 * oneMinusBlend * blend * (cx2 - cx1) +
							3 * blend ** 2 * (x1 - cx2);
						const tangentY =
							3 * oneMinusBlend ** 2 * (cy1 - y0) +
							6 * oneMinusBlend * blend * (cy2 - cy1) +
							3 * blend ** 2 * (y1 - cy2);
						points.push({
							pos: [(x - 99.84) / 100, -(y - 100.04) / 100],
							tangent: [tangentX, -tangentY],
							normal: [0, 0],
							miter: [0, 0]
						});
					}
				}
				// Signed area fixes the outward normal direction.
				let area = 0;
				for (let pointIndex = 0; pointIndex < points.length; pointIndex++) {
					const currPos = points[pointIndex].pos;
					const nextPos = points[(pointIndex + 1) % points.length].pos;
					area += currPos[0] * nextPos[1] - nextPos[0] * currPos[1];
				}
				const sign = Math.sign(area);
				for (const point of points) {
					const len = Math.hypot(point.tangent[0], point.tangent[1]) || 1;
					point.normal = [(sign * point.tangent[1]) / len, (-sign * point.tangent[0]) / len];
					point.miter = [...point.normal];
				}
				// Average normals at segment joins for smooth miters.
				for (let segmentIndex = 0; segmentIndex < segments.length; segmentIndex++) {
					const leftPt = points[29 * segmentIndex + 28];
					const rightPt = points[((segmentIndex + 1) % segments.length) * 29];
					const normalDot =
						leftPt.normal[0] * rightPt.normal[0] + leftPt.normal[1] * rightPt.normal[1];
					if (normalDot > 0.985) {
						const len =
							Math.hypot(
								leftPt.normal[0] + rightPt.normal[0],
								leftPt.normal[1] + rightPt.normal[1]
							) || 1;
						leftPt.normal =
							rightPt.normal =
							leftPt.miter =
							rightPt.miter =
								[
									(leftPt.normal[0] + rightPt.normal[0]) / len,
									(leftPt.normal[1] + rightPt.normal[1]) / len
								];
					} else {
						leftPt.miter = rightPt.miter = [
							(leftPt.normal[0] + rightPt.normal[0]) / (1 + normalDot),
							(leftPt.normal[1] + rightPt.normal[1]) / (1 + normalDot)
						];
					}
				}
				const half = depth / 2;
				// Bevel profile rings run from the front (+z) to the back (-z).
				const rings: [number, number, number][] = [];
				for (let stepIndex = 0; stepIndex <= 12; stepIndex++) {
					const angle = ((stepIndex / 12) * Math.PI) / 2;
					rings.push([
						-bevel[0] * (1 - Math.sin(angle)),
						half - bevel[0] * (1 - Math.cos(angle)) + zOff,
						angle
					]);
				}
				for (let stepIndex = 0; stepIndex <= 12; stepIndex++) {
					const angle = Math.PI / 2 + (stepIndex / 12) * (Math.PI / 2);
					rings.push([
						-bevel[1] * (1 - Math.sin(angle)),
						-half + bevel[1] * (1 + Math.cos(angle)) + zOff,
						angle
					]);
				}
				const bevelCount = rings.length;
				const outline = points.length;
				const centroid: [number, number] = [
					(centerPath[0] - 99.84) / 100,
					-(centerPath[1] - 100.04) / 100
				];
				const domeLift = (x: number, y: number) =>
					follow ? follow[0] * Math.max(0, 1 - (x * x + y * y) / (follow[1] * follow[1])) : 0;
				const capScales = domeH > 0 ? [0.8, 0.6, 0.4, 0.2] : [];
				const totalVerts =
					(bevelCount + capScales.length) * outline + (domeH > 0 ? 1 : 0) + (fanBack ? 1 : 0);
				// Fill one vertex ring per bevel step.
				const vertsArr = new Float32Array(totalVerts * 7);
				let vertCursor = 0;
				for (const [offset, zValue, angleRad] of rings) {
					const sinAngle = Math.sin(angleRad);
					const cosAngle = Math.cos(angleRad);
					for (const point of points) {
						const posX = point.pos[0] + point.miter[0] * offset;
						const posY = point.pos[1] + point.miter[1] * offset;
						vertsArr.set(
							[
								posX,
								posY,
								zValue + domeLift(posX, posY),
								sinAngle * point.normal[0],
								sinAngle * point.normal[1],
								cosAngle,
								angleRad
							],
							vertCursor
						);
						vertCursor += 7;
					}
				}
				const ring0 = points.map(
					(point) =>
						[
							point.pos[0] + point.miter[0] * -bevel[0],
							point.pos[1] + point.miter[1] * -bevel[0]
						] as [number, number]
				);
				for (const scaleFactor of capScales) {
					for (const basePoint of ring0) {
						const relPoint: [number, number] = [
							basePoint[0] - centroid[0],
							basePoint[1] - centroid[1]
						];
						const radius0 = Math.hypot(relPoint[0], relPoint[1]) || 1;
						const posX = centroid[0] + relPoint[0] * scaleFactor;
						const posY = centroid[1] + relPoint[1] * scaleFactor;
						const posZ =
							half + zOff + domeH * (1 - scaleFactor * scaleFactor) + domeLift(posX, posY);
						const slope = (-2 * domeH * scaleFactor) / radius0;
						let normalX = (-slope * relPoint[0]) / radius0;
						let normalY = (-slope * relPoint[1]) / radius0;
						let normalZ = 1;
						const normalLength = Math.hypot(normalX, normalY, normalZ) || 1;
						normalX /= normalLength;
						normalY /= normalLength;
						normalZ /= normalLength;
						vertsArr.set([posX, posY, posZ, normalX, normalY, normalZ, 0], vertCursor);
						vertCursor += 7;
					}
				}
				if (domeH > 0) {
					vertsArr.set(
						[
							centroid[0],
							centroid[1],
							half + zOff + domeH + domeLift(centroid[0], centroid[1]),
							0,
							0,
							1,
							0
						],
						vertCursor
					);
				}
				if (fanBack) {
					const fanCenterIdx = (bevelCount + capScales.length) * outline + (domeH > 0 ? 1 : 0);
					vertsArr.set(
						[
							centroid[0],
							centroid[1],
							-half + zOff + domeLift(centroid[0], centroid[1]),
							0,
							0,
							-1,
							0
						],
						fanCenterIdx * 7
					);
				}
				// Index buffer: side walls, front face, then back face.
				const indices: number[] = [];
				const vertexIndex = (ring: number, pt: number) => ring * outline + pt;
				// Side walls between consecutive bevel rings.
				for (let pointIndex = 0; pointIndex < outline - 1; pointIndex++) {
					for (let ringIndex = 0; ringIndex < bevelCount - 1; ringIndex++) {
						indices.push(
							vertexIndex(ringIndex, pointIndex),
							vertexIndex(ringIndex, pointIndex + 1),
							vertexIndex(ringIndex + 1, pointIndex + 1)
						);
						indices.push(
							vertexIndex(ringIndex, pointIndex),
							vertexIndex(ringIndex + 1, pointIndex + 1),
							vertexIndex(ringIndex + 1, pointIndex)
						);
					}
				}
				// Drop coincident outline points before triangulating caps.
				const poly: [number, number][] = [];
				const polyMap: number[] = [];
				for (let pointIndex = 0; pointIndex < points.length; pointIndex++) {
					const currPos = points[pointIndex].pos;
					const prevPoint = poly[poly.length - 1];
					if (prevPoint && Math.hypot(currPos[0] - prevPoint[0], currPos[1] - prevPoint[1]) < 1e-7)
						continue;
					poly.push(currPos);
					polyMap.push(pointIndex);
				}
				if (
					poly.length > 1 &&
					Math.hypot(poly[0][0] - poly[poly.length - 1][0], poly[0][1] - poly[poly.length - 1][1]) <
						1e-7
				) {
					poly.pop();
					polyMap.pop();
				}
				// Earcut triangulation for the flat faces (skipped for convex fan backs).
				const triangulatePolygon = (polygon: [number, number][]): [number, number, number][] => {
					const crossProduct = (
						ptA: [number, number],
						ptB: [number, number],
						ptC: [number, number]
					) => (ptB[0] - ptA[0]) * (ptC[1] - ptA[1]) - (ptB[1] - ptA[1]) * (ptC[0] - ptA[0]);
					let signedArea = 0;
					for (let pointIndex = 0; pointIndex < polygon.length; pointIndex++) {
						const currPt = polygon[pointIndex];
						const nextPt = polygon[(pointIndex + 1) % polygon.length];
						signedArea += currPt[0] * nextPt[1] - nextPt[0] * currPt[1];
					}
					const triangles: [number, number, number][] = [];
					const remaining = polygon.map((_, pointIndex) => pointIndex);
					if (signedArea < 0) remaining.reverse();
					let guard = 0;
					while (remaining.length > 3 && guard++ < 20000) {
						let clipped = false;
						for (let remainingIndex = 0; remainingIndex < remaining.length; remainingIndex++) {
							const prevIdx = remaining[(remainingIndex + remaining.length - 1) % remaining.length];
							const currIdx = remaining[remainingIndex];
							const nextIdx = remaining[(remainingIndex + 1) % remaining.length];
							const prevPt = polygon[prevIdx];
							const currPt = polygon[currIdx];
							const nextPt = polygon[nextIdx];
							if (crossProduct(prevPt, currPt, nextPt) <= 1e-12) continue;
							let occupied = false;
							for (const otherIdx of remaining) {
								if (otherIdx === prevIdx || otherIdx === currIdx || otherIdx === nextIdx) continue;
								const otherPt = polygon[otherIdx];
								if (
									crossProduct(prevPt, currPt, otherPt) > 1e-9 &&
									crossProduct(currPt, nextPt, otherPt) > 1e-9 &&
									crossProduct(nextPt, prevPt, otherPt) > 1e-9
								) {
									occupied = true;
									break;
								}
							}
							if (occupied) continue;
							triangles.push([prevIdx, currIdx, nextIdx]);
							remaining.splice(remainingIndex, 1);
							clipped = true;
							break;
						}
						if (!clipped) break;
					}
					if (remaining.length === 3) triangles.push([remaining[0], remaining[1], remaining[2]]);
					else if (remaining.length > 3) {
						for (let triangleIndex = 1; triangleIndex < remaining.length - 1; triangleIndex++)
							triangles.push([
								remaining[0],
								remaining[triangleIndex],
								remaining[triangleIndex + 1]
							]);
					}
					if (!triangles.length && polygon.length >= 3) {
						for (let triangleIndex = 1; triangleIndex < polygon.length - 1; triangleIndex++)
							triangles.push([0, triangleIndex, triangleIndex + 1]);
					}
					return triangles;
				};
				const tris: [number, number, number][] =
					domeH === 0 || !fanBack ? triangulatePolygon(poly) : [];

				const lastRing = bevelCount - 1;
				// Front face: dome fan, smile strip, or earcut triangles.
				if (domeH > 0) {
					let prevRing = 0;
					for (let capIndex = 0; capIndex < capScales.length; capIndex++) {
						const currRing = bevelCount + capIndex;
						for (let pointIndex = 0; pointIndex < outline - 1; pointIndex++) {
							indices.push(
								vertexIndex(prevRing, pointIndex),
								vertexIndex(prevRing, pointIndex + 1),
								vertexIndex(currRing, pointIndex + 1)
							);
							indices.push(
								vertexIndex(prevRing, pointIndex),
								vertexIndex(currRing, pointIndex + 1),
								vertexIndex(currRing, pointIndex)
							);
						}
						prevRing = currRing;
					}
					const centerIdx = (bevelCount + capScales.length) * outline;
					const lastCap = bevelCount + capScales.length - 1;
					for (let pointIndex = 0; pointIndex < outline - 1; pointIndex++) {
						indices.push(
							centerIdx,
							vertexIndex(lastCap, pointIndex),
							vertexIndex(lastCap, pointIndex + 1)
						);
					}
				} else if (smileStrip) {
					for (let stripIndex = 0; stripIndex < 57; stripIndex++) {
						const outerStart = stripIndex;
						const outerEnd = stripIndex + 1;
						const innerStart = 144 - stripIndex;
						const innerEnd = 144 - (stripIndex + 1);
						indices.push(
							vertexIndex(0, outerStart),
							vertexIndex(0, outerEnd),
							vertexIndex(0, innerEnd)
						);
						indices.push(
							vertexIndex(0, outerStart),
							vertexIndex(0, innerEnd),
							vertexIndex(0, innerStart)
						);
					}
					for (let tipIndex = 0; tipIndex < 28; tipIndex++)
						indices.push(
							vertexIndex(0, 0),
							vertexIndex(0, 144 + tipIndex),
							vertexIndex(0, 145 + tipIndex)
						);
					for (let tipIndex = 0; tipIndex < 29; tipIndex++)
						indices.push(
							vertexIndex(0, 57),
							vertexIndex(0, 57 + tipIndex),
							vertexIndex(0, 58 + tipIndex)
						);
				} else {
					for (const [triA, triB, triC] of tris) {
						const origA = polyMap[triA];
						const origB = polyMap[triB];
						const origC = polyMap[triC];
						indices.push(vertexIndex(0, origA), vertexIndex(0, origB), vertexIndex(0, origC));
					}
				}
				if (fanBack) {
					// Back face: convex fan for discs, earcut otherwise.
					const fanCenterIdx = (bevelCount + capScales.length) * outline + (domeH > 0 ? 1 : 0);
					for (let pointIndex = 0; pointIndex < outline - 1; pointIndex++) {
						indices.push(
							fanCenterIdx,
							vertexIndex(lastRing, pointIndex + 1),
							vertexIndex(lastRing, pointIndex)
						);
					}
					indices.push(fanCenterIdx, vertexIndex(lastRing, 0), vertexIndex(lastRing, outline - 1));
				} else {
					for (const [triA, triB, triC] of tris) {
						const origA = polyMap[triA];
						const origB = polyMap[triB];
						const origC = polyMap[triC];
						indices.push(
							vertexIndex(lastRing, origC),
							vertexIndex(lastRing, origB),
							vertexIndex(lastRing, origA)
						);
					}
				}
				return { verts: vertsArr, idx: new Uint16Array(indices) };
			};
			const meshes: Mesh[] = [];
			const addMesh = (
				path: string,
				depth: number,
				bevel: [number, number],
				zOff: number,
				black: boolean,
				pale: number[],
				domeH = 0,
				centerPath: [number, number] = [100, 100],
				follow?: [number, number],
				smileStrip = false,
				fanBack = false
			) => {
				const { verts, idx } = buildGeometry(
					path,
					depth,
					bevel,
					zOff,
					domeH,
					centerPath,
					follow,
					smileStrip,
					fanBack
				);
				const vertexBuffer = gl.createBuffer();
				const indexBuffer = gl.createBuffer();
				if (!vertexBuffer || !indexBuffer) return;
				gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
				gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
				gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
				gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
				meshes.push({ vertexBuffer, indexBuffer, count: idx.length, black, pale });
			};
			const grayPale = toLinear('#d4d4d4');
			addMesh(
				DISC_BLACK,
				pinConfig.depth,
				pinConfig.bevel,
				-0.015,
				true,
				grayPale,
				0,
				[100, 100],
				undefined,
				false,
				true
			);
			addMesh(
				DISC_YELLOW,
				pinConfig.depth,
				pinConfig.bevel,
				0,
				false,
				toLinear(pinConfig.pale),
				0.28,
				[100, 100],
				undefined,
				false,
				true
			);
			addMesh(EYE_LEFT, 0.09, [0.02, 0.008], 0.055, true, grayPale, 0.035, [71, 82], [0.28, 0.88]);
			addMesh(
				EYE_RIGHT,
				0.09,
				[0.02, 0.008],
				0.055,
				true,
				grayPale,
				0.035,
				[129, 82],
				[0.28, 0.88]
			);
			addMesh(SMILE, 0.08, [0.008, 0.004], 0.09, true, grayPale, 0, [100, 100], [0.28, 0.88], true);
			const attrib = (name: string, size: number, offset: number) => {
				const location = gl.getAttribLocation(program, name);
				gl.enableVertexAttribArray(location);
				gl.vertexAttribPointer(location, size, gl.FLOAT, false, 28, offset);
			};
			attrib('aPos', 3, 0);
			attrib('aNor', 3, 12);
			attrib('aTh', 1, 24);
			const getUniform = (name: string) => gl.getUniformLocation(program, name);
			const [uMV, uP, uN, uShift, uGlitch, uBeat, uTurn, uSize, uFill] = [
				'uMV',
				'uP',
				'uN',
				'uShift',
				'uGlitch',
				'uBeat',
				'uTurn',
				'uSize',
				'uFill'
			].map(getUniform);
			const uFace = getUniform('uFace');
			const uDeep = getUniform('uDeep');
			const uPale = getUniform('uPale');
			const yellowColors = {
				face: toLinear(pinConfig.face),
				deep: toLinear(pinConfig.deep),
				pale: toLinear(pinConfig.pale)
			};
			const blackColor: [number, number, number] = [0, 0, 0];
			const uKey = getUniform('uKey');
			gl.uniform4f(
				getUniform('uTune'),
				pinConfig.keyRamp[0],
				pinConfig.keyRamp[1],
				pinConfig.paleness,
				pinConfig.rim
			);
			gl.uniform4f(
				getUniform('uTune2'),
				pinConfig.floor[0],
				pinConfig.floor[1],
				pinConfig.rimAt,
				pinConfig.rimWidth
			);
			gl.uniform1f(getUniform('uLift'), pinConfig.lift);
			gl.uniform1f(getUniform('uHalf'), pinConfig.depth / 2);
			const tiltX = (pinConfig.tilt[0] * Math.PI) / 180;
			const tiltY = (pinConfig.tilt[1] * Math.PI) / 180;
			// Orthographic projection mapping the object-space frame to the canvas.
			const zScale = 0.1 / pinConfig.distance;
			const [frameLeft, frameRight, frameTop, frameBottom] = frame.map((value) => value * zScale);
			gl.uniformMatrix4fv(uP, false, [
				0.2 / (frameRight - frameLeft),
				0,
				0,
				0,
				0,
				0.2 / (frameBottom - frameTop),
				0,
				0,
				(frameRight + frameLeft) / (frameRight - frameLeft),
				(frameBottom + frameTop) / (frameBottom - frameTop),
				-1.0040080160320641,
				-1,
				0,
				0,
				-0.20040080160320642,
				0
			]);
			gl.enable(gl.DEPTH_TEST);
			gl.disable(gl.CULL_FACE);
			gl.clearColor(0, 0, 0, 0);

			let pixelRatio = 1;
			let paperColor: [number, number, number] | null = null;
			const drawElements = () => {
				for (const mesh of meshes) {
					gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vertexBuffer);
					gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.indexBuffer);
					attrib('aPos', 3, 0);
					attrib('aNor', 3, 12);
					attrib('aTh', 1, 24);
					if (mesh.black) {
						gl.uniform3fv(uFace, blackColor);
						gl.uniform3fv(uDeep, blackColor);
						gl.uniform3fv(uPale, mesh.pale);
					} else {
						gl.uniform3fv(uFace, yellowColors.face);
						gl.uniform3fv(uDeep, yellowColors.deep);
						gl.uniform3fv(uPale, mesh.pale);
					}
					gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
				}
			};
			/** Combined tilt + spin rotation matrix (row-major 3x3). */
			const rotationMatrix = (spinAngle: number): number[][] => {
				const cosTiltX = Math.cos(tiltX);
				const sinTiltX = Math.sin(tiltX);
				const cosTiltY = Math.cos(tiltY);
				const sinTiltY = Math.sin(tiltY);
				const cosSpin = Math.cos(spinAngle);
				const sinSpin = Math.sin(spinAngle);
				return [
					[cosTiltY, 0, sinTiltY],
					[sinTiltX * sinTiltY, cosTiltX, -sinTiltX * cosTiltY],
					[-cosTiltX * sinTiltY, sinTiltX, cosTiltX * cosTiltY]
				].map((row) => [
					row[0] * cosSpin + row[1] * sinSpin,
					-row[0] * sinSpin + row[1] * cosSpin,
					row[2]
				]);
			};

			/** Chrome-split passes over horizontal bands while spinning fast. */
			const drawGlitchBands = (glitchAmount: number, beatMs: number) => {
				const widthPx = canvas.width;
				const heightPx = canvas.height;
				const clipUnit = 2 / widthPx;
				const channelSpread = 6 * glitchAmount * pixelRatio * clipUnit;
				const bandCount = glitchAmount > 0.35 ? 3 + Math.floor(5 * hashJs(beatMs)) : 1;
				gl.enable(gl.SCISSOR_TEST);
				let bottomY = 0;
				for (let bandIndex = 0; bandIndex < bandCount && bottomY < heightPx; bandIndex++) {
					const bandHeight =
						bandIndex === bandCount - 1
							? heightPx - bottomY
							: Math.round((heightPx * (0.4 + 1.2 * hashJs(beatMs + 7.1 * bandIndex))) / bandCount);
					const bandOffset =
						hashJs(1.7 * beatMs + bandIndex) < 0.5
							? (2 * hashJs(2.3 * beatMs + bandIndex) - 1) *
								glitchAmount *
								40 *
								pixelRatio *
								clipUnit
							: 0;
					const channelShifts = [
						bandOffset + channelSpread,
						bandOffset,
						bandOffset - channelSpread
					];
					gl.scissor(0, bottomY, widthPx, Math.max(1, bandHeight));
					if (paperColor) {
						gl.disable(gl.DEPTH_TEST);
						gl.uniform4f(uFill, ...paperColor, 1);
						for (const shiftValue of channelShifts) {
							gl.uniform2f(uShift, shiftValue, 0);
							drawElements();
						}
						gl.uniform4f(uFill, 0, 0, 0, 0);
						gl.enable(gl.DEPTH_TEST);
					}
					channelMasks.forEach(([useRed, useGreen, useBlue], maskIndex) => {
						gl.colorMask(useRed, useGreen, useBlue, !paperColor);
						gl.clear(gl.DEPTH_BUFFER_BIT);
						gl.uniform2f(uShift, channelShifts[maskIndex], 0);
						drawElements();
					});
					gl.colorMask(true, true, true, true);
					bottomY += bandHeight;
				}
				gl.disable(gl.SCISSOR_TEST);
			};

			return {
				resize() {
					pixelRatio = Math.min(2, window.devicePixelRatio || 1);
					const widthPx = Math.max(1, Math.round(canvas.clientWidth * pixelRatio));
					const heightPx = Math.max(1, Math.round(canvas.clientHeight * pixelRatio));
					if (canvas.width !== widthPx || canvas.height !== heightPx) {
						canvas.width = widthPx;
						canvas.height = heightPx;
					}
					gl.viewport(0, 0, widthPx, heightPx);
					gl.uniform2f(uSize, widthPx, heightPx);
				},
				setPaper(color: [number, number, number] | null) {
					paperColor = color;
				},
				draw(angle: number, glitchAmt = 0, beatMs = 0) {
					const rotation = rotationMatrix(angle);
					gl.uniformMatrix4fv(uMV, false, [
						rotation[0][0],
						rotation[1][0],
						rotation[2][0],
						0,
						rotation[0][1],
						rotation[1][1],
						rotation[2][1],
						0,
						rotation[0][2],
						rotation[1][2],
						rotation[2][2],
						0,
						0,
						0,
						-pinConfig.distance,
						1
					]);
					gl.uniformMatrix3fv(uN, false, [
						rotation[0][0],
						rotation[1][0],
						rotation[2][0],
						rotation[0][1],
						rotation[1][1],
						rotation[2][1],
						rotation[0][2],
						rotation[1][2],
						rotation[2][2]
					]);
					gl.uniform1f(uGlitch, glitchAmt);
					gl.uniform1f(uBeat, beatMs % 1000);
					gl.uniform1f(uTurn, angle % 10);
					const lightKeyVec = getLightKey();
					const lightLength = Math.hypot(lightKeyVec[0], lightKeyVec[1], lightKeyVec[2]) || 1;
					gl.uniform3fv(uKey, [
						lightKeyVec[0] / lightLength,
						lightKeyVec[1] / lightLength,
						lightKeyVec[2] / lightLength
					]);
					gl.disable(gl.SCISSOR_TEST);
					gl.colorMask(true, true, true, true);
					gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
					gl.uniform2f(uShift, 0, 0);
					if (glitchAmt < 0.02) return drawElements();
					drawGlitchBands(glitchAmt, beatMs);
				},
				destroy() {
					for (const mesh of meshes) {
						gl.deleteBuffer(mesh.vertexBuffer);
						gl.deleteBuffer(mesh.indexBuffer);
					}
					gl.deleteProgram(program);
					gl.getExtension('WEBGL_lose_context')?.loseContext();
				}
			};
		};

		const gl = createGL();
		if (!gl) {
			fallback();
			return;
		}
		const reducedMotion = window.matchMedia('(prefers-reducedMotion-motion: reduce)').matches;
		const baseSpeed = reducedMotion ? 0 : (-2 * Math.PI) / turn;
		let angle = baseSpeed;
		let angularVelocity = baseSpeed;
		let impulse = 0;
		let glitchAmt = 0;
		let frameId = 0;
		let drag: { pointerId: number; lastPointerAngle: number; lastAngle: number } | null = null;
		let lastTimestamp = 0;
		let lastWheelTimestamp = -1 / 0;
		let previousScrollY = window.scrollY;
		let inViewport = false;
		let contextLost = false;
		let needsFrame = true;
		let hasDrawnFirstFrame = false;

		/** First opaque ancestor background color, used as the glitch fringe fill. */
		const samplePaperColor = (): [number, number, number] | null => {
			const probeCtx = document
				.createElement('canvas')
				.getContext('2d', { willReadFrequently: true });
			if (!probeCtx) return null;
			for (
				let ancestor: Element | null = canvas.parentElement;
				ancestor;
				ancestor = ancestor.parentElement
			) {
				probeCtx.clearRect(0, 0, 1, 1);
				probeCtx.fillStyle = 'rgb(0 0 0 / 0)';
				probeCtx.fillStyle = getComputedStyle(ancestor).backgroundColor;
				probeCtx.fillRect(0, 0, 1, 1);
				const [red, green, blue, alpha] = probeCtx.getImageData(0, 0, 1, 1).data;
				if (alpha === 255) return [red / 255, green / 255, blue / 255] as [number, number, number];
			}
			return null;
		};

		const frameLoop = (now: number) => {
			frameId = 0;
			if (
				!needsFrame &&
				!drag &&
				glitchAmt === 0 &&
				Math.abs(baseSpeed + impulse) < 0.15 &&
				now - lastTimestamp < 13
			) {
				if (!reducedMotion && inViewport && !contextLost)
					frameId = requestAnimationFrame(frameLoop);
				return;
			}
			needsFrame = false;
			const rawDeltaSeconds = lastTimestamp ? (now - lastTimestamp) / 1000 : 0;
			const deltaSeconds = Math.min(0.1, rawDeltaSeconds);
			lastTimestamp = now;
			// Dragging derives velocity from pointer motion; otherwise spin decays to base speed.
			if (drag) {
				if (deltaSeconds > 0)
					angularVelocity +=
						((angle - drag.lastAngle) / deltaSeconds - angularVelocity) * expK(deltaSeconds, 0.06);
				drag.lastAngle = angle;
			} else {
				impulse *= Math.exp(-rawDeltaSeconds / 0.8);
				angularVelocity = baseSpeed + impulse;
				angle += angularVelocity * deltaSeconds;
			}
			// Spin speed drives the chrome glitch amount.
			const glitchTarget = reducedMotion ? 0 : clamp((Math.abs(angularVelocity) - 1.5) / 8, 0, 1);
			if (glitchAmt === 0 && glitchTarget > 0) {
				gl.setPaper(samplePaperColor());
			}
			glitchAmt +=
				(glitchTarget - glitchAmt) * expK(deltaSeconds, glitchTarget > glitchAmt ? 0.05 : 0.25);
			if (glitchTarget === 0 && glitchAmt < 0.01) glitchAmt = 0;
			gl.draw(angle, glitchAmt, Math.floor(now / 80));
			if (!hasDrawnFirstFrame) {
				hasDrawnFirstFrame = true;
				canvas.style.opacity = '1';
				overlay.hidden = false;
			}
			if (!reducedMotion && inViewport && !contextLost) frameId = requestAnimationFrame(frameLoop);
		};
		const schedule = () => {
			if (!frameId && inViewport && !contextLost) frameId = requestAnimationFrame(frameLoop);
		};
		const addImpulse = (delta: number) => {
			if (reducedMotion || !inViewport) return;
			impulse = clamp(impulse - 0.012 * delta, -24, 24);
			schedule();
		};
		const onWheel = (event: WheelEvent) => {
			lastWheelTimestamp = event.timeStamp;
			addImpulse(
				event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1)
			);
		};
		const onScroll = (event: Event) => {
			const currentScrollY = window.scrollY;
			const scrollDelta = currentScrollY - previousScrollY;
			previousScrollY = currentScrollY;
			if (event.timeStamp - lastWheelTimestamp > 200) addImpulse(scrollDelta);
		};
		const pointerInfo = (event: PointerEvent) => {
			const rect = canvas.getBoundingClientRect();
			const centerX = rect.left + -(rect.width * frame[0]) / (frame[1] - frame[0]);
			const centerY = rect.top + (rect.height * frame[3]) / (frame[3] - frame[2]);
			const deltaX = event.clientX - centerX;
			const deltaY = event.clientY - centerY;
			return { angle: Math.atan2(deltaY, deltaX), nearCenter: Math.hypot(deltaX, deltaY) < 12 };
		};
		const onDown = (event: PointerEvent) => {
			if (drag || event.button !== 0) return;
			event.preventDefault();
			try {
				overlay.setPointerCapture(event.pointerId);
			} catch {
				/* ignore unsupported pointer capture */
			}
			drag = {
				pointerId: event.pointerId,
				lastPointerAngle: pointerInfo(event).angle,
				lastAngle: angle
			};
			impulse = 0;
			schedule();
		};
		const onMove = (event: PointerEvent) => {
			if (!drag || drag.pointerId !== event.pointerId) return;
			const info = pointerInfo(event);
			let deltaAngle = info.angle - drag.lastPointerAngle;
			deltaAngle -= 2 * Math.PI * Math.round(deltaAngle / (2 * Math.PI));
			drag.lastPointerAngle = info.angle;
			if (!info.nearCenter) {
				angle -= deltaAngle;
				schedule();
			}
		};
		const onUp = (event: PointerEvent) => {
			if (drag?.pointerId !== event.pointerId) return;
			drag = null;
			impulse = reducedMotion ? 0 : clamp(angularVelocity - baseSpeed, -24, 24);
			schedule();
		};
		const onLost = (event: Event) => {
			event.preventDefault();
			contextLost = true;
			console.warn('[SmileyPin] context lost, using flat fallback');
			cancelAnimationFrame(frameId);
			fallback();
		};
		const visibilityObserver = new IntersectionObserver(([entry]) => {
			inViewport = entry.isIntersecting;
			if (inViewport) schedule();
		});
		const resizeObserver = new ResizeObserver(() => {
			gl.resize();
			needsFrame = true;
			schedule();
		});
		canvas.addEventListener('webglcontextlost', onLost);
		overlay.addEventListener('pointerdown', onDown);
		overlay.addEventListener('pointermove', onMove);
		overlay.addEventListener('pointerup', onUp);
		overlay.addEventListener('pointercancel', onUp);
		window.addEventListener('wheel', onWheel, { passive: true });
		window.addEventListener('scroll', onScroll, { passive: true });
		visibilityObserver.observe(canvas);
		resizeObserver.observe(canvas);
		return () => {
			cancelAnimationFrame(frameId);
			canvas.removeEventListener('webglcontextlost', onLost);
			overlay.removeEventListener('pointerdown', onDown);
			overlay.removeEventListener('pointermove', onMove);
			overlay.removeEventListener('pointerup', onUp);
			overlay.removeEventListener('pointercancel', onUp);
			window.removeEventListener('wheel', onWheel);
			window.removeEventListener('scroll', onScroll);
			visibilityObserver.disconnect();
			resizeObserver.disconnect();
			gl.destroy();
		};
	};
}
