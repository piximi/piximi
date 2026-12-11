/**
 * PROOF OF CONCEPT — copied from
 * `views/ImageViewer/hooks/useThreeChannelRenderer.ts`.
 * If this graduates, extract these helpers into a shared module instead of
 * keeping two copies in sync.
 */
import * as THREE from "three";

import type { BitDepth, ExtendedChannel } from "core/entities";

export const MAX_CHANNELS = 16;

export const normalize = (
  data: Uint8Array | Uint16Array,
  bitDepth: BitDepth,
): Float32Array => {
  const max = 2 ** bitDepth - 1;
  const out = new Float32Array(data.length);
  for (let i = 0; i < data.length; i++) out[i] = data[i] / max;
  return out;
};

export const buildDataArrayTexture = (
  layers: Float32Array[],
  width: number,
  height: number,
): THREE.DataArrayTexture => {
  const combined = new Float32Array(width * height * layers.length);
  layers.forEach((layer, i) => combined.set(layer, i * width * height));
  const tex = new THREE.DataArrayTexture(
    combined,
    width,
    height,
    layers.length,
  );
  tex.format = THREE.RedFormat;
  tex.type = THREE.FloatType;
  tex.internalFormat = "R32F";
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
};

export const buildUniforms = (
  channels: ExtendedChannel[],
  tex: THREE.DataArrayTexture,
) => {
  const visible = channels.filter((c) => c.visible);
  const n = Math.min(visible.length, MAX_CHANNELS);
  const maxVal = (c: ExtendedChannel) => 2 ** c.bitDepth - 1;

  const pad = (arr: number[], len: number, fill: number) => [
    ...arr,
    ...Array(Math.max(0, len - arr.length)).fill(fill),
  ];

  return {
    uChannels: { value: tex },
    uChannelCount: { value: n },
    uColorMaps: {
      value: pad(
        visible.flatMap((c) => [...c.colorMap]),
        MAX_CHANNELS * 3,
        0,
      ),
    },
    uRampMins: {
      value: pad(
        visible.map((c) => c.rampMin / maxVal(c)),
        MAX_CHANNELS,
        0,
      ),
    },
    uRampMaxes: {
      value: pad(
        visible.map((c) => c.rampMax / maxVal(c)),
        MAX_CHANNELS,
        1,
      ),
    },
    uVisible: {
      value: Array.from({ length: MAX_CHANNELS }, (_, i) =>
        i < n ? 1.0 : 0.0,
      ),
    },
  };
};
