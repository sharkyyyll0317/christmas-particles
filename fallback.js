const messages = {
  dependency: '无法从 jsDelivr 加载 Three.js。请检查网络连接或浏览器的内容拦截设置，再重新加载。',
  webgl: '无法启动 WebGL 2。请启用浏览器硬件加速，或换用支持 WebGL 2 的浏览器后重试。',
  lost: 'WebGL 上下文已丢失。请重新加载页面。如果问题反复出现，请尝试关闭其他占用显卡的页面。',
  render: '场景渲染遇到问题。请重新加载页面后重试。'
};

function loadThree() {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Three.js load timed out')), 12000);
  });
  return Promise.race([import('three'), timeout]).finally(() => clearTimeout(timer));
}

export async function startPreview(buildScene) {
  const canvas = document.querySelector('#scene');
  const stage = canvas.parentElement;
  const loading = document.querySelector('#loading');
  const fallback = document.querySelector('#fallback');
  let renderer;
  let observer;
  let stopped = false;

  function showError(reason) {
    if (stopped) return;
    stopped = true;
    observer?.disconnect();
    renderer?.setAnimationLoop(null);
    canvas.hidden = true;
    loading.hidden = true;
    document.querySelector('#fallback-detail').textContent = messages[reason];
    fallback.hidden = false;
    document.querySelector('#fallback-title').focus();
  }

  let THREE;
  try {
    THREE = await loadThree();
  } catch {
    showError('dependency');
    return;
  }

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
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 50);
    camera.position.set(0, 0.25, 4.7);
    camera.lookAt(0, 0, 0);
    const update = buildScene(THREE, scene);
    const motion = matchMedia('(prefers-reduced-motion: reduce)');

    function render(time) {
      if (stopped) return;
      try {
        update(motion.matches ? 0 : time / 1000);
        renderer.render(scene, camera);
      } catch {
        showError('render');
      }
    }

    function resize() {
      if (stopped) return;
      try {
        const { clientWidth: width, clientHeight: height } = stage;
        if (!width || !height) return;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.zoom = Math.min(1, camera.aspect / 0.88);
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
  } catch {
    showError('render');
  }
}
