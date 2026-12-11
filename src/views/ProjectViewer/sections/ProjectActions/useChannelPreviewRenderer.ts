/**
 * PROOF OF CONCEPT — a self-contained merge of the ImageViewer's
 * `useThreeRenderer` + `useThreeChannelRenderer`, minus the parts that only
 * make sense in the viewer: no ThreeViewportProvider (the refs live here), no
 * pan/zoom camera, and no render-target readback into an IJS image.
 *
 * The camera frustum is fixed to the image size and the canvas is sized to
 * the mount element, so the image always fills the preview exactly.
 */
import { useEffect, useRef, useState } from "react";

import * as THREE from "three";

import {
  MAX_CHANNELS,
  buildDataArrayTexture,
  buildUniforms,
  normalize,
} from "./channelPreviewRendering";
// PROOF OF CONCEPT — copies of views/ImageViewer/core/shaders/*
import compositeFrag from "./composite.frag?raw";
import compositeThreeVert from "./composite-three.vert?raw";

import type { BitDepth, ExtendedChannel } from "core/entities";

type ChannelData = Array<{
  bitDepth: BitDepth;
  data: Uint8Array | Uint16Array;
}>;

export const useChannelPreviewRenderer = ({
  imageWidth,
  imageHeight,
  channels,
  channelData,
}: {
  imageWidth: number;
  imageHeight: number;
  channels: ExtendedChannel[];
  channelData: ChannelData;
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.OrthographicCamera | null>(null);
  const meshRef = useRef<THREE.Mesh | null>(null);
  const materialRef = useRef<THREE.ShaderMaterial | null>(null);
  const texRef = useRef<THREE.DataArrayTexture | null>(null);
  const [ready, setReady] = useState(false);

  // --- Renderer, scene, image-framing camera and mesh (per image size) ---
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount || imageWidth === 0 || imageHeight === 0) return;

    const renderer = new THREE.WebGLRenderer({ antialias: false });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.domElement.style.display = "block";
    mount.appendChild(renderer.domElement);

    // Frustum == image size, so the plane geometry exactly fills the canvas
    const camera = new THREE.OrthographicCamera(
      -imageWidth / 2,
      imageWidth / 2,
      imageHeight / 2,
      -imageHeight / 2,
      0.1,
      10,
    );
    camera.position.z = 1;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1a1a);

    const material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: compositeThreeVert,
      fragmentShader: compositeFrag,
      uniforms: {
        uChannels: { value: null },
        uChannelCount: { value: 0 },
        uColorMaps: { value: new Array(MAX_CHANNELS * 3).fill(0) },
        uRampMins: { value: new Array(MAX_CHANNELS).fill(0) },
        uRampMaxes: { value: new Array(MAX_CHANNELS).fill(1) },
        uVisible: { value: new Array(MAX_CHANNELS).fill(0) },
      },
    });
    const geometry = new THREE.PlaneGeometry(imageWidth, imageHeight);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.visible = false;
    scene.add(mesh);

    rendererRef.current = renderer;
    sceneRef.current = scene;
    cameraRef.current = camera;
    materialRef.current = material;
    meshRef.current = mesh;

    // Keep the canvas matched to the mount (dialog resizes, scrollbars, …)
    const observer = new ResizeObserver(() => {
      renderer.setSize(mount.clientWidth, mount.clientHeight);
      renderer.render(scene, camera);
    });
    observer.observe(mount);

    setReady(true);

    return () => {
      setReady(false);
      observer.disconnect();
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
      texRef.current?.dispose();
      texRef.current = null;
      renderer.dispose();
      mount.removeChild(renderer.domElement);
      rendererRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
      materialRef.current = null;
      meshRef.current = null;
    };
  }, [imageWidth, imageHeight]);

  // --- Upload channel data + uniforms, then draw ---
  useEffect(() => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const mat = materialRef.current;
    const mesh = meshRef.current;
    if (!ready || !renderer || !scene || !camera || !mat || !mesh) return;

    if (channelData.length === 0) {
      mesh.visible = false;
      renderer.render(scene, camera);
      return;
    }

    const layers = channelData.map(({ data, bitDepth }) =>
      normalize(data, bitDepth),
    );
    // Stale data from a previous image of a different size — wait for the new load
    if (layers.some((l) => l.length !== imageWidth * imageHeight)) return;

    texRef.current?.dispose();
    texRef.current = buildDataArrayTexture(layers, imageWidth, imageHeight);

    mesh.visible = channels.some((c) => c.visible);

    const u = buildUniforms(channels, texRef.current);
    Object.entries(u).forEach(([key, val]) => {
      mat.uniforms[key] = val;
    });
    mat.needsUpdate = true;

    renderer.render(scene, camera);
  }, [ready, channelData, channels, imageWidth, imageHeight]);

  return { mountRef };
};
