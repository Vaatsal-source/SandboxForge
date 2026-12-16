"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

/**
 * Hero scene: a faceted core ringed by orbiting shards ("bugs").
 * Pointer moves the camera; the scene pauses when off-screen or the tab is hidden,
 * and renders a single still frame when the user prefers reduced motion.
 */
export default function HeroScene() {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0a0a0a, 0.055);

    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    camera.position.set(0, 0, 9);

    // Lighting: a dim fill and a hard yellow key from the right, like the stripes spill onto the form
    scene.add(new THREE.AmbientLight(0x303010, 0.9));
    const key = new THREE.DirectionalLight(0xfeff00, 4.6);
    key.position.set(5, 3, 4);
    scene.add(key);
    const rim = new THREE.PointLight(0x7fffff, 9, 20);
    rim.position.set(-5, -2, 2);
    scene.add(rim);

    // Core
    const coreGeo = new THREE.IcosahedronGeometry(1.75, 1);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x4a4a0a,
      roughness: 0.4,
      metalness: 0.7,
      flatShading: true,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(coreGeo),
      new THREE.LineBasicMaterial({ color: 0xfeff00, transparent: true, opacity: 0.9 })
    );
    core.add(edges);

    // Inner eye: the one bright point the whole scene is built around
    const eye = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.38, 0),
      new THREE.MeshBasicMaterial({ color: 0xfeff00 })
    );
    eye.position.set(0.75, 0.55, 1.7);
    const eyeLight = new THREE.PointLight(0xfeff00, 18, 7);
    eyeLight.position.set(0.85, 0.62, 2.0);
    const rig = new THREE.Group();
    rig.position.y = 1.45; // lift the form so the title sits clear below it
    rig.add(core, eye, eyeLight);
    scene.add(rig);

    // Orbiting shards
    const SHARDS = 48;
    const shardGeo = new THREE.TetrahedronGeometry(0.16, 0);
    const shardMat = new THREE.MeshStandardMaterial({
      color: 0x8a8a00,
      roughness: 0.35,
      metalness: 0.8,
      flatShading: true,
    });
    const shards = new THREE.InstancedMesh(shardGeo, shardMat, SHARDS);
    const seeds = Array.from({ length: SHARDS }, () => ({
      radius: 2.6 + Math.random() * 2.6,
      speed: (0.12 + Math.random() * 0.3) * (Math.random() > 0.5 ? 1 : -1),
      phase: Math.random() * Math.PI * 2,
      tilt: (Math.random() - 0.5) * 1.5,
      spin: Math.random() * 2 + 0.5,
      scale: 0.4 + Math.random() * 1.1,
    }));
    scene.add(shards);

    const dummy = new THREE.Object3D();
    const place = (t: number) => {
      for (let i = 0; i < SHARDS; i++) {
        const s = seeds[i];
        const a = s.phase + t * s.speed;
        dummy.position.set(
          Math.cos(a) * s.radius,
          Math.sin(a * 0.8) * s.tilt * 1.6 + 1.45,
          Math.sin(a) * s.radius * 0.6
        );
        dummy.rotation.set(t * s.spin, t * s.spin * 0.7, 0);
        dummy.scale.setScalar(s.scale);
        dummy.updateMatrix();
        shards.setMatrixAt(i, dummy.matrix);
      }
      shards.instanceMatrix.needsUpdate = true;
    };

    // Sizing
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = mount;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      camera.aspect = w / h;
      // Pull back on narrow screens so the core never crops
      camera.position.z = w / h < 0.8 ? 12 : 9;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(mount);
    resize();

    // Pointer parallax
    const target = { x: 0, y: 0 };
    const onMove = (e: PointerEvent) => {
      target.x = (e.clientX / window.innerWidth - 0.5) * 2;
      target.y = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    // Loop with visibility gating
    let raf = 0;
    let running = false;
    let visible = true;
    const clock = new THREE.Clock();

    const frame = () => {
      const t = clock.getElapsedTime();
      core.rotation.y = t * 0.18 + target.x * 0.35;
      core.rotation.x = Math.sin(t * 0.3) * 0.12 + target.y * 0.2;
      eye.rotation.y = t * 1.4;
      eyeLight.intensity = 14 + Math.sin(t * 2.2) * 5;
      eye.scale.setScalar(1 + Math.sin(t * 2.2) * 0.12);
      place(t);
      camera.position.x += (target.x * 0.8 - camera.position.x) * 0.04;
      camera.position.y += (-target.y * 0.5 - camera.position.y) * 0.04;
      camera.lookAt(0, 0.7, 0);
      renderer.render(scene, camera);
      if (running) raf = requestAnimationFrame(frame);
    };

    const start = () => {
      if (running || reduceMotion) return;
      running = true;
      clock.start();
      raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(raf);
    };

    if (reduceMotion) {
      frame(); // one still frame
    } else {
      start();
    }

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !document.hidden) start();
      else stop();
    });
    io.observe(mount);
    const onVis = () => {
      if (document.hidden) stop();
      else if (visible) start();
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      stop();
      io.disconnect();
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("visibilitychange", onVis);
      coreGeo.dispose();
      coreMat.dispose();
      shardGeo.dispose();
      shardMat.dispose();
      edges.geometry.dispose();
      (edges.material as THREE.Material).dispose();
      eye.geometry.dispose();
      (eye.material as THREE.Material).dispose();
      shards.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={mountRef} className="absolute inset-0" aria-hidden="true" />;
}
