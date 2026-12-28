(() => {
  const guide = document.querySelector('.vita-guide');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const layer = document.querySelector('#mice');
  const guideSound = document.querySelector('#guide-sound');
  const mouseSound = document.querySelector('#mouse-sound');
  const controls = document.querySelector('#mouse-controls');
  const tilt = document.querySelector('#mouse-tilt');
  const status = document.querySelector('#tilt-status');
  const gravity = 1800;
  let gx = 0, gy = gravity;
  const mice = [];
  const step = 1 / 120;
  const maxSpeed = 1400;
  let width, height, radius;
  let frame, lastTime, quietTime;

  function wake() {
    quietTime = 0;
    if (frame) return;
    lastTime = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function resize() {
    width = layer.clientWidth;
    height = layer.clientHeight;
    radius = width < 550 ? 24 : 28;
    for (const mouse of mice) mouse.img.height = radius * 2;
    if (mice.length) wake();
  }

  function playSound(sound) {
    sound.currentTime = 0;
    sound.play().catch(error => {
      // A rapid second tap can interrupt playback; muted browsers may also refuse it.
      if (error.name !== 'AbortError' && error.name !== 'NotAllowedError') console.warn(error);
    });
  }

  function enableDrag(mouse) {
    const img = mouse.img;
    img.addEventListener('pointerdown', event => {
      if (event.button !== 0 || mouse.drag) return;
      img.setPointerCapture(event.pointerId);
      mouse.drag = {
        id: event.pointerId,
        startX: event.clientX, startY: event.clientY, moved: false,
        dx: event.clientX - mouse.x, dy: event.clientY - mouse.y,
        x: mouse.x, y: mouse.y, time: event.timeStamp, vx: 0, vy: 0
      };
      mouse.vx = mouse.vy = mouse.spin = 0;
      wake();
    });
    img.addEventListener('pointermove', event => {
      const drag = mouse.drag;
      if (drag?.id !== event.pointerId) return;
      if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 8) {
        drag.moved = true;
      }
      const x = event.clientX - drag.dx, y = event.clientY - drag.dy;
      const dt = Math.max(8, event.timeStamp - drag.time) / 1000;
      drag.vx = (x - drag.x) / dt;
      drag.vy = (y - drag.y) / dt;
      drag.x = x;
      drag.y = y;
      drag.time = event.timeStamp;
      wake();
    });
    img.addEventListener('pointerup', event => {
      const drag = mouse.drag;
      if (drag?.id === event.pointerId && !drag.moved) playSound(mouseSound);
    });
    img.addEventListener('lostpointercapture', event => {
      const drag = mouse.drag;
      if (drag?.id !== event.pointerId) return;
      mouse.drag = null;
      const throwMouse = !reduceMotion.matches && event.timeStamp - drag.time < 80;
      mouse.vx = throwMouse ? drag.vx : 0;
      mouse.vy = throwMouse ? drag.vy : 0;
      if (throwMouse) {
        const torque = drag.dx * drag.vy - drag.dy * drag.vx;
        mouse.spin = Math.max(-12, Math.min(12, torque / (radius * radius) + drag.vx / 140));
      }
      wake();
    });
  }

  function drop() {
    if (!mice.length) resize();
    // Keep long click streaks bounded without removing a held mouse.
    if (mice.length >= 32) {
      const index = mice.findIndex(mouse => !mouse.drag);
      if (index < 0) return;
      mice.splice(index, 1)[0].img.remove();
    }
    playSound(guideSound);
    const img = new Image();
    img.src = 'img/mascot.png';
    img.alt = '';
    img.height = radius * 2;
    img.draggable = false;
    const mouse = {
      img, x: width * (0.2 + Math.random() * 0.6),
      y: reduceMotion.matches ? height - radius : -radius,
      vx: reduceMotion.matches ? 0 : Math.random() * 180 - 90, vy: 0,
      angle: 0,
      spin: reduceMotion.matches ? 0 : (Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 5),
      drag: null, entered: false
    };
    enableDrag(mouse);
    mice.push(mouse);
    draw(mouse);
    layer.append(img);
    controls.hidden = false;
    wake();
  }

  function move(m) {
    m.prevX = m.x;
    m.prevY = m.y;
    if (m.drag) {
      // Move the held body through the scene, so a throw cannot skip a neighbour.
      const dx = m.drag.x - m.x, dy = m.drag.y - m.y;
      const rate = 1 / Math.max(step, Math.hypot(dx, dy) / maxSpeed);
      m.vx = dx * rate;
      m.vy = dy * rate;
    } else {
      // New arrivals must clear the top edge even when the phone is upside down.
      const flat = m.entered && !gx && !gy;
      const damping = flat ? 0.96 : 0.998;
      m.vx = (m.vx + gx * step) * damping;
      m.vy = (m.vy + (m.entered ? gy : gravity) * step) * damping;
      m.spin *= flat ? 0.96 : 0.994;
      m.angle += m.spin * step;
      const speed = Math.hypot(m.vx, m.vy);
      if (speed > maxSpeed) {
        m.vx *= maxSpeed / speed;
        m.vy *= maxSpeed / speed;
      }
    }
    m.x += m.vx * step;
    m.y += m.vy * step;
  }

  // The contact normal points from the mouse towards the edge. Tangential
  // motion turns into rolling, with the same response on all four edges.
  function wall(m, nx, ny, depth) {
    m.x -= nx * depth;
    m.y -= ny * depth;
    const speed = m.vx * nx + m.vy * ny;
    if (speed <= 0 || m.drag) return;
    const along = m.vx * ny - m.vy * nx;
    const impulse = speed > 70 ? speed * 1.48 : speed;
    m.vx -= impulse * nx + along * ny * 0.06;
    m.vy -= impulse * ny - along * nx * 0.06;
    const roll = Math.max(-14, Math.min(14, along / radius));
    m.spin += (roll - m.spin) * 0.18;
  }

  function constrain(m) {
    if (m.x < radius) wall(m, -1, 0, radius - m.x);
    if (m.x > width - radius) wall(m, 1, 0, m.x + radius - width);
    if (m.y > height - radius) wall(m, 0, 1, m.y + radius - height);
    if (m.y >= radius || m.drag) m.entered = true;
    if (m.entered && m.y < radius) wall(m, 0, -1, radius - m.y);
  }

  function collide(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const squared = dx * dx + dy * dy;
    if (squared >= 4 * radius * radius || (a.drag && b.drag)) return;
    const distance = Math.sqrt(squared);
    const nx = distance ? dx / distance : 1, ny = distance ? dy / distance : 0;
    const share = a.drag || b.drag ? 1 : 0.5;
    const push = (2 * radius - distance) * share;
    const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    const impulse = Math.max(0, closing) * share * (closing > 70 ? 1.45 : 1);
    const slip = (a.vx - b.vx) * ny - (a.vy - b.vy) * nx - radius * (a.spin + b.spin);
    const friction = Math.max(-impulse, Math.min(impulse, slip * share)) * 0.2;
    if (!a.drag) {
      a.x -= nx * push;
      a.y -= ny * push;
      a.vx -= nx * impulse + ny * friction;
      a.vy -= ny * impulse - nx * friction;
      a.spin += friction / radius;
    }
    if (!b.drag) {
      b.x += nx * push;
      b.y += ny * push;
      b.vx += nx * impulse + ny * friction;
      b.vy += ny * impulse - nx * friction;
      b.spin += friction / radius;
    }
  }

  function draw(m) {
    const angle = reduceMotion.matches ? 0 : m.angle;
    m.img.style.transform = `translate(${m.x - radius}px, ${m.y - radius}px) rotate(${angle}rad)`;
  }

  function tick(now) {
    // Fixed substeps keep collisions consistent across display refresh rates.
    if (now - lastTime > 50) lastTime = now - 50;
    while (now - lastTime >= step * 1000) {
      for (const mouse of mice) move(mouse);
      for (let pass = 0; pass < 4; pass++) {
        for (let i = 0; i < mice.length; i++) {
          for (let j = i + 1; j < mice.length; j++) collide(mice[i], mice[j]);
          constrain(mice[i]);
        }
      }
      lastTime += step * 1000;
      const moving = mice.some(m => Math.abs(m.spin) > 0.08 || Math.abs(m.x - m.prevX) + Math.abs(m.y - m.prevY) > 0.02);
      quietTime = moving ? 0 : quietTime + step;
    }
    for (const mouse of mice) draw(mouse);
    frame = quietTime < 0.25 ? requestAnimationFrame(tick) : null;
  }

  let tiltSession, sensorTimeout, messageTimeout;
  let beta, gamma;
  tilt.hidden = navigator.maxTouchPoints === 0 && !matchMedia('(any-pointer: coarse)').matches;

  function stopTilt(message = '') {
    tiltSession?.abort();
    tiltSession = null;
    clearTimeout(sensorTimeout);
    clearTimeout(messageTimeout);
    beta = gamma = undefined;
    tilt.setAttribute('aria-pressed', 'false');
    tilt.textContent = '重力感应';
    status.textContent = message;
    if (message) messageTimeout = setTimeout(() => { status.textContent = ''; }, 3500);
    gx = 0;
    gy = gravity;
    if (mice.length) wake();
  }

  function updateGravity() {
    if (beta === undefined) return;
    // Project gravity onto the device, then rotate into screen coordinates.
    const radians = Math.PI / 180;
    const angle = (screen.orientation?.angle ?? window.orientation ?? 0) * radians;
    const x = Math.sin(gamma * radians) * Math.cos(beta * radians);
    const y = Math.sin(beta * radians);
    const horizontal = x * Math.cos(angle) + y * Math.sin(angle);
    const vertical = y * Math.cos(angle) - x * Math.sin(angle);
    // Ignore small sensor fluctuations so a resting pile can sleep.
    const ax = Math.abs(horizontal) < 0.035 ? 0 : horizontal * gravity;
    const ay = Math.abs(vertical) < 0.035 ? 0 : vertical * gravity;
    if (Math.abs(ax - gx) < 24 && Math.abs(ay - gy) < 24) return;
    gx = ax;
    gy = ay;
    wake();
  }

  function onOrientation(event) {
    if (!Number.isFinite(event.beta) || !Number.isFinite(event.gamma)) return;
    if (beta === undefined) {
      clearTimeout(sensorTimeout);
      tilt.setAttribute('aria-pressed', 'true');
      tilt.textContent = '感应已开';
    }
    beta = event.beta;
    gamma = event.gamma;
    updateGravity();
  }

  tilt.addEventListener('click', async () => {
    if (tiltSession) return stopTilt();
    if (!window.isSecureContext) return stopTilt('请用 HTTPS 打开页面以启用重力感应');
    if (!window.DeviceOrientationEvent) return stopTilt('当前浏览器不支持重力感应');
    tiltSession = new AbortController();
    const { signal } = tiltSession;
    status.textContent = '';
    tilt.textContent = '连接中…';
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      let permission;
      try {
        permission = await DeviceOrientationEvent.requestPermission();
      } catch {
        if (!signal.aborted) stopTilt('无法访问方向传感器，请检查浏览器权限');
        return;
      }
      if (signal.aborted) return;
      if (permission !== 'granted') return stopTilt('未授权重力感应，鼠鼠仍会向下掉落');
    }
    window.addEventListener('deviceorientation', onOrientation, { signal });
    if (screen.orientation) screen.orientation.addEventListener('change', updateGravity, { signal });
    else window.addEventListener('orientationchange', updateGravity, { signal });
    sensorTimeout = setTimeout(() => stopTilt('未收到感应数据，请检查设备和浏览器权限'), 3000);
  });

  function reset() {
    cancelAnimationFrame(frame);
    frame = null;
    mice.length = 0;
    layer.replaceChildren();
    controls.hidden = true;
    stopTilt();
  }

  guide.addEventListener('click', drop);
  document.querySelector('#clear-mice').addEventListener('click', reset);
  window.addEventListener('resize', () => {
    if (mice.length) resize();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && mice.length) reset();
  });
})();
