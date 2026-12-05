import { bindMuteButton } from './audio.js';
import { sampleTitle } from './title-data.js';
import { createParticleScene } from './particle-scene.js';
import { sampleTree } from './tree-data.js';
import { bindParticleInteractions } from './interactions.js';

const messages = {
  dependency: '无法加载 Three.js 场景组件。请检查网络连接后重新加载。',
  webgl: '无法启动 WebGL 2。请启用浏览器硬件加速，或换用支持 WebGL 2 的浏览器后重试。',
  lost: 'WebGL 上下文已丢失。请重新加载页面。如果问题反复出现，请关闭其他占用显卡的页面。',
  render: '场景渲染遇到问题。请重新加载页面后重试。'
};

function loadDependencies() {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Three.js load timed out')), 25000);
  });
  const modules = Promise.all([
    import('three'),
    import('three/addons/controls/OrbitControls.js'),
    import('three/addons/postprocessing/EffectComposer.js'),
    import('three/addons/postprocessing/RenderPass.js'),
    import('three/addons/postprocessing/UnrealBloomPass.js'),
    import('three/addons/postprocessing/OutputPass.js')
  ]);
  return Promise.race([modules, timeout]).finally(() => clearTimeout(timer));
}

async function start() {
  const canvas = document.querySelector('#scene');
  const stage = canvas.parentElement;
  const loading = document.querySelector('#loading');
  const fallback = document.querySelector('#fallback');
  const sceneControls = document.querySelector('.scene-controls');
  const hint = document.querySelector('#scene-hint');
  const swipeHint = document.querySelector('#swipe-hint');
  let renderer;
  let composer;
  let controls;
  let observer;
  let interactions;
  let stopped = false;

  function showError(reason) {
    if (stopped) return;
    stopped = true;
    observer?.disconnect();
    renderer?.setAnimationLoop(null);
    interactions?.dispose();
    controls?.dispose();
    sceneControls.hidden = true;
    composer?.dispose();
    hint.hidden = true;
    swipeHint.hidden = true;
    canvas.hidden = true;
    loading.hidden = true;
    document.querySelector('#fallback-detail').textContent = messages[reason];
    fallback.hidden = false;
    document.querySelector('#fallback-title').focus();
  }

  let dependencies;
  try {
    dependencies = await loadDependencies();
  } catch {
    showError('dependency');
    return;
  }
  const [THREE, { OrbitControls }, { EffectComposer }, { RenderPass }, { UnrealBloomPass },
    { OutputPass }] = dependencies;

  canvas.addEventListener('webglcontextlost', () => showError('lost'), { once: true });
  try {
    const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
    if (!context) {
      showError('webgl');
      return;
    }
    renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true });
  } catch {
    showError('webgl');
    return;
  }

  try {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.19;
    const samples = sampleTree();
    samples.clouds.title = sampleTitle();
    const particleScene = createParticleScene(THREE, samples);
    const { scene, uniforms } = particleScene;
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40);
    camera.position.set(0, 2.35, 11);
    controls = new OrbitControls(camera, canvas);
    controls.target.set(0, 0.40, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.09;
    controls.enablePan = false;
    controls.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
    controls.minPolarAngle = Math.PI * 0.18;
    controls.maxPolarAngle = Math.PI * 0.53;
    controls.minZoom = 0.75;
    controls.maxZoom = 2.25;
    controls.update();

    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    interactions = bindParticleInteractions(THREE, canvas, camera, particleScene, samples.hotSpots, motion);
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.49, 0.85));
    composer.addPass(new OutputPass());
    let lastFrame = performance.now();

    function render(now) {
      if (stopped) return;
      try {
        controls.update();
        const delta = THREE.MathUtils.clamp((now - lastFrame) / 1000, 0, 0.04);
        lastFrame = now;
        interactions.update(delta);
        uniforms.uTime.value += delta * (motion.matches ? 0.25 : 1);
        uniforms.uPixelScale.value = canvas.height * camera.zoom / (camera.top - camera.bottom);
        composer.render();
      } catch {
        showError('render');
      }
    }

    function resize() {
      if (stopped) return;
      try {
        const { clientWidth: width, clientHeight: height } = stage;
        if (!width || !height) return;
        const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
        renderer.setPixelRatio(ratio);
        renderer.setSize(width, height, false);
        composer.setPixelRatio(ratio);
        composer.setSize(width, height);
        const aspect = width / height;
        const wide = aspect >= 1;
        const halfHeight = wide ? Math.max(3.34, 4.72 / aspect) : Math.max(4.45, 2.59 / aspect);
        uniforms.uTitle.value.set(wide ? 4.10 : 0, wide ? 0.60 : 3.94, wide ? 3.66 : 3.42);
        uniforms.uLayout.value.set(wide ? -1.78 : 0, wide ? 0 : -0.42);
        uniforms.uGalaxyScale.value.set(halfHeight * aspect / 2.44, halfHeight / 2.35);
        camera.top = halfHeight;
        camera.bottom = -halfHeight;
        camera.left = -halfHeight * aspect;
        camera.right = halfHeight * aspect;
        camera.updateProjectionMatrix();
        render(performance.now());
      } catch {
        showError('render');
      }
    }

    resize();
    if (stopped) return;
    observer = new ResizeObserver(resize);
    observer.observe(stage);
    renderer.setAnimationLoop(render);
    loading.hidden = true;
    sceneControls.hidden = false;
    bindMuteButton(document.querySelector('#mute'));
    hint.hidden = false;
    swipeHint.hidden = false;
  } catch {
    showError('render');
  }
}

start();
