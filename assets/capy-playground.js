(() => {
  'use strict';

  const ATLAS_COLS = 12;
  const ATLAS_ROWS = 10;
  const REF_SIZE = 128;

  const ANIMS = {
    front:     { start: 0,   count: 1, ground: 116 },
    frontSide: { start: 1,   count: 1, ground: 116 },
    side:      { start: 2,   count: 1, ground: 116 },
    walk:      { start: 3,   count: 8, ground: 116 },
    run:       { start: 11,  count: 8, ground: 116 },
    sprint:    { start: 19,  count: 8, ground: 116 },
    jump:      { start: 27,  count: 7, ground: 116 },
    fall:      { start: 34,  count: 9, ground: 116 },
    push:      { start: 43,  count: 6, ground: 116 },
    sit:       { start: 49,  count: 1, ground: 116 },
    love:      { start: 50,  count: 9, ground: 116 },
    wave:      { start: 59,  count: 9, ground: 116 },
    hoist:     { start: 68,  count: 9, ground: 116 },
    sleep:     { start: 77,  count: 9, ground: 116 },
    dizzy:     { start: 86,  count: 9, ground: 116 },
    point:     { start: 95,  count: 9, ground: 116 },
    carry:     { start: 104, count: 5, ground: 116, angles: [-18, -9, 0, 9, 18] },
  };

  const HEART_COLORS = ['#f45880', '#ff7b54', '#ffd166', '#c084fc', '#bef264'];

  function init() {
    const region = document.querySelector('.capy-scene-region');
    const hero = document.querySelector('.hero');
    if (!region || !hero) return;

    const layer = region.querySelector('.capy-layer');
    const sprite = region.querySelector('.capy-sprite');
    const shadow = region.querySelector('.capy-shadow');
    const hitbox = region.querySelector('.capy-hitbox');
    if (!layer || !sprite || !shadow || !hitbox) return;

    const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const atlasImg = new Image();
    atlasImg.src = './assets/capy-atlas.webp';
    atlasImg.onload = () => {
      layer.setAttribute('data-live', 'true');
      applySpriteSize();
      render();
    };

    // Metrics
    let D = 148;
    let E = D / REF_SIZE;
    let W = hero.clientWidth || 800;
    let H = hero.clientHeight || 500;
    let floorY = H - 14;

    // Physics state
    let x = W * 0.56;
    let y = floorY;
    let vx = 0;
    let vy = 0;
    let facing = -1;
    let mode = 'idle'; // idle | move | jump | fall | slide | sit | sleep | wake | love | wave | hoist | dizzy | point | hello | push | carry | airborne
    let animName = 'side';
    let frameIdx = 0;
    let animTimer = 0;
    let walkPhase = 0;

    // AI & Interaction
    let aiQueue = ['walk', 'wave'];
    let aiCooldown = 1.6;
    let targetX = null;
    let targetSpeedMode = 'walk';
    let onArriveAction = null;

    let cursorInside = false;
    let cursorX = x;
    let cursorMovedAt = performance.now();
    let hoveringCapy = false;
    let hoveredBtn = null;
    let currentPlatform = null;

    // Drag / Throw / Dizzy
    let dragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let dragActivated = false;
    let pointerId = null;
    let grabOffsetX = 0;
    let grabOffsetY = 0;
    let handVx = 0;
    let handVy = 0;
    let lastHandX = 0;
    let lastHandY = 0;
    let lastHandT = 0;
    let pendulumAngle = 0;
    let pendulumVel = 0;
    let shakeCount = 0;
    let lastShakeDir = 0;
    let shakeWindowStart = 0;
    let pendingDizzy = false;
    let airPeakY = floorY;
    let dizzyTimer = 0;
    let dizzyDir = 1;
    let dizzyFlipTimer = 0;
    let modeEndTimer = 0;
    let sitThenSleep = false;

    // Petting
    let petCount = 0;
    let lastPetAt = 0;

    // Loop control
    let isInView = true;
    let isPageVisible = document.visibilityState === 'visible';
    let rafId = null;
    let idleTimeoutId = null;
    let lastTime = performance.now();

    function clamp(v, min, max) {
      return Math.max(min, Math.min(max, v));
    }

    function readMetrics() {
      const cs = getComputedStyle(region);
      const sizeVal = parseFloat(cs.getPropertyValue('--capy-size')) || 148;
      const floorOff = parseFloat(cs.getPropertyValue('--capy-floor-offset')) || 14;
      D = sizeVal;
      E = D / REF_SIZE;
      W = hero.clientWidth || 800;
      H = hero.clientHeight || 500;
      floorY = H - floorOff;
      if (y > floorY) y = floorY;
      x = clamp(x, D * 0.42, W - D * 0.42);
      applySpriteSize();
    }

    function applySpriteSize() {
      if (layer.getAttribute('data-live') === 'true') {
        sprite.style.backgroundSize = `${ATLAS_COLS * D}px ${ATLAS_ROWS * D}px`;
      }
    }

    function getPlatforms() {
      const heroRect = hero.getBoundingClientRect();
      const selectors = [
        'h1',
        '.btn-store:not(.coming-soon)',
        '.mockup-w11',
        '.mockup-phone',
      ];
      const plats = [];
      selectors.forEach((sel) => {
        hero.querySelectorAll(sel).forEach((el) => {
          const r = el.getBoundingClientRect();
          if (r.width > 30 && r.height > 12) {
            const top = r.top - heroRect.top;
            if (top > 18 && top < floorY - 12) {
              plats.push({
                el,
                left: r.left - heroRect.left + 10,
                right: r.right - heroRect.left - 10,
                top,
                centerX: (r.left + r.right) * 0.5 - heroRect.left,
              });
            }
          }
        });
      });
      return plats;
    }

    function spawnHearts(count, level) {
      const palette = HEART_COLORS.slice(0, Math.min(HEART_COLORS.length, 1 + Math.floor(level / 2)));
      for (let i = 0; i < count; i++) {
        const heart = document.createElement('span');
        heart.className = 'capy-heart-particle';
        heart.textContent = '❤';
        const color = palette[(level + i) % palette.length];
        heart.style.color = color;
        heart.style.fontSize = `${14 + Math.min(10, level * 1.2) + Math.random() * 4}px`;
        heart.style.left = `${x + (Math.random() - 0.5) * D * 0.55}px`;
        heart.style.top = `${y - D * 0.65 + (Math.random() - 0.5) * 14}px`;
        heart.style.setProperty('--dx', `${(Math.random() - 0.5) * 56}px`);
        heart.style.animationDelay = `${i * 75}ms`;
        layer.appendChild(heart);
        heart.addEventListener('animationend', () => heart.remove(), { once: true });
      }
    }

    function setAnim(name, idx = 0) {
      animName = name;
      const info = ANIMS[name] || ANIMS.side;
      frameIdx = idx % info.count;
    }

    function pickWeighted(items) {
      let total = 0;
      for (const it of items) total += it.w;
      let r = Math.random() * total;
      for (const it of items) {
        r -= it.w;
        if (r <= 0) return it.id;
      }
      return items[items.length - 1].id;
    }

    function triggerAIAction() {
      if (prefersReduced || dragging || hoveringCapy || hoveredBtn || cursorInside) return;

      const next = aiQueue.length > 0 ? aiQueue.shift() : pickWeighted([
        { id: 'walk', w: 3.2 },
        { id: 'run', w: 1.5 },
        { id: 'sprint', w: 0.6 },
        { id: 'sit', w: 2.2 },
        { id: 'sleep_cycle', w: 1.4 },
        { id: 'wave', w: 1.5 },
        { id: 'jump', w: 1.1 },
        { id: 'hoist', w: 0.9 },
        { id: 'love', w: 0.7 },
        { id: 'cta', w: 0.7 },
      ]);

      if (next === 'walk' || next === 'run' || next === 'sprint') {
        const margin = D * 0.55;
        targetX = margin + Math.random() * Math.max(40, W - margin * 2);
        targetSpeedMode = next;
        onArriveAction = (next === 'sprint' && Math.random() < 0.3) ? 'slide' : null;
        mode = 'move';
      } else if (next === 'cta') {
        const btns = hero.querySelectorAll('.btn-store:not(.coming-soon)');
        if (btns.length > 0) {
          const heroRect = hero.getBoundingClientRect();
          const b = btns[Math.floor(Math.random() * btns.length)].getBoundingClientRect();
          targetX = (b.left + b.right) * 0.5 - heroRect.left;
          targetSpeedMode = 'walk';
          onArriveAction = 'point';
          mode = 'move';
        } else {
          aiCooldown = 0.8;
        }
      } else if (next === 'jump') {
        startJump(0);
      } else if (next === 'sit') {
        mode = 'sit';
        sitThenSleep = Math.random() < 0.45;
        setAnim('sit', 0);
        modeEndTimer = 2.4 + Math.random() * 1.4;
      } else if (next === 'sleep_cycle') {
        mode = 'sit';
        sitThenSleep = true;
        setAnim('sit', 0);
        modeEndTimer = 1.6;
      } else if (next === 'wave' || next === 'hoist' || next === 'love') {
        mode = next;
        setAnim(next, 0);
        animTimer = 0;
        modeEndTimer = next === 'love' ? 2.0 : 1.4;
      }
    }

    function startJump(vxBoost) {
      if (y < floorY - 2 && !currentPlatform) return;
      currentPlatform = null;
      vy = -820 * E;
      vx = vxBoost;
      airPeakY = y;
      mode = 'jump';
      setAnim('jump', 0);
      animTimer = 0;
    }

    function scheduleWakeIfIdle() {
      if (idleTimeoutId) {
        clearTimeout(idleTimeoutId);
        idleTimeoutId = null;
      }
      if (!isInView || !isPageVisible || prefersReduced) return;
      if (mode === 'idle' && !cursorInside && !hoveringCapy && !hoveredBtn && !dragging) {
        idleTimeoutId = setTimeout(() => {
          idleTimeoutId = null;
          triggerAIAction();
          ensureRunning();
        }, (1.4 + Math.random() * 1.6) * 1000);
      }
    }

    function step(now) {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (!isInView || !isPageVisible) {
        rafId = null;
        return;
      }

      updatePhysics(dt, now);
      render();

      if (shouldKeepLooping()) {
        rafId = requestAnimationFrame(step);
      } else {
        rafId = null;
        scheduleWakeIfIdle();
      }
    }

    function shouldKeepLooping() {
      if (prefersReduced) return false;
      if (dragging || mode !== 'idle') return true;
      if (cursorInside || hoveringCapy || hoveredBtn) return true;
      return false;
    }

    function ensureRunning() {
      if (prefersReduced) return;
      if (!rafId && isInView && isPageVisible) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(step);
      }
    }

    function updatePhysics(dt, now) {
      // Cursor idle -> sit -> sleep
      if (cursorInside && mode === 'idle' && !hoveringCapy && !hoveredBtn && !dragging) {
        if (now - cursorMovedAt > 4000) {
          mode = 'sit';
          sitThenSleep = true;
          setAnim('sit', 0);
          modeEndTimer = 1.4;
        }
      }

      // Hovered CTA button -> calmly walk to it and point
      if (hoveredBtn && !dragging && mode !== 'airborne' && mode !== 'dizzy') {
        const heroRect = hero.getBoundingClientRect();
        const r = hoveredBtn.getBoundingClientRect();
        const btnCenterX = (r.left + r.right) * 0.5 - heroRect.left;
        if (Math.abs(x - btnCenterX) > 16 * E) {
          targetX = btnCenterX;
          targetSpeedMode = 'run';
          onArriveAction = 'point';
          mode = 'move';
        } else if (mode !== 'point') {
          vx = 0;
          mode = 'point';
          setAnim('point', 0);
          animTimer = 0;
        }
      }

      // Carrying / Dragging
      if (dragging && dragActivated) {
        const springK = 32;
        const damping = 7.0;
        const targetAngle = clamp(handVx * 0.02, -22, 22);
        const accel = (targetAngle - pendulumAngle) * springK - pendulumVel * damping;
        pendulumVel += accel * dt;
        pendulumAngle = clamp(pendulumAngle + pendulumVel * dt, -24, 24);

        const angles = ANIMS.carry.angles;
        let bestIdx = 2;
        let bestDiff = 999;
        for (let i = 0; i < angles.length; i++) {
          const d = Math.abs(angles[i] - pendulumAngle);
          if (d < bestDiff) {
            bestDiff = d;
            bestIdx = i;
          }
        }
        setAnim('carry', bestIdx);
        return;
      }

      // Airborne / Jump / Fall physics
      if (mode === 'airborne' || mode === 'jump' || mode === 'fall') {
        const prevY = y;
        if (y < airPeakY) airPeakY = y;

        vy += 2400 * E * dt;
        vx *= Math.exp(-0.8 * dt);
        x += vx * dt;
        y += vy * dt;

        // Walls
        const minX = D * 0.42;
        const maxX = W - D * 0.42;
        if (x < minX) {
          x = minX;
          vx = Math.abs(vx) * 0.45;
          facing = 1;
        } else if (x > maxX) {
          x = maxX;
          vx = -Math.abs(vx) * 0.45;
          facing = -1;
        }

        // Ceiling
        const minY = D * 0.25;
        if (y < minY) {
          y = minY;
          vy = Math.abs(vy) * 0.3;
        }

        // Elevated platforms landing check when falling
        if (vy > 0) {
          const plats = getPlatforms();
          // Sort highest platform first so she lands on the topmost surface she hits
          plats.sort((a, b) => a.top - b.top);
          for (const p of plats) {
            if (x >= p.left && x <= p.right && prevY <= p.top + 8 && y >= p.top) {
              const dropHeight = p.top - airPeakY;
              const impactVy = vy;
              y = p.top;
              vy = 0;
              vx = 0;
              currentPlatform = p.el;
              onLand(dropHeight, impactVy);
              return;
            }
          }
        }

        // Floor landing
        if (y >= floorY) {
          const dropHeight = floorY - airPeakY;
          const impactVy = vy;
          y = floorY;
          vy = 0;
          vx = 0;
          currentPlatform = null;
          onLand(dropHeight, impactVy);
          return;
        }

        if (mode === 'jump') {
          animTimer += dt;
          const idx = Math.min(ANIMS.jump.count - 1, Math.floor(animTimer * 10));
          setAnim('jump', idx);
          if (vy > 100 * E) {
            mode = 'fall';
            setAnim('fall', 0);
            animTimer = 0;
          }
        } else {
          animTimer += dt;
          setAnim('fall', Math.floor(animTimer * 9) % ANIMS.fall.count);
        }
        return;
      }

      // Keep synced with currentPlatform or fall off if outside its bounds!
      if (currentPlatform) {
        const heroRect = hero.getBoundingClientRect();
        const r = currentPlatform.getBoundingClientRect();
        const left = r.left - heroRect.left + 10;
        const right = r.right - heroRect.left - 10;
        const top = r.top - heroRect.top;
        if (r.width <= 0 || top <= 18 || top >= floorY - 12 || x < left || x > right) {
          currentPlatform = null;
          airPeakY = y;
          mode = 'fall';
          vy = 0;
          return;
        }
        y = top;
      }

      // Dizzy: crooked / wrong walking with stars!
      if (mode === 'dizzy') {
        dizzyTimer -= dt;
        dizzyFlipTimer -= dt;
        animTimer += dt;

        if (dizzyFlipTimer <= 0) {
          dizzyDir = Math.random() < 0.7 ? -dizzyDir : dizzyDir;
          dizzyFlipTimer = 0.45 + Math.random() * 0.4;
        }
        facing = dizzyDir;
        const wobbleSpeed = (42 + Math.sin(animTimer * 7) * 24) * E;
        x += dizzyDir * wobbleSpeed * dt;

        const minX = D * 0.42;
        const maxX = W - D * 0.42;
        if (x <= minX) { x = minX; dizzyDir = 1; }
        if (x >= maxX) { x = maxX; dizzyDir = -1; }

        setAnim('dizzy', Math.floor(animTimer * 7) % ANIMS.dizzy.count);
        if (dizzyTimer <= 0) {
          mode = 'idle';
          setAnim('side', 0);
        }
        return;
      }

      // Horizontal movement (calm & unhurried!)
      if (mode === 'move' && targetX !== null) {
        const dx = targetX - x;
        const dist = Math.abs(dx);
        const dir = dx >= 0 ? 1 : -1;
        const maxSpeed = (targetSpeedMode === 'sprint' ? 165 : targetSpeedMode === 'run' ? 105 : 48) * E;
        const accel = 420 * E;
        const decel = 680 * E;

        if (dist <= 6 * E) {
          x = targetX;
          vx = 0;
          targetX = null;
          if (onArriveAction === 'slide') {
            mode = 'slide';
            vx = dir * 130 * E;
            setAnim('fall', 0);
            modeEndTimer = 0.45;
          } else if (onArriveAction === 'point') {
            mode = 'point';
            setAnim('point', 0);
            animTimer = 0;
            modeEndTimer = hoveredBtn ? 999 : 1.6;
          } else if (onArriveAction === 'jump') {
            startJump(0);
          } else {
            mode = 'idle';
            setAnim('side', 0);
          }
          onArriveAction = null;
        } else {
          facing = dir;
          const stopDist = (vx * vx) / (2 * decel);
          if (dist <= stopDist) {
            vx -= Math.sign(vx) * Math.min(Math.abs(vx), decel * dt);
          } else {
            vx = clamp(vx + dir * accel * dt, -maxSpeed, maxSpeed);
          }
          x = clamp(x + vx * dt, D * 0.42, W - D * 0.42);

          const speedMult = targetSpeedMode === 'sprint' ? 14.5 : targetSpeedMode === 'run' ? 10.5 : 6.5;
          walkPhase += dt * Math.max(4, (Math.abs(vx) / Math.max(1, maxSpeed)) * speedMult);
          const anim = ANIMS[targetSpeedMode];
          setAnim(targetSpeedMode, Math.floor(walkPhase) % anim.count);
        }
        return;
      }

      // Slide
      if (mode === 'slide') {
        vx *= Math.exp(-5.0 * dt);
        x = clamp(x + vx * dt, D * 0.42, W - D * 0.42);
        modeEndTimer -= dt;
        animTimer += dt;
        setAnim('fall', Math.floor(animTimer * 8) % ANIMS.fall.count);
        if (modeEndTimer <= 0) {
          vx = 0;
          mode = 'idle';
          setAnim('side', 0);
        }
        return;
      }

      // Sit -> Sleep -> Wake cycle
      if (mode === 'sit') {
        modeEndTimer -= dt;
        if (modeEndTimer <= 0) {
          if (sitThenSleep) {
            sitThenSleep = false;
            mode = 'sleep';
            animTimer = 0;
            modeEndTimer = 4.5 + Math.random() * 2.5;
            setAnim('sleep', 0);
          } else {
            mode = 'idle';
            setAnim('side', 0);
          }
        }
        return;
      }

      if (mode === 'sleep') {
        animTimer += dt;
        setAnim('sleep', Math.floor(animTimer / 0.28) % ANIMS.sleep.count);
        if (!cursorInside) {
          modeEndTimer -= dt;
          if (modeEndTimer <= 0) {
            mode = 'wake';
            animTimer = 0;
            modeEndTimer = 0.75;
            setAnim('sit', 0);
          }
        }
        return;
      }

      if (mode === 'wake') {
        modeEndTimer -= dt;
        if (modeEndTimer <= 0) {
          mode = 'idle';
          setAnim('side', 0);
        }
        return;
      }

      // Hello (smooth wave, no rapid eye blinking)
      if (mode === 'hello') {
        animTimer += dt;
        setAnim('wave', Math.floor(animTimer * 7) % ANIMS.wave.count);
        return;
      }

      if (mode === 'point') {
        animTimer += dt;
        setAnim('point', Math.floor(animTimer / 0.16) % ANIMS.point.count);
        if (!hoveredBtn) {
          modeEndTimer -= dt;
          if (modeEndTimer <= 0) {
            mode = 'idle';
            setAnim('side', 0);
          }
        }
        return;
      }

      if (mode === 'wave' || mode === 'hoist' || mode === 'love') {
        animTimer += dt;
        modeEndTimer -= dt;
        if (mode === 'love') {
          setAnim('love', Math.floor(animTimer / 0.16) % ANIMS.love.count);
        } else if (mode === 'wave') {
          setAnim('wave', Math.floor(animTimer * 7) % ANIMS.wave.count);
        } else if (mode === 'hoist') {
          setAnim('hoist', Math.floor(animTimer * 6) % ANIMS.hoist.count);
        }
        if (modeEndTimer <= 0) {
          mode = 'idle';
          setAnim('side', 0);
        }
        return;
      }

      // Idle
      if (mode === 'idle' && !cursorInside && !hoveringCapy && !hoveredBtn) {
        aiCooldown -= dt;
        if (aiCooldown <= 0) {
          aiCooldown = 1.6 + Math.random() * 1.8;
          triggerAIAction();
        }
      }
    }

    function onLand(dropHeight, impactVy) {
      const hardFall = dropHeight > 130 * E || impactVy > 1050 * E;
      if (pendingDizzy || hardFall) {
        pendingDizzy = false;
        mode = 'dizzy';
        dizzyTimer = 3.2;
        dizzyDir = Math.random() < 0.5 ? -1 : 1;
        dizzyFlipTimer = 0.5;
        animTimer = 0;
        setAnim('dizzy', 0);
      } else {
        mode = 'idle';
        setAnim('side', 0);
      }
    }

    function render() {
      const info = ANIMS[animName] || ANIMS.side;
      const absFrame = info.start + frameIdx;
      const col = absFrame % ATLAS_COLS;
      const row = Math.floor(absFrame / ATLAS_COLS);

      if (layer.getAttribute('data-live') === 'true') {
        sprite.style.backgroundPosition = `${-col * D}px ${-row * D}px`;
      }

      let swayX = 0;
      if (mode === 'dizzy') {
        swayX = Math.sin(performance.now() * 0.009) * 5 * E;
      }

      const groundOffset = (info.ground / REF_SIZE) * D;
      const drawX = x - D * 0.5 + swayX;
      const drawY = y - groundOffset;
      const flip = facing > 0 && animName !== 'front' && animName !== 'love' && animName !== 'wave' && animName !== 'hoist'
        ? ' scaleX(-1)'
        : '';

      sprite.style.transform = `translate3d(${drawX.toFixed(1)}px, ${drawY.toFixed(1)}px, 0)${flip}`;
      sprite.setAttribute('data-mode', mode);

      // Shadow
      if (currentPlatform) {
        shadow.style.opacity = '0';
      } else {
        const heightAboveFloor = Math.max(0, floorY - y);
        const sScale = clamp(1 - heightAboveFloor / (2.5 * D), 0.3, 1);
        shadow.style.opacity = String(clamp(1 - heightAboveFloor / (3.2 * D), 0.25, 1));
        shadow.style.transform = `translate3d(${(x + swayX).toFixed(1)}px, ${(floorY - D * 0.05).toFixed(1)}px, 0) translateX(-50%) scale(${sScale.toFixed(3)})`;
      }
    }

    // --- Event Listeners ---
    hero.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' || prefersReduced) return;
      const rect = hero.getBoundingClientRect();
      cursorInside = true;
      cursorX = clamp(e.clientX - rect.left, D * 0.42, W - D * 0.42);
      cursorMovedAt = performance.now();

      if (dragging || hoveringCapy || hoveredBtn || mode === 'airborne' || mode === 'dizzy') return;

      if (mode === 'sleep' || mode === 'sit') {
        mode = 'wake';
        modeEndTimer = 0.4;
        setAnim('sit', 0);
        ensureRunning();
        return;
      }

      if (Math.abs(cursorX - x) > 46 * E) {
        targetX = cursorX;
        targetSpeedMode = Math.abs(cursorX - x) > 260 * E ? 'run' : 'walk';
        onArriveAction = null;
        mode = 'move';
        ensureRunning();
      }
    });

    hero.addEventListener('pointerleave', () => {
      cursorInside = false;
      scheduleWakeIfIdle();
    });

    // Touch tap on hero (outside links/buttons)
    hero.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' || prefersReduced) return;
      if (e.target.closest('a, button, .capy-hitbox')) return;
      const rect = hero.getBoundingClientRect();
      targetX = clamp(e.clientX - rect.left, D * 0.42, W - D * 0.42);
      targetSpeedMode = 'walk';
      onArriveAction = Math.random() < 0.5 ? 'jump' : null;
      mode = 'move';
      ensureRunning();
    });

    // Hover on Capy
    hitbox.addEventListener('pointerenter', () => {
      if (dragging || prefersReduced || mode === 'dizzy') return;
      hoveringCapy = true;
      vx = 0;
      targetX = null;
      mode = 'hello';
      animTimer = 0;
      setAnim('wave', 0);
      ensureRunning();
    });

    hitbox.addEventListener('pointerleave', () => {
      hoveringCapy = false;
      if (mode === 'hello') {
        mode = 'wave';
        animTimer = 0;
        modeEndTimer = 0.4;
      }
    });

    // Drag / Pet / Shake / Throw
    hitbox.addEventListener('pointerdown', (e) => {
      if (prefersReduced) return;
      e.preventDefault();
      e.stopPropagation();
      pointerId = e.pointerId;
      hitbox.setPointerCapture(pointerId);

      const rect = hero.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      dragging = true;
      dragActivated = false;
      dragStartX = px;
      dragStartY = py;
      grabOffsetX = x - px;
      grabOffsetY = y - py;
      lastHandX = px;
      lastHandY = py;
      lastHandT = performance.now();
      handVx = 0;
      handVy = 0;
      pendulumAngle = 0;
      pendulumVel = 0;
      shakeCount = 0;
      lastShakeDir = 0;
      shakeWindowStart = lastHandT;
      ensureRunning();
    });

    hitbox.addEventListener('pointermove', (e) => {
      if (!dragging || e.pointerId !== pointerId) return;
      const rect = hero.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      if (!dragActivated && Math.hypot(px - dragStartX, py - dragStartY) >= 6) {
        dragActivated = true;
        currentPlatform = null;
        mode = 'carry';
        document.documentElement.setAttribute('data-capy-carrying', 'true');
      }

      if (dragActivated) {
        const now = performance.now();
        const dt = Math.max(0.004, (now - lastHandT) / 1000);
        handVx = (px - lastHandX) / dt;
        handVy = (py - lastHandY) / dt;
        lastHandX = px;
        lastHandY = py;
        lastHandT = now;

        // Shake detection
        if (Math.abs(handVx) > 550 * E) {
          const dir = Math.sign(handVx);
          if (now - shakeWindowStart > 1200) {
            shakeCount = 0;
            shakeWindowStart = now;
          }
          if (dir !== lastShakeDir) {
            lastShakeDir = dir;
            shakeCount++;
            if (shakeCount >= 2) {
              pendingDizzy = true;
            }
          }
        }

        x = clamp(px + grabOffsetX, D * 0.42, W - D * 0.42);
        y = clamp(py + grabOffsetY, D * 0.25, floorY);
        airPeakY = y;
      }
    });

    function endDrag(e) {
      if (!dragging || (e && e.pointerId !== pointerId)) return;
      dragging = false;
      document.documentElement.removeAttribute('data-capy-carrying');

      if (!dragActivated) {
        // Petting click!
        const now = performance.now();
        if (now - lastPetAt > 8000) petCount = 0;
        petCount++;
        lastPetAt = now;

        vx = 0;
        targetX = null;
        mode = 'love';
        animTimer = 0;
        modeEndTimer = 1.8;
        setAnim('love', 0);

        const heartCount = Math.min(7, 1 + Math.floor(petCount / 2));
        spawnHearts(heartCount, petCount);

        ensureRunning();
        return;
      }

      dragActivated = false;
      const maxThrow = 2000 * E;
      vx = clamp(handVx, -maxThrow, maxThrow);
      vy = clamp(handVy, -maxThrow, maxThrow);
      airPeakY = y;

      mode = 'airborne';
      setAnim('fall', 0);
      animTimer = 0;
      ensureRunning();
    }

    hitbox.addEventListener('pointerup', endDrag);
    hitbox.addEventListener('pointercancel', endDrag);

    // Store CTA hover / focus
    const storeBtns = hero.querySelectorAll('.btn-store:not(.coming-soon)');
    storeBtns.forEach((btn) => {
      btn.addEventListener('pointerenter', () => {
        hoveredBtn = btn;
        ensureRunning();
      });
      btn.addEventListener('focus', () => {
        hoveredBtn = btn;
        ensureRunning();
      });
      btn.addEventListener('pointerleave', () => {
        if (hoveredBtn === btn) hoveredBtn = null;
      });
      btn.addEventListener('blur', () => {
        if (hoveredBtn === btn) hoveredBtn = null;
      });
    });

    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(
        (entries) => {
          isInView = entries[0] ? entries[0].isIntersecting : true;
          if (isInView) {
            ensureRunning();
          } else if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = null;
          }
        },
        { threshold: 0 }
      );
      io.observe(hero);
    }

    document.addEventListener('visibilitychange', () => {
      isPageVisible = document.visibilityState === 'visible';
      if (isPageVisible) {
        ensureRunning();
      } else if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    });

    window.addEventListener('resize', () => {
      readMetrics();
      if (currentPlatform) {
        const heroRect = hero.getBoundingClientRect();
        const r = currentPlatform.getBoundingClientRect();
        const left = r.left - heroRect.left + 10;
        const right = r.right - heroRect.left - 10;
        const top = r.top - heroRect.top;
        if (r.width <= 0 || top <= 18 || top >= floorY - 12 || x < left || x > right) {
          currentPlatform = null;
          airPeakY = y;
          mode = 'fall';
          vy = 0;
          ensureRunning();
        } else {
          y = top;
        }
      }
      render();
    });

    readMetrics();
    render();
    if (!prefersReduced) {
      triggerAIAction();
      ensureRunning();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
