import { playBell, playGiftChord, playRevealChime, playStockingSparkle, startMusicIfAllowed, unlockAudioSync } from './audio.js';

const blessings = [
  '愿这个冬夜的灯火照亮你的归途，也照暖你牵挂的人。',
  '愿你平安喜乐，在寻常的日子里也能遇见小小的惊喜。',
  '愿窗外有雪，屋里有笑声，心里有一份不慌不忙的温暖。',
  '愿新的一年里，你有可以分享的欢喜，也有安心休息的时光。'
];
const tapDistance = 8;

export function bindParticleInteractions(THREE, canvas, camera, particleScene, hotSpots, motion) {
  const { uniforms, bells, dust } = particleScene;
  const stage = canvas.parentElement;
  const returnGalaxy = document.querySelector('#return-galaxy');
  const card = document.querySelector('#gift-card');
  const blessing = document.querySelector('#gift-blessing');
  const closeCard = document.querySelector('#close-gift');
  const listeners = new AbortController();
  const signal = listeners.signal;
  const pointers = new Map();
  const pointer = new THREE.Vector2();
  const projected = new THREE.Vector3();
  const anchors = hotSpots.map(spot => ({ ...spot, center: new THREE.Vector3(...spot.position) }));
  const bellStarts = bells.map(() => -Infinity);
  let pointerActive = false;
  let multiTouch = false;
  let pushVelocity = 0;
  let galaxy = true;
  let morphProgress = 1;
  let giftOpen = false;
  let restoreFocus;
  let blessingIndex = 0;

  function setGalaxy(value) {
    galaxy = value;
    stage.dataset.galaxy = String(value);
    returnGalaxy.hidden = value;
    pointerActive = false;
    canvas.setAttribute('aria-label', value ? '轻点星海，点亮圣诞树' : 'Merry Christmas 圣诞树粒子场景');
    if (value) canvas.setAttribute('aria-describedby', 'scene-hint');
    else canvas.removeAttribute('aria-describedby');
    if (value) setGift(false);
  }

  function setGift(value) {
    if (giftOpen === value) return;
    giftOpen = value;
    stage.dataset.gift = String(value);
    if (value) {
      restoreFocus = document.activeElement;
      blessing.textContent = blessings[blessingIndex];
      blessingIndex = (blessingIndex + 1) % blessings.length;
      card.show();
      closeCard.focus();
      void playGiftChord();
    } else {
      const focusWasInCard = card.contains(document.activeElement);
      card.close();
      if (focusWasInCard) {
        if (restoreFocus && restoreFocus !== document.body) restoreFocus.focus();
        else canvas.focus({ preventScroll: true });
      }
    }
  }

  const actions = {
    bell(spot) {
      bellStarts[spot.index] = uniforms.uMotion.value;
      void playBell();
    },
    stocking(spot) {
      const { age, points } = dust[spot.index];
      age.value = 0;
      points.visible = true;
      void playStockingSparkle();
    },
    gift() {
      setGift(!giftOpen);
    }
  };

  function reveal() {
    unlockAudioSync();
    setGalaxy(false);
    void playRevealChime();
    void startMusicIfAllowed();
  }

  returnGalaxy.addEventListener('click', () => {
    setGalaxy(true);
    canvas.focus({ preventScroll: true });
  }, { signal });
  canvas.addEventListener('keydown', event => {
    if (!galaxy || !['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    reveal();
  }, { signal });

  closeCard.addEventListener('click', () => setGift(false), { signal });
  card.addEventListener('cancel', event => {
    event.preventDefault();
    setGift(false);
  }, { signal });
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && giftOpen) {
      event.preventDefault();
      setGift(false);
    }
  }, { signal });

  function pointAt(event) {
    if (galaxy || morphProgress > 0.65) return;
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width * 2 - 1;
    const y = 1 - (event.clientY - rect.top) / rect.height * 2;
    const halfWidth = (camera.right - camera.left) / (2 * camera.zoom);
    const halfHeight = (camera.top - camera.bottom) / (2 * camera.zoom);
    pointer.set(x * halfWidth, y * halfHeight);
    if (Math.abs(uniforms.uPush.value) < 0.02) uniforms.uPointer.value.copy(pointer);
    pointerActive = Math.abs(x) <= 1 && Math.abs(y) <= 1;
  }

  function pick(event) {
    const rect = canvas.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom) return;
    if (galaxy) {
      reveal();
      return;
    }
    if (morphProgress > 0.09) return;
    const shift = uniforms.uLayout.value;
    const pixelsPerUnit = rect.height * camera.zoom / (camera.top - camera.bottom);
    const minimumRadius = event.pointerType === 'touch' ? 13 : 8;
    let bestSpot;
    let bestScore = Infinity;

    for (const spot of anchors) {
      if (spot.action !== 'gift' &&
        spot.center.x * camera.position.x + spot.center.z * camera.position.z < 0) continue;
      projected.copy(spot.center).project(camera);
      if (Math.abs(projected.z) > 1) continue;
      const treeWeight = 1 - uniforms.uMorph.value;
      const x = rect.left + (projected.x + 1) * rect.width / 2 + shift.x * pixelsPerUnit * treeWeight;
      const y = rect.top + (1 - projected.y) * rect.height / 2 - shift.y * pixelsPerUnit * treeWeight;
      const radius = Math.max(minimumRadius, pixelsPerUnit * spot.radius);
      const normalizedDistance = Math.hypot(event.clientX - x, event.clientY - y) / radius;
      const score = normalizedDistance + 0.09 * (projected.z + 1);
      if (normalizedDistance >= 1 || score >= bestScore) continue;
      bestScore = score;
      bestSpot = spot;
    }
    if (bestSpot) actions[bestSpot.action](bestSpot);
  }

  function pointerDown(event) {
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, moved: false });
    if (pointers.size > 1) multiTouch = true;
    pointerActive = false;
    if (event.pointerType === 'touch' && !multiTouch) pointAt(event);
  }

  function movedTooFar(event, press) {
    const events = event.getCoalescedEvents?.() ?? [];
    return [...events, event].some(point =>
      Math.hypot(point.clientX - press.x, point.clientY - press.y) >= tapDistance
    );
  }

  function pointerMove(event) {
    const press = pointers.get(event.pointerId);
    if (!press) {
      if (pointers.size === 0 && event.buttons === 0 && event.pointerType !== 'touch') pointAt(event);
      return;
    }

    press.moved ||= movedTooFar(event, press);
    const singleTouch = event.pointerType === 'touch' && pointers.size === 1;
    if (singleTouch && !multiTouch) pointAt(event);
    // OrbitControls receives all presses and releases, and moves only for deliberate rotation or pinch.
    if (!multiTouch && !press.moved) event.stopImmediatePropagation();
  }

  function endPress(event, canTap) {
    const press = pointers.get(event.pointerId);
    if (!press) return;
    pointers.delete(event.pointerId);
    if (canTap && event.button === 0 && !multiTouch && !press.moved && !movedTooFar(event, press)) {
      unlockAudioSync();
      pick(event);
    }
    if (pointers.size === 0) {
      multiTouch = false;
      pointerActive = false;
    }
  }

  const capture = { capture: true, signal };
  canvas.addEventListener('pointerdown', pointerDown, capture);
  canvas.addEventListener('pointermove', pointerMove, capture);
  canvas.addEventListener('pointerup', event => endPress(event, true), capture);
  canvas.addEventListener('pointercancel', event => endPress(event, false), capture);
  canvas.addEventListener('lostpointercapture', event => endPress(event, false), capture);
  canvas.addEventListener('pointerleave', () => { pointerActive = false; }, { signal });
  canvas.addEventListener('wheel', () => {
    for (const press of pointers.values()) press.moved = true;
    pointerActive = false;
  }, { signal, passive: true });

  function update(delta) {
    const reduced = motion.matches;
    uniforms.uMotion.value += delta;
    const direction = galaxy ? 1 : -1;
    morphProgress = THREE.MathUtils.clamp(morphProgress + direction * delta / (reduced ? 0.32 : 1.45), 0, 1);
    uniforms.uMorph.value = THREE.MathUtils.smoothstep(morphProgress, 0, 1);

    const push = uniforms.uPush;
    const target = pointerActive ? (reduced ? 0.16 : 1) : 0;
    uniforms.uPointer.value.lerp(pointer, 1 - Math.exp(-delta * 23));
    pushVelocity += ((target - push.value) * 157 - pushVelocity * 16) * delta;
    push.value += pushVelocity * delta;

    const lid = uniforms.uLid;
    const targetAngle = giftOpen ? Math.PI * 0.60 : 0;
    lid.value = THREE.MathUtils.damp(lid.value, targetAngle, reduced ? 22 : 7, delta);
    if (Math.abs(lid.value - targetAngle) < 0.001) lid.value = targetAngle;

    bells.forEach((uniform, index) => {
      const age = uniforms.uMotion.value - bellStarts[index];
      uniform.value = age >= 0 && age < 2.4
        ? Math.sin(age * 15) * Math.exp(-age * 1.65) * (reduced ? 0.09 : 0.38)
        : 0;
    });
    for (const { age, points } of dust) {
      if (!points.visible) continue;
      age.value += delta * (reduced ? 1.8 : 1);
      if (age.value >= 2.4) points.visible = false;
    }
  }

  return {
    update,
    dispose() {
      listeners.abort();
      setGift(false);
      returnGalaxy.hidden = true;
    }
  };
}
