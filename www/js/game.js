const MAX_STAGES = 10;
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');

    // Boss uses the built-in illustrated face; user image uploads are disabled.
    let bossFaceReady = false;
    let bossFaceImg = new Image();
    let bossFaceChosen = false;
    // Default final-boss face: put your own image at www/assets/messi.jpg (optional).
    bossFaceImg.onload = () => { bossFaceReady = true; };
    bossFaceImg.src = 'assets/messi.jpg';

    let viewW = window.innerWidth;
    let viewH = window.innerHeight;
    function resize() {
        viewW = window.innerWidth || document.documentElement.clientWidth;
        viewH = window.innerHeight || document.documentElement.clientHeight;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewW * dpr);
        canvas.height = Math.floor(viewH * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    window.addEventListener('resize', resize);
    document.addEventListener('fullscreenchange', () => setTimeout(resize, 80));
    resize();

    async function tryLandscapeFullscreen() {
        const fsBtn = document.getElementById('btn-fullscreen');
        try {
            if (!document.fullscreenElement) {
                await document.documentElement.requestFullscreen();
                fsBtn.innerText = '✕';
            }
        } catch (e) {}
        try {
            if (screen.orientation && screen.orientation.lock) {
                await screen.orientation.lock('landscape');
            }
        } catch (e) {}
        setTimeout(resize, 120);
    }

    document.getElementById('btn-fullscreen').addEventListener('click', async () => {
        const btn = document.getElementById('btn-fullscreen');
        try {
            if (!document.fullscreenElement) {
                await document.documentElement.requestFullscreen();
                btn.innerText = '✕';
            } else {
                await document.exitFullscreen();
                btn.innerText = '⛶';
            }
        } catch (e) {
            window.scrollTo(0, 1);
        }
        try {
            if (screen.orientation && screen.orientation.lock) {
                await screen.orientation.lock('landscape');
            }
        } catch (e) {}
        setTimeout(resize, 120);
    });

    let audioCtx;
    function sfx(f1, f2, dur = 0.09, type = 'triangle', vol = 0.1) {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(f1, now);
        osc.frequency.exponentialRampToValueAtTime(Math.max(25, f2), now + dur);
        gain.gain.setValueAtTime(vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + dur);
    }

    function playVictoryFanfare() {
        sfx(523.25, 523.25, 0.11, 'triangle', 0.12);
        setTimeout(() => sfx(659.25, 659.25, 0.11, 'triangle', 0.12), 110);
        setTimeout(() => sfx(783.99, 783.99, 0.13, 'triangle', 0.13), 220);
        setTimeout(() => sfx(1046.5, 1046.5, 0.24, 'triangle', 0.14), 340);
    }

    function playEarthquakeExplosion() {
        sfx(110, 28, 0.45, 'sawtooth', 0.24);
        sfx(75, 25, 0.55, 'square', 0.18);
    }

    const WEAPONS = {
        ak: { id: 'ak', name: 'AK-47', mag: 30, cd: 8, dmg: 1, speed: 940, reload: 50, color: '#0f172a', count: 1, spread: 0 },
        shotgun: { id: 'shotgun', name: 'شوتغن ثلاثي', mag: 12, cd: 19, dmg: 1, speed: 850, reload: 62, color: '#b45309', count: 3, spread: 0.14 },
        smg: { id: 'smg', name: 'رشاش سريع', mag: 48, cd: 4, dmg: 1, speed: 1030, reload: 44, color: '#0284c7', count: 1, spread: 0.04 },
        plasma: { id: 'plasma', name: 'بلازما', mag: 24, cd: 10, dmg: 2, speed: 980, reload: 54, color: '#a855f7', count: 1, spread: 0 },
        sniper: { id: 'sniper', name: 'قناص خارق', mag: 10, cd: 22, dmg: 4, speed: 1350, reload: 66, color: '#15803d', count: 1, spread: 0 },
        flamethrower: { id: 'flamethrower', name: 'قاذف لهب', mag: 60, cd: 3, dmg: 1, speed: 740, reload: 48, color: '#ea580c', count: 2, spread: 0.18 },
        boss_laser: { id: 'boss_laser', name: 'مدفع الزعيم الأسطوري', mag: 999, cd: 5, dmg: 3, speed: 1250, reload: 1, color: '#facc15', count: 3, spread: 0.08, infinite: true }
    };
    const CRATE_WEAPONS = ['ak', 'shotgun', 'smg', 'plasma', 'sniper', 'flamethrower'];

    const STAGE_MONSTERS = [
        'wasp', 'beetle', 'spider', 'bat', 'scorpion',
        'imp', 'spark', 'drone', 'mantis', 'voidling'
    ];

    let running = false;
    let pausedForModal = false;
    let stage = 1;
    let maxUnlockedStage = Number(localStorage.getItem('mosquitoMaxStage') || 1);
    let stageStars = JSON.parse(localStorage.getItem('mosquitoStageStars') || '{}');
    let score = 0;
    let stageScore = 0;
    let stageElapsed = 0;
    let best = Number(localStorage.getItem('mosquitoParkourBest') || 0);

    let currentWeapon = WEAPONS.ak;
    let previousWeapon = WEAPONS.ak;
    let tempWeaponTimer = 0;

    let lives = 3;
    const HEART_RECHARGE_CODE = 'Cristiano';
    document.getElementById('heart-code-btn').addEventListener('click', () => {
        const field = document.getElementById('heart-code-input');
        const status = document.getElementById('heart-code-status');
        if (field.value === HEART_RECHARGE_CODE) {
            lives = 3;
            invuln = 0;
            updateHUD();
            status.textContent = 'تم شحن القلوب بالكامل ♥♥♥';
            status.style.color = '#4ade80';
            field.value = '';
        } else {
            status.textContent = 'الرمز غير صحيح';
            status.style.color = '#fb7185';
        }
    });
    document.getElementById('heart-code-input').addEventListener('keydown', e => {
        if (e.key === 'Enter') document.getElementById('heart-code-btn').click();
    });

    let invuln = 0;
    let camX = 0;
    let arenaStartX = 2400;
    let arenaEndX = 3350;
    let arenaLocked = false;
    let gateProgress = 0;

    let shakeTime = 0;
    let shakeIntensity = 0;
    let hitStopTimer = 0;
    let bannerTimer = 0;
    let bannerText = '';

    function showBanner(text, sec = 2.1) {
        bannerText = text;
        bannerTimer = sec;
    }

    function addScreenShake(intensity, duration) {
        shakeIntensity = Math.max(shakeIntensity, intensity);
        shakeTime = Math.max(shakeTime, duration);
    }

    let ammo = currentWeapon.mag;
    let reloadingTimer = 0;

    const player = {
        x: 160, y: 250, w: 44, h: 64,
        vx: 0, vy: 0, jumpsLeft: 2, onGround: false,
        facing: 1, aimAngle: 0, isAiming: false,
        walkPhase: 0, fireCd: 0, flash: 0, recoil: 0
    };

    let platforms = [];
    let crates = [];
    let weaponDrops = [];
    let coins = [];
    let enemies = [];
    let bullets = [];
    let enemyBullets = [];
    let particles = [];
    let floatingTexts = [];
    let casings = [];
    let debris = [];
    let shockwaves = [];
    let groundCracks = [];
    let boss = null;

    const input = { left: false, right: false, shooting: false, aimX: 1, aimY: 0 };
    const keys = {};

    function formatTime(sec) {
        const s = Math.floor(Math.max(0, sec));
        const m = Math.floor(s / 60);
        const rem = s % 60;
        return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
    }

    function spawnFloatingText(x, y, text, color = '#ffffff') {
        floatingTexts.push({ x, y, vy: -52, text, color, life: 0.75 });
    }    window.addEventListener('keydown', e => {
        const k = e.key.toLowerCase();
        keys[k] = true;
        if (running && !pausedForModal && (k === 'w' || k === 'arrowup') && !e.repeat) doJump();
        if (running && !pausedForModal && (k === ' ' || k === 'f')) input.shooting = true;
        if (running && !pausedForModal && k === 'r' && !e.repeat) triggerReload();
    });
    window.addEventListener('keyup', e => {
        const k = e.key.toLowerCase();
        keys[k] = false;
        if (k === ' ' || k === 'f') input.shooting = false;
    });

    function bindHoldBtn(id, prop) {
        const el = document.getElementById(id);
        const touches = new Set();
        function sync() {
            input[prop] = touches.size > 0;
            el.classList.toggle('active-btn', input[prop]);
        }
        el.addEventListener('touchstart', e => {
            e.preventDefault();
            for (const t of e.changedTouches) touches.add(t.identifier);
            sync();
        }, { passive: false });
        function release(e) {
            e.preventDefault();
            for (const t of e.changedTouches) touches.delete(t.identifier);
            sync();
        }
        el.addEventListener('touchend', release, { passive: false });
        el.addEventListener('touchcancel', release, { passive: false });
        el.addEventListener('mousedown', () => { touches.add('m'); sync(); });
        window.addEventListener('mouseup', () => {
            if (touches.has('m')) { touches.delete('m'); sync(); }
        });
    }

    bindHoldBtn('btn-left', 'left');
    bindHoldBtn('btn-right', 'right');

    const jumpBtn = document.getElementById('btn-jump');
    jumpBtn.addEventListener('touchstart', e => {
        e.preventDefault();
        jumpBtn.classList.add('active-btn');
        if (running && !pausedForModal) doJump();
    }, { passive: false });
    jumpBtn.addEventListener('touchend', e => {
        e.preventDefault();
        jumpBtn.classList.remove('active-btn');
    }, { passive: false });
    jumpBtn.addEventListener('click', () => { if (running && !pausedForModal) doJump(); });

    const reloadBtn = document.getElementById('btn-reload');
    reloadBtn.addEventListener('touchstart', e => {
        e.preventDefault();
        reloadBtn.classList.add('active-btn');
        if (running && !pausedForModal) triggerReload();
    }, { passive: false });
    reloadBtn.addEventListener('touchend', e => {
        e.preventDefault();
        reloadBtn.classList.remove('active-btn');
    }, { passive: false });
    reloadBtn.addEventListener('click', () => { if (running && !pausedForModal) triggerReload(); });

    const joyBase = document.getElementById('aim-joystick-base');
    const joyKnob = document.getElementById('aim-joystick-knob');
    let aimTouchId = null;
    let aimMouseDown = false;

    function updateAimStick(clientX, clientY) {
        const rect = joyBase.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        let dx = clientX - cx;
        let dy = clientY - cy;
        const maxR = 26;
        const dist = Math.hypot(dx, dy);

        if (dist > 4) {
            const nx = dx / dist;
            const ny = dy / dist;
            input.aimX = nx;
            input.aimY = ny;
            player.aimAngle = Math.atan2(ny, nx);
            player.isAiming = true;
            if (Math.abs(nx) > 0.15) {
                player.facing = nx >= 0 ? 1 : -1;
            }
        }

        if (dist > maxR) {
            dx = (dx / dist) * maxR;
            dy = (dy / dist) * maxR;
        }
        joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
        input.shooting = true;
    }

    function resetAimStick() {
        aimTouchId = null;
        aimMouseDown = false;
        input.shooting = false;
        player.isAiming = false;
        joyKnob.style.transform = 'translate(0px, 0px)';
    }

    joyBase.addEventListener('touchstart', e => {
        e.preventDefault();
        const t = e.changedTouches[0];
        aimTouchId = t.identifier;
        updateAimStick(t.clientX, t.clientY);
    }, { passive: false });

    joyBase.addEventListener('touchmove', e => {
        e.preventDefault();
        for (const t of e.changedTouches) {
            if (t.identifier === aimTouchId) {
                updateAimStick(t.clientX, t.clientY);
                break;
            }
        }
    }, { passive: false });

    function onAimTouchEnd(e) {
        e.preventDefault();
        for (const t of e.changedTouches) {
            if (t.identifier === aimTouchId) {
                resetAimStick();
                break;
            }
        }
    }
    joyBase.addEventListener('touchend', onAimTouchEnd, { passive: false });
    joyBase.addEventListener('touchcancel', onAimTouchEnd, { passive: false });

    joyBase.addEventListener('mousedown', e => {
        aimMouseDown = true;
        updateAimStick(e.clientX, e.clientY);
    });
    window.addEventListener('mousemove', e => {
        if (aimMouseDown) updateAimStick(e.clientX, e.clientY);
    });
    window.addEventListener('mouseup', () => {
        if (aimMouseDown) resetAimStick();
    });

    function triggerReload() {
        if (reloadingTimer > 0 || ammo === currentWeapon.mag || currentWeapon.infinite) return;
        reloadingTimer = currentWeapon.reload;
        sfx(320, 620, 0.16, 'sine', 0.1);
        updateHUD();
    }

    function equipWeapon(wKey, durationSec = 0) {
        const w = WEAPONS[wKey] || WEAPONS.ak;
        if (durationSec > 0) {
            if (currentWeapon.id !== 'boss_laser') {
                previousWeapon = currentWeapon;
            }
            tempWeaponTimer = durationSec;
        } else if (tempWeaponTimer <= 0) {
            previousWeapon = w;
        }
        currentWeapon = w;
        ammo = w.mag;
        reloadingTimer = 0;
        sfx(520, 880, 0.14, 'triangle', 0.12);
        spawnFloatingText(player.x + player.w / 2, player.y - 12, '🔫', '#fde047');
        showBanner(durationSec > 0 ? `جائزة الزعيم: ${w.name} لمدة ${durationSec} ثانية!` : `سلاح جديد: ${w.name}`, 2.1);
        updateHUD();
    }

    function doJump() {
        if (player.jumpsLeft > 0) {
            const second = player.jumpsLeft < 2;
            player.vy = second ? -565 : -625;
            player.jumpsLeft--;
            player.onGround = false;
            sfx(second ? 440 : 290, second ? 780 : 520, 0.12, 'sine', 0.11);
            burst(player.x + player.w / 2, player.y + player.h, '#fef9c3', 8);
        }
    }

    function fireWeapon() {
        if (player.fireCd > 0 || reloadingTimer > 0) return;
        if (!currentWeapon.infinite && ammo <= 0) {
            triggerReload();
            return;
        }

        if (!currentWeapon.infinite) ammo--;
        player.fireCd = currentWeapon.cd;
        player.flash = 4;
        player.recoil = currentWeapon.id === 'shotgun' ? 11 : 6.5;
        addScreenShake(currentWeapon.id === 'shotgun' ? 4.2 : 2.0, 0.05);
        updateHUD();

        const baseAng = player.isAiming
            ? Math.atan2(input.aimY, input.aimX)
            : (player.facing >= 0 ? 0 : Math.PI);

        const startX = player.x + player.w / 2 + Math.cos(baseAng) * 28;
        const startY = player.y + 30 + Math.sin(baseAng) * 24;

        for (let i = 0; i < currentWeapon.count; i++) {
            const offset = currentWeapon.count === 1
                ? 0
                : ((i / (currentWeapon.count - 1)) - 0.5) * 2 * currentWeapon.spread + (Math.random() - 0.5) * 0.04;
            const ang = baseAng + offset;
            bullets.push({
                x: startX,
                y: startY,
                vx: Math.cos(ang) * currentWeapon.speed,
                vy: Math.sin(ang) * currentWeapon.speed,
                dmg: currentWeapon.dmg,
                color: currentWeapon.color,
                life: 1.35
            });
        }

        casings.push({
            x: player.x + player.w / 2,
            y: player.y + 28,
            vx: -player.facing * (70 + Math.random() * 80),
            vy: -170 - Math.random() * 90,
            rot: Math.random() * Math.PI,
            vrot: (Math.random() - 0.5) * 18,
            life: 1.4
        });

        sfx(currentWeapon.id === 'plasma' || currentWeapon.id === 'boss_laser' ? 580 : 240, 80, 0.06, 'sawtooth', 0.08);
        if (!currentWeapon.infinite && ammo === 0) triggerReload();
    }

    function burst(x, y, color, count = 10) {
        for (let i = 0; i < count; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 70 + Math.random() * 230;
            particles.push({
                x, y,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd - 70,
                life: 1,
                color,
                size: 3 + Math.random() * 4.5
            });
        }
    }

    function spawnGroundSlamDebris(x, y, radius = 260) {
        for (let i = 0; i < 30; i++) {
            const dir = (Math.random() - 0.5) * 2;
            debris.push({
                x: x + dir * 25,
                y: y - 6,
                vx: dir * (150 + Math.random() * 360),
                vy: -280 - Math.random() * 380,
                size: 6 + Math.random() * 10,
                rot: Math.random() * Math.PI,
                vrot: (Math.random() - 0.5) * 14,
                color: i % 3 === 0 ? '#f97316' : (i % 2 === 0 ? '#334155' : '#1e293b'),
                floorY: y,
                life: 1.8 + Math.random() * 0.7
            });
        }
        shockwaves.push({ x, y: y - 4, r: 12, maxR: radius, alpha: 0.95 });
        groundCracks.push({ x, y });
        if (groundCracks.length > 9) groundCracks.shift();
    }

    function getBossConfigForStage(num) {
        if (num === 10) {
            return { tier: 4, name: 'إمبراطور الظلام النهائي (مرحلة 10)', hp: 175, speed: 185, leapGrav: 2700, slamRadius: 98, shockR: 350, bulletSpeed: 460, interval: 42 };
        }
        if (num === 9) {
            return { tier: 3, name: 'ملك الصواعق والزلازل (مرحلة 9)', hp: 82, speed: 165, leapGrav: 2550, slamRadius: 90, shockR: 320, bulletSpeed: 420, interval: 50 };
        }
        if (num === 6) {
            return { tier: 2, name: 'الوحش البركاني المدرع (مرحلة 6)', hp: 56, speed: 148, leapGrav: 2400, slamRadius: 82, shockR: 285, bulletSpeed: 385, interval: 58 };
        }
        return { tier: 1, name: 'القائد الجبلي الأول (مرحلة 3)', hp: 34, speed: 128, leapGrav: 2250, slamRadius: 72, shockR: 255, bulletSpeed: 340, interval: 72 };
    }

    function buildStage(num) {
        platforms = [];
        crates = [];
        weaponDrops = [];
        coins = [];
        enemies = [];
        bullets = [];
        enemyBullets = [];
        particles = [];
        floatingTexts = [];
        casings = [];
        debris = [];
        shockwaves = [];
        groundCracks = [];
        boss = null;
        arenaLocked = false;
        gateProgress = 0;
        stageElapsed = 0;
        stageScore = 0;

        const floorY = Math.max(325, viewH - 110);
        const isFinalBossStage = num === 10;
        const hasBoss = (num % 3 === 0) || isFinalBossStage;
        const monsterType = STAGE_MONSTERS[(num - 1) % STAGE_MONSTERS.length];

        arenaStartX = isFinalBossStage ? 80 : (1950 + num * 140);
        const arenaWidth = Math.max(980, viewW + 180);
        arenaEndX = arenaStartX + arenaWidth;

        player.x = isFinalBossStage ? 150 : 140;
        player.y = floorY - player.h - 10;
        player.vx = 0;
        player.vy = 0;
        player.jumpsLeft = 2;
        player.walkPhase = 0;
        reloadingTimer = 0;
        if (!currentWeapon.infinite) ammo = currentWeapon.mag;
        camX = 0;

        if (!isFinalBossStage) {
            let curX = 0;
            let idx = 0;
            const patternMode = num % 5;
            while (curX < arenaStartX - 90) {
                const segW = Math.min(320 + ((num * 37 + idx * 73) % 190), arenaStartX - 90 - curX);
                if (segW < 170) break;
                const gapW = idx === 0 ? 0 : 75 + ((num * 19 + idx * 23) % 65);
                if (idx > 0) curX += gapW;
                if (curX + segW > arenaStartX - 70) break;

                const moving = patternMode === 1 ? (idx % 2 === 1) : (patternMode === 3 ? (idx % 3 === 0) : (idx > 1 && idx % 4 === 0));
                const amp = patternMode === 1 ? 45 : (patternMode === 3 ? 38 : 28);
                platforms.push({
                    x: curX, y: floorY, w: segW, h: 34,
                    moving, baseY: floorY, amp: moving ? amp : 0, speed: 0.002 + num * 0.00025, phase: idx + num
                });

                if (patternMode === 0 || patternMode === 2) {
                    platforms.push(
                        { x: curX + 55, y: floorY - 85, w: 100, h: 16, moving: idx % 2 === 0, baseY: floorY - 85, amp: idx % 2 === 0 ? 22 : 0, speed: 0.0025, phase: idx },
                        { x: curX + 185, y: floorY - 155, w: 105, h: 16, moving: false, baseY: floorY - 155, amp: 0, speed: 0, phase: 0 }
                    );
                    coins.push(
                        { x: curX + 105, y: floorY - 110, r: 10, taken: false, bob: 0.4 },
                        { x: curX + 235, y: floorY - 180, r: 10, taken: false, bob: 1.1 }
                    );
                } else if (patternMode === 1 || patternMode === 4) {
                    platforms.push(
                        { x: curX + 40, y: floorY - 115, w: 140, h: 16, moving: false, baseY: floorY - 115, amp: 0, speed: 0, phase: 0 },
                        { x: curX + 210, y: floorY - 70, w: 95, h: 16, moving: true, baseY: floorY - 70, amp: 26, speed: 0.003, phase: idx }
                    );
                    coins.push(
                        { x: curX + 110, y: floorY - 142, r: 10, taken: false, bob: 0.8 },
                        { x: curX + 255, y: floorY - 105, r: 10, taken: false, bob: 1.5 }
                    );
                } else {
                    platforms.push(
                        { x: curX + 50, y: floorY - 70, w: 85, h: 16, moving: false, baseY: floorY - 70, amp: 0, speed: 0, phase: 0 },
                        { x: curX + 145, y: floorY - 135, w: 85, h: 16, moving: false, baseY: floorY - 135, amp: 0, speed: 0, phase: 0 },
                        { x: curX + 240, y: floorY - 195, w: 85, h: 16, moving: false, baseY: floorY - 195, amp: 0, speed: 0, phase: 0 }
                    );
                    coins.push({ x: curX + 282, y: floorY - 222, r: 10, taken: false, bob: 1.7 });
                }

                for (let cx = curX + 70; cx < curX + segW - 55; cx += 90) {
                    coins.push({ x: cx, y: floorY - 32, r: 10, taken: false, bob: cx * 0.02 });
                }

                if (idx > 0 && segW > 290) {
                    crates.push({ x: curX + segW * 0.52, y: floorY - 36, w: 36, h: 36, hp: 2, alive: true });
                }

                if (idx > 0) {
                    const isFlying = ['wasp', 'bat', 'spark', 'drone'].includes(monsterType);
                    const ey = isFlying ? floorY - (145 + (idx % 3) * 25) : floorY - 38;
                    enemies.push({
                        type: monsterType, x: curX + segW * 0.65, y: ey, baseY: ey, w: 42, h: 36,
                        minX: curX + 35, maxX: curX + segW - 65,
                        spd: (95 + num * 10) * (idx % 2 === 0 ? 1 : -1), phase: idx * 1.4, alive: true
                    });
                }

                curX += segW;
                idx++;
            }
        }

        platforms.push({ x: arenaStartX, y: floorY, w: arenaWidth, h: 40, moving: false, baseY: floorY, amp: 0, speed: 0, phase: 0 });

        if (isFinalBossStage) {
            crates.push({ x: arenaStartX + 250, y: floorY - 36, w: 36, h: 36, hp: 1, alive: true });
        }

        if (hasBoss) {
            const cfg = getBossConfigForStage(num);
            boss = {
                x: arenaEndX - 190, y: floorY - 108, w: 90, h: 108,
                hp: cfg.hp, maxHp: cfg.hp, minX: arenaStartX + 40, maxX: arenaEndX - 130,
                vx: -cfg.speed, vy: 0, floorY, cfg, state: 'patrol', stateTimer: 80, alive: true
            };
        }

        if (isFinalBossStage && boss) {
            arenaLocked = true;
            gateProgress = 1;
            document.getElementById('boss-hud').classList.remove('hidden');
            document.getElementById('boss-label').innerText = boss.cfg.name;
            showBanner('المرحلة 10: الزعيم النهائي القوي جداً!', 2.4);
        } else if (hasBoss && boss) {
            document.getElementById('boss-hud').classList.add('hidden');
            document.getElementById('boss-label').innerText = boss.cfg.name;
            showBanner(`المرحلة ${num}: زعيم جديد بقدرات أخطر!`, 2.2);
        } else {
            document.getElementById('boss-hud').classList.add('hidden');
            showBanner(`المرحلة ${num} من ${MAX_STAGES}`, 1.8);
        }

        updateHUD();
    }

    function updateHUD() {
        document.getElementById('ui-stage').innerText = `${stage}/${MAX_STAGES}`;
        document.getElementById('ui-time').innerText = formatTime(stageElapsed);
        document.getElementById('ui-score').innerText = score;
        document.getElementById('ui-lives').innerText = '♥'.repeat(Math.max(0, lives)) || '♡';
        const weaponImage = document.getElementById('ui-weapon-image');
        if (weaponImage) {
            weaponImage.src = `assets/weapons/${currentWeapon.id}.svg`;
            weaponImage.alt = 'السلاح الحالي';
        }

        const goalX = Math.max(200, arenaEndX - 140);
        const pctProg = Math.max(0, Math.min(100, (player.x / goalX) * 100));
        document.getElementById('stage-progress-bar').style.width = `${pctProg}%`;

        const tempWrap = document.getElementById('ui-temp-wrap');
        if (tempWeaponTimer > 0) {
            tempWrap.classList.remove('hidden');
            document.getElementById('ui-temp-time').innerText = `${Math.ceil(tempWeaponTimer)}s`;
        } else {
            tempWrap.classList.add('hidden');
        }

        document.getElementById('ui-ammo').innerText = currentWeapon.infinite
            ? '∞'
            : (reloadingTimer > 0 ? 'تلقيم...' : `${ammo}/${currentWeapon.mag}`);

        if (boss && boss.alive) {
            const pct = Math.max(0, (boss.hp / boss.maxHp) * 100);
            document.getElementById('boss-hp-bar').style.width = `${pct}%`;
        }
    }

    function addScore(pts) {
        score += pts;
        stageScore += pts;
        if (score > best) {
            best = score;
            localStorage.setItem('mosquitoParkourBest', best);
        }
        updateHUD();
    }

    function computeStars() {
        let stars = 1;
        if (lives >= 2 && stageElapsed <= 75) stars = 2;
        if (lives === 3 && stageElapsed <= 50 && stageScore >= 250) stars = 3;
        return stars;
    }

    function openStageClearModal() {
        running = false;
        pausedForModal = true;
        resetAimStick();
        document.getElementById('boss-hud').classList.add('hidden');
        playVictoryFanfare();

        lives = 3;

        const stars = computeStars();
        stageStars[stage] = Math.max(stageStars[stage] || 0, stars);
        localStorage.setItem('mosquitoStageStars', JSON.stringify(stageStars));

        if (stage < MAX_STAGES && maxUnlockedStage < stage + 1) {
            maxUnlockedStage = stage + 1;
            localStorage.setItem('mosquitoMaxStage', String(maxUnlockedStage));
        }

        document.getElementById('sc-title').innerText = stage === MAX_STAGES
            ? 'ألف مبروك! هزمت الزعيم النهائي!'
            : `تم إنهاء المرحلة ${stage}!`;
        document.getElementById('sc-stars').innerText = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
        document.getElementById('sc-time').innerText = formatTime(stageElapsed);
        document.getElementById('sc-lives').innerText = '♥♥♥';
        document.getElementById('sc-score').innerText = `${stageScore} (المجموع: ${score})`;

        const nextBtn = document.getElementById('sc-next-btn');
        nextBtn.classList.toggle('hidden', stage >= MAX_STAGES);

        document.getElementById('stage-clear-modal').classList.remove('hidden');
        updateHUD();
    }

    function openStageSelectModal() {
        pausedForModal = true;
        resetAimStick();
        const grid = document.getElementById('stages-grid');
        grid.innerHTML = '';
        for (let s = 1; s <= MAX_STAGES; s++) {
            const unlocked = s <= maxUnlockedStage;
            const st = stageStars[s] || 0;
            const btn = document.createElement('button');
            btn.className = `stage-pick-btn ${unlocked ? 'unlocked' : 'locked'}`;
            btn.innerHTML = unlocked ? `مرحلة ${s}<br>${'⭐'.repeat(st)}` : `مرحلة ${s}<br>🔒`;
            btn.disabled = !unlocked;
            btn.addEventListener('click', () => {
                stage = s;
                lives = 3;
                invuln = 0;
                document.getElementById('menu').classList.add('hidden');
                document.getElementById('stage-clear-modal').classList.add('hidden');
                document.getElementById('stage-select-modal').classList.add('hidden');
                pausedForModal = false;
                running = true;
                buildStage(stage);
            });
            grid.appendChild(btn);
        }
        document.getElementById('stage-select-modal').classList.remove('hidden');
    }

    document.getElementById('open-stages-btn').addEventListener('click', openStageSelectModal);
    document.getElementById('btn-stages-hud').addEventListener('click', () => {
        running = false;
        openStageSelectModal();
    });
    document.getElementById('close-stages-btn').addEventListener('click', () => {
        document.getElementById('stage-select-modal').classList.add('hidden');
        pausedForModal = false;
        if (!document.getElementById('menu').classList.contains('hidden')) return;
        if (document.getElementById('stage-clear-modal').classList.contains('hidden')) {
            running = true;
        }
    });

    document.getElementById('sc-next-btn').addEventListener('click', () => {
        document.getElementById('stage-clear-modal').classList.add('hidden');
        pausedForModal = false;
        stage++;
        lives = 3;
        invuln = 0;
        running = true;
        buildStage(stage);
    });

    document.getElementById('sc-replay-btn').addEventListener('click', () => {
        document.getElementById('stage-clear-modal').classList.add('hidden');
        pausedForModal = false;
        lives = 3;
        invuln = 0;
        running = true;
        buildStage(stage);
    });

    document.getElementById('sc-select-btn').addEventListener('click', () => {
        document.getElementById('stage-clear-modal').classList.add('hidden');
        openStageSelectModal();
    });

    document.getElementById('start-btn').addEventListener('click', () => {
        if (bossFaceChosen) { startGame(); return; }
        document.getElementById('menu').classList.add('hidden');
        document.getElementById('boss-face-modal').classList.remove('hidden');
    });
    document.getElementById('boss-face-pick').addEventListener('click', () => document.getElementById('boss-face-file').click());
    document.getElementById('boss-face-file').addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        const url = URL.createObjectURL(f);
        const img = new Image();
        img.onload = () => {
            bossFaceImg = img; bossFaceReady = true;
            document.getElementById('boss-face-status').innerText = 'تم اختيار الصورة ✓';
        };
        img.onerror = () => { document.getElementById('boss-face-status').innerText = 'تعذّر فتح الصورة'; };
        img.src = url;
    });
    document.getElementById('boss-face-go').addEventListener('click', () => {
        bossFaceChosen = true;
        document.getElementById('boss-face-modal').classList.add('hidden');
        startGame();
    });
    function startGame() {
        tryLandscapeFullscreen();
        stage = 1;
        score = 0;
        lives = 3;
        invuln = 0;
        tempWeaponTimer = 0;
        currentWeapon = WEAPONS.ak;
        previousWeapon = WEAPONS.ak;
        ammo = currentWeapon.mag;
        pausedForModal = false;
        document.getElementById('menu').classList.add('hidden');
        running = true;
        buildStage(stage);
    }

    function finishGame(title, msg) {
        running = false;
        pausedForModal = true;
        resetAimStick();
        document.getElementById('boss-hud').classList.add('hidden');
        document.getElementById('m-title').innerText = title;
        document.getElementById('m-desc').innerHTML = `${msg}<br>مجموع نقاطك: <b style="color:#facc15; font-size:22px;">${score}</b>`;
        document.getElementById('start-btn').innerText = 'العب من البداية';
        document.getElementById('menu').classList.remove('hidden');
    }

    function hurtPlayer() {
        if (invuln > 0) return;
        lives--;
        invuln = 80;
        addScreenShake(9, 0.22);
        sfx(190, 60, 0.22, 'sawtooth', 0.15);
        burst(player.x + player.w / 2, player.y + player.h / 2, '#ef4444', 18);
        spawnFloatingText(player.x + player.w / 2, player.y - 10, '-1 ♥', '#fb7185');
        updateHUD();
        if (lives <= 0) {
            finishGame('سقطت الناموسة!', `وصلت إلى المرحلة ${stage} من ${MAX_STAGES}.`);
        } else if (!arenaLocked) {
            const safe = platforms.find(p => p.x + p.w > player.x - 220 && p.x < player.x + 120) || platforms[0];
            player.x = Math.max(60, safe.x + 30);
            player.y = safe.y - player.h - 20;
            player.vx = 0;
            player.vy = 0;
            player.jumpsLeft = 2;
        }
    }

    function spawnWeaponDrop(x, y) {
        const pool = CRATE_WEAPONS.filter(k => k !== currentWeapon.id);
        const chosenKey = pool[Math.floor(Math.random() * pool.length)] || 'shotgun';
        weaponDrops.push({ x, y: y - 16, vy: -190, floorY: y, wKey: chosenKey, life: 18 });
    }    function drawEnemies(now) {
        for (const e of enemies) {
            if (!e.alive) continue;
            const sx = e.x - camX;
            if (sx + e.w < -50 || sx > viewW + 50) continue;

            ctx.save();
            const cx = sx + e.w / 2;
            const cy = e.y + e.h / 2;
            const dir = e.spd >= 0 ? 1 : -1;
            ctx.translate(cx, cy);
            ctx.scale(dir, 1);

            if (e.type === 'wasp') {
                const flap = Math.sin(now * 0.055 + e.phase) * 0.45;
                ctx.save(); ctx.translate(-3, -10); ctx.rotate(-0.4 + flap);
                ctx.fillStyle = 'rgba(255,255,255,0.75)';
                ctx.beginPath(); ctx.ellipse(-6, -7, 13, 5, -0.25, 0, Math.PI * 2); ctx.fill(); ctx.restore();
                ctx.fillStyle = '#f59e0b'; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2;
                ctx.beginPath(); ctx.ellipse(-8, 4, 13, 8, -0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                ctx.fillStyle = '#0f172a'; ctx.fillRect(-13, -2, 3, 12); ctx.fillRect(-7, -3, 3, 13);
                ctx.beginPath(); ctx.arc(8, 0, 9, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(11, -1, 3.5, 0, Math.PI * 2); ctx.fill();
            } else if (e.type === 'beetle') {
                const legWave = Math.sin(now * 0.02 + e.phase) * 3;
                ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2.5;
                for (let lx = -12; lx <= 10; lx += 7) { ctx.beginPath(); ctx.moveTo(lx, 10); ctx.lineTo(lx + legWave, 18); ctx.stroke(); }
                ctx.fillStyle = '#991b1b';
                ctx.beginPath(); ctx.arc(0, 4, 18, Math.PI, 0); ctx.lineTo(18, 12); ctx.lineTo(-18, 12); ctx.closePath(); ctx.fill(); ctx.stroke();
                ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(11, 3, 3.5, 0, Math.PI * 2); ctx.fill();
            } else if (e.type === 'spider') {
                const step = Math.sin(now * 0.025 + e.phase) * 5;
                ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2.2;
                for (let i = -1; i <= 1; i++) {
                    ctx.beginPath(); ctx.moveTo(i * 6, 4); ctx.lineTo(i * 11 + step, -12); ctx.moveTo(i * 6, 6); ctx.lineTo(i * 12 - step, 17); ctx.stroke();
                }
                ctx.fillStyle = '#312e81'; ctx.beginPath(); ctx.ellipse(0, 4, 15, 11, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                ctx.fillStyle = '#f43f5e'; ctx.beginPath(); ctx.arc(8, 2, 3, 0, Math.PI * 2); ctx.arc(12, 2, 3, 0, Math.PI * 2); ctx.fill();
            } else if (e.type === 'bat') {
                const wing = Math.sin(now * 0.04 + e.phase) * 0.5;
                ctx.fillStyle = '#1e1b4b'; ctx.save(); ctx.rotate(wing);
                ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-22, -12); ctx.lineTo(-15, 8); ctx.closePath(); ctx.fill(); ctx.restore();
                ctx.beginPath(); ctx.arc(0, 2, 11, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(5, 0, 3, 0, Math.PI * 2); ctx.fill();
            } else if (e.type === 'scorpion') {
                ctx.fillStyle = '#ea580c'; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2;
                ctx.beginPath(); ctx.ellipse(-2, 7, 15, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 3.5;
                ctx.beginPath(); ctx.moveTo(-15, 5); ctx.quadraticCurveTo(-26, -12, -16, -20); ctx.stroke();
                ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(9, 5, 3, 0, Math.PI * 2); ctx.fill();
            } else if (e.type === 'imp') {
                ctx.fillStyle = '#b91c1c'; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2;
                ctx.beginPath(); ctx.roundRect(-13, -10, 26, 26, 8); ctx.fill(); ctx.stroke();
                ctx.fillStyle = '#facc15';
                ctx.beginPath(); ctx.moveTo(-8, -10); ctx.lineTo(-12, -20); ctx.lineTo(-3, -10); ctx.moveTo(8, -10); ctx.lineTo(12, -20); ctx.lineTo(3, -10); ctx.fill();
                ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(5, -1, 4, 0, Math.PI * 2); ctx.fill();
            } else if (e.type === 'spark') {
                ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.arc(0, 0, 14 + Math.sin(now * 0.03) * 2, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = '#e0f2fe'; ctx.beginPath(); ctx.arc(4, -2, 5, 0, Math.PI * 2); ctx.fill();
            } else if (e.type === 'drone') {
                ctx.fillStyle = '#334155'; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2;
                ctx.beginPath(); ctx.roundRect(-16, -8, 32, 16, 6); ctx.fill(); ctx.stroke();
                ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(6, 0, 5, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = '#94a3b8'; ctx.fillRect(-14, -13, 28, 3);
            } else if (e.type === 'mantis') {
                ctx.fillStyle = '#16a34a'; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2;
                ctx.beginPath(); ctx.ellipse(0, 2, 16, 9, -0.25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                ctx.strokeStyle = '#15803d'; ctx.lineWidth = 3;
                ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(22, -8); ctx.lineTo(16, 8); ctx.stroke();
            } else {
                ctx.fillStyle = '#581c87'; ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2;
                ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(6, -2, 4, 0, Math.PI * 2); ctx.fill();
            }

            ctx.restore();
        }
    }

    function drawMosquitoWithAK(now) {
        ctx.save();
        const cx = player.x - camX + player.w / 2;
        const cy = player.y + player.h / 2;

        if (invuln > 0 && Math.floor(invuln / 4) % 2 === 0) {
            ctx.globalAlpha = 0.45;
        }

        ctx.translate(cx, cy);
        ctx.scale(player.facing, 1);

        const stride = Math.sin(player.walkPhase);
        const stride2 = Math.sin(player.walkPhase + Math.PI);
        const bobY = player.onGround ? Math.abs(stride) * -3.5 : -2;

        if (player.onGround) {
            ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
            ctx.beginPath();
            ctx.ellipse(0, player.h / 2 + 1, 18, 4, 0, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.translate(0, bobY);

        const wingFlap = Math.sin(now * 0.045) * 0.25;
        ctx.save(); ctx.translate(-4, -14); ctx.rotate(-0.45 + wingFlap);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)'; ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(-10, -8, 15, 6, -0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();

        ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(-2, 10); ctx.lineTo(-4 + stride2 * 7, 21); ctx.lineTo(-2 + stride2 * 11, 31); ctx.stroke();

        ctx.fillStyle = '#475569'; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(-9, 10, 12, 8, 0.45, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

        ctx.strokeStyle = '#ca8a04'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-12, 5); ctx.lineTo(-7, 10); ctx.moveTo(-15, 10); ctx.lineTo(-10, 15); ctx.stroke();

        ctx.fillStyle = '#334155'; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(3, -3, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

        ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(11, -1); ctx.lineTo(22, 2); ctx.stroke();

        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(9, -11); ctx.lineTo(17, -18); ctx.moveTo(11, -9); ctx.lineTo(20, -13); ctx.stroke();

        ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.arc(8, -5, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fecaca'; ctx.beginPath(); ctx.arc(9.2, -6.5, 1.4, 0, Math.PI * 2); ctx.fill();

        ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 4.2;
        ctx.beginPath(); ctx.moveTo(3, 10); ctx.lineTo(5 + stride * 8, 21); ctx.lineTo(7 + stride * 12, 31); ctx.stroke();

        ctx.save();
        ctx.translate(4, 4);
        let localRot = 0;
        if (player.isAiming) {
            const worldAng = player.aimAngle;
            localRot = player.facing > 0 ? worldAng : (Math.PI - worldAng);
            if (localRot > Math.PI) localRot -= Math.PI * 2;
            if (localRot < -Math.PI) localRot += Math.PI * 2;
        }
        ctx.rotate(localRot);
        ctx.translate(-player.recoil, 0);

        ctx.fillStyle = '#92400e'; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.roundRect(-14, -2, 11, 6, 2); ctx.fill(); ctx.stroke();

        ctx.fillStyle = currentWeapon.color;
        ctx.fillRect(-4, -3, 21, 5); ctx.strokeRect(-4, -3, 21, 5);

        ctx.fillStyle = '#1e293b';
        ctx.beginPath(); ctx.moveTo(4, 2); ctx.lineTo(10, 2); ctx.lineTo(7, 11); ctx.lineTo(2, 10); ctx.closePath(); ctx.fill();

        ctx.fillStyle = '#92400e'; ctx.fillRect(11, -2, 8, 4);
        ctx.fillStyle = '#0f172a'; ctx.fillRect(19, -1.5, 10, 2.5);

        if (player.flash > 0) {
            ctx.fillStyle = '#facc15';
            ctx.beginPath(); ctx.moveTo(29, 0); ctx.lineTo(39, -6); ctx.lineTo(35, 0); ctx.lineTo(41, 6); ctx.closePath(); ctx.fill();
        }

        ctx.restore();
        ctx.restore();
    }

    function drawBoss() {
        if (!boss || !boss.alive) return;
        const sx = boss.x - camX;
        if (sx + boss.w < -150 || sx > viewW + 150) return;

        ctx.save();

        const heightAboveFloor = Math.max(0, boss.floorY - (boss.y + boss.h));
        const shadowScale = Math.max(0.35, 1 - heightAboveFloor / 360);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
        ctx.beginPath();
        ctx.ellipse(sx + boss.w / 2, boss.floorY + 2, (boss.w * 0.55) * shadowScale, 7 * shadowScale, 0, 0, Math.PI * 2);
        ctx.fill();

        let scaleX = 1, scaleY = 1;
        if (boss.state === 'windup') { scaleX = 1.16; scaleY = 0.84; }
        else if (boss.state === 'leap') { scaleX = 0.9; scaleY = 1.12; }
        else if (boss.state === 'slam_recover') { scaleX = 1.22; scaleY = 0.78; }

        const anchorX = sx + boss.w / 2;
        const anchorY = boss.y + boss.h;
        ctx.translate(anchorX, anchorY);
        ctx.scale(scaleX, scaleY);
        ctx.translate(-boss.w / 2, -boss.h);

        if (boss.state === 'windup') {
            ctx.strokeStyle = 'rgba(249, 115, 22, 0.9)';
            ctx.lineWidth = 5;
            ctx.beginPath(); ctx.roundRect(-5, -5, boss.w + 10, boss.h + 10, 18); ctx.stroke();
        }

        const tier = boss.cfg.tier;
        if (tier === 1) {
            ctx.fillStyle = '#7f1d1d'; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 3.5;
            ctx.beginPath(); ctx.roundRect(0, 0, boss.w, boss.h, 16); ctx.fill(); ctx.stroke();
        } else if (tier === 2) {
            ctx.fillStyle = '#9a3412'; ctx.strokeStyle = '#fde047'; ctx.lineWidth = 3.5;
            ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(boss.w - 14, 0); ctx.lineTo(boss.w, boss.h); ctx.lineTo(0, boss.h); ctx.closePath(); ctx.fill(); ctx.stroke();
        } else if (tier === 3) {
            ctx.fillStyle = '#4c1d95'; ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3.5;
            ctx.beginPath(); ctx.arc(boss.w / 2, boss.h / 2, boss.w / 2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        } else {
            ctx.fillStyle = '#111827'; ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 4;
            ctx.beginPath(); ctx.roundRect(0, 0, boss.w, boss.h, 24); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#facc15';
            ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(26, -16); ctx.lineTo(45, -4); ctx.lineTo(64, -16); ctx.lineTo(78, 0); ctx.closePath(); ctx.fill();
        }

        if (bossFaceReady && tier === 4) {
            ctx.save();
            ctx.beginPath(); ctx.roundRect(8, 10, boss.w - 16, boss.h - 24, 12); ctx.clip();
            ctx.drawImage(bossFaceImg, 8, 10, boss.w - 16, boss.h - 24);
            ctx.restore();
        } else {
            ctx.fillStyle = '#fef08a';
            ctx.fillRect(16, 38, 15, 12); ctx.fillRect(boss.w - 31, 38, 15, 12);
            ctx.fillStyle = '#dc2626';
            ctx.fillRect(21, 41, 6, 6); ctx.fillRect(boss.w - 26, 41, 6, 6);
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(20, 68, boss.w - 40, 14);
        }

        ctx.restore();
    }

    function drawArenaGates() {
        const floorY = boss ? boss.floorY : Math.max(325, viewH - 110);
        const gateH = 260;

        if (gateProgress > 0.01) {
            const gx = arenaStartX - camX;
            const currentH = gateH * gateProgress;
            ctx.save();
            ctx.fillStyle = '#1e293b'; ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 3;
            ctx.fillRect(gx - 10, floorY - currentH, 20, currentH);
            ctx.strokeRect(gx - 10, floorY - currentH, 20, currentH);
            ctx.fillStyle = '#facc15';
            for (let y = floorY - currentH + 14; y < floorY - 10; y += 26) {
                ctx.fillRect(gx - 7, y, 14, 5);
            }
            ctx.restore();
        }

        const endGx = arenaEndX - camX;
        if (endGx < viewW + 60) {
            ctx.save();
            ctx.fillStyle = boss ? '#0f172a' : '#16a34a';
            ctx.strokeStyle = boss ? '#475569' : '#dcfce7';
            ctx.lineWidth = 3;
            ctx.fillRect(endGx, floorY - gateH, 26, gateH + 40);
            ctx.strokeRect(endGx, floorY - gateH, 26, gateH + 40);
            ctx.restore();
        }
    }

    let lastTime = performance.now();
    function loop(now) {
        requestAnimationFrame(loop);
        const rawDt = Math.min(0.033, (now - lastTime) / 1000);
        lastTime = now;

        if (hitStopTimer > 0) {
            hitStopTimer -= rawDt;
            return;
        }
        const dt = rawDt;

        ctx.save();
        if (shakeTime > 0) {
            shakeTime -= dt;
            const ox = (Math.random() - 0.5) * 2 * shakeIntensity;
            const oy = (Math.random() - 0.5) * 2 * shakeIntensity;
            ctx.translate(ox, oy);
            if (shakeTime <= 0) shakeIntensity = 0;
        }

        const skyTop = stage >= 9 ? '#fb923c' : (stage >= 6 ? '#f87171' : (stage >= 3 ? '#38bdf8' : '#fde047'));
        const skyBot = stage >= 9 ? '#fde047' : (stage >= 6 ? '#fbbf24' : (stage >= 3 ? '#bae6fd' : '#facc15'));
        const bg = ctx.createLinearGradient(0, 0, 0, viewH);
        bg.addColorStop(0, skyTop);
        bg.addColorStop(1, skyBot);
        ctx.fillStyle = bg;
        ctx.fillRect(-30, -30, viewW + 60, viewH + 60);

        // Atmospheric sun, distant layered mountains and subtle parallax silhouettes.
        const nightMode = stage >= 7;
        const sunX = viewW * 0.78 - camX * 0.035;
        const sunY = viewH * 0.19;
        const sunGlow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, Math.max(90, viewW * 0.19));
        sunGlow.addColorStop(0, nightMode ? 'rgba(129,140,248,.24)' : 'rgba(255,255,220,.48)');
        sunGlow.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sunGlow;
        ctx.fillRect(0, 0, viewW, viewH * .58);
        ctx.save();
        ctx.globalAlpha = nightMode ? .22 : .16;
        ctx.fillStyle = nightMode ? '#172554' : '#64748b';
        for (let layer = 0; layer < 2; layer++) {
            const baseY = viewH * (.62 + layer * .1);
            const offset = (camX * (.08 + layer * .07)) % 260;
            ctx.beginPath();
            ctx.moveTo(-300, viewH);
            for (let x = -300; x <= viewW + 300; x += 130) {
                const peak = baseY - 35 - ((Math.floor((x + offset + 300) / 130) * 47 + stage * 19) % 90);
                ctx.lineTo(x - offset, peak);
                ctx.lineTo(x + 65 - offset, baseY + 12);
            }
            ctx.lineTo(viewW + 300, viewH);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();
        // Soft atmospheric haze near the horizon.
        const haze = ctx.createLinearGradient(0, viewH * .48, 0, viewH);
        haze.addColorStop(0, 'rgba(255,255,255,0)');
        haze.addColorStop(1, nightMode ? 'rgba(30,41,90,.20)' : 'rgba(255,255,255,.19)');
        ctx.fillStyle = haze;
        ctx.fillRect(0, viewH * .45, viewW, viewH * .55);

        if (stage >= 7) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
            for (let i = 0; i < 16; i++) {
                const sx = ((i * 197 - camX * 0.12) % (viewW + 100) + (viewW + 100)) % (viewW + 100) - 50;
                const sy = 45 + ((i * 53) % 160);
                ctx.beginPath(); ctx.arc(sx, sy, 2, 0, Math.PI * 2); ctx.fill();
            }
        }

        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        for (let i = 0; i < 6; i++) {
            const cloudX = ((i * 340 - camX * 0.25) % (viewW + 240) + (viewW + 240)) % (viewW + 240) - 120;
            const cloudY = 66 + (i % 3) * 48;
            ctx.beginPath();
            ctx.arc(cloudX, cloudY, 26, 0, Math.PI * 2);
            ctx.arc(cloudX + 22, cloudY - 6, 30, 0, Math.PI * 2);
            ctx.arc(cloudX + 46, cloudY, 24, 0, Math.PI * 2);
            ctx.fill();
        }

        if (running && !pausedForModal) {
            stageElapsed += dt;
            if (bannerTimer > 0) bannerTimer -= dt;
            if (invuln > 0) invuln--;
            if (player.fireCd > 0) player.fireCd--;
            if (player.flash > 0) player.flash--;
            if (player.recoil > 0) player.recoil *= 0.65;

            if (tempWeaponTimer > 0) {
                tempWeaponTimer = Math.max(0, tempWeaponTimer - dt);
                if (tempWeaponTimer === 0 && currentWeapon.id === 'boss_laser') {
                    currentWeapon = previousWeapon;
                    ammo = currentWeapon.mag;
                    showBanner(`انتهى وقت سلاح الزعيم، عدت إلى ${currentWeapon.name}`, 1.8);
                }
            }

            if (reloadingTimer > 0) {
                reloadingTimer--;
                if (reloadingTimer === 0) {
                    ammo = currentWeapon.mag;
                    sfx(740, 980, 0.1, 'sine', 0.1);
                }
            }
            updateHUD();

            for (const p of platforms) {
                if (p.moving) {
                    const prevY = p.y;
                    p.y = p.baseY + Math.sin(now * p.speed + p.phase) * p.amp;
                    p.dy = p.y - prevY;
                } else {
                    p.dy = 0;
                }
            }

            let dir = 0;
            if (input.left || keys['a'] || keys['arrowleft']) dir -= 1;
            if (input.right || keys['d'] || keys['arrowright']) dir += 1;

            if (dir !== 0) {
                if (!player.isAiming) player.facing = dir;
                if (player.onGround) player.walkPhase += dt * 15;
            } else {
                player.walkPhase = 0;
            }

            if (input.shooting) fireWeapon();

            const targetVx = dir * 345;
            player.vx += (targetVx - player.vx) * Math.min(1, dt * 16);
            player.vy += 1550 * dt;

            const prevBottom = player.y + player.h;
            player.x += player.vx * dt;
            player.y += player.vy * dt;
            if (player.x < 10) player.x = 10;

            if (boss && boss.alive && !arenaLocked && player.x > arenaStartX + 75) {
                arenaLocked = true;
                document.getElementById('boss-hud').classList.remove('hidden');
                addScreenShake(7, 0.25);
                sfx(130, 50, 0.25, 'square', 0.16);
            }

            if (arenaLocked) {
                gateProgress = Math.min(1, gateProgress + dt * 4.5);
                if (player.x < arenaStartX + 14) {
                    player.x = arenaStartX + 14;
                    if (player.vx < 0) player.vx = 0;
                }
                if (player.x + player.w > arenaEndX - 4) {
                    player.x = arenaEndX - 4 - player.w;
                    if (player.vx > 0) player.vx = 0;
                }
            }

            player.onGround = false;
            if (player.vy >= 0) {
                for (const p of platforms) {
                    const overlapX = player.x + player.w > p.x + 6 && player.x < p.x + p.w - 6;
                    const nextBottom = player.y + player.h;
                    if (overlapX && prevBottom <= p.y + 13 && nextBottom >= p.y) {
                        player.y = p.y - player.h;
                        if (p.dy) player.y += p.dy;
                        player.vy = 0;
                        player.onGround = true;
                        player.jumpsLeft = 2;
                        break;
                    }
                }
            }

            for (const c of crates) {
                if (!c.alive) continue;
                const overlapY = player.y + player.h > c.y + 4 && player.y < c.y + c.h - 4;
                if (overlapY) {
                    if (player.x + player.w > c.x && player.x < c.x && player.vx > 0) player.x = c.x - player.w;
                    else if (player.x < c.x + c.w && player.x + player.w > c.x + c.w && player.vx < 0) player.x = c.x + c.w;
                }
            }

            for (let i = weaponDrops.length - 1; i >= 0; i--) {
                const wd = weaponDrops[i];
                wd.y += wd.vy * dt;
                wd.vy += 1200 * dt;
                if (wd.y > wd.floorY - 14) {
                    wd.y = wd.floorY - 14;
                    wd.vy = 0;
                }
                wd.life -= dt;
                if (wd.life <= 0) { weaponDrops.splice(i, 1); continue; }
                const px = player.x + player.w / 2;
                const py = player.y + player.h / 2;
                if (Math.hypot(px - wd.x, py - wd.y) < 34) {
                    equipWeapon(wd.wKey, 0);
                    weaponDrops.splice(i, 1);
                }
            }

            if (player.y > viewH + 80) hurtPlayer();

            for (let i = bullets.length - 1; i >= 0; i--) {
                const b = bullets[i];
                b.x += b.vx * dt;
                b.y += b.vy * dt;
                b.life -= dt;

                let gone = b.life <= 0 || b.x < camX - 90 || b.x > camX + viewW + 90 || b.y < -60 || b.y > viewH + 60;

                if (!gone) {
                    for (const c of crates) {
                        if (!c.alive) continue;
                        if (b.x > c.x && b.x < c.x + c.w && b.y > c.y && b.y < c.y + c.h) {
                            c.hp -= b.dmg;
                            gone = true;
                            burst(b.x, b.y, '#d97706', 6);
                            if (c.hp <= 0) {
                                c.alive = false;
                                sfx(160, 55, 0.16, 'square', 0.11);
                                burst(c.x + c.w / 2, c.y + c.h / 2, '#b45309', 14);
                                spawnWeaponDrop(c.x + c.w / 2, c.y + c.h);
                                spawnFloatingText(c.x + c.w / 2, c.y - 8, '+40', '#fde047');
                                addScore(40);
                            }
                            break;
                        }
                    }
                }

                if (!gone) {
                    for (const e of enemies) {
                        if (!e.alive) continue;
                        if (b.x > e.x && b.x < e.x + e.w && b.y > e.y && b.y < e.y + e.h) {
                            e.alive = false;
                            gone = true;
                            sfx(240, 70, 0.18, 'sawtooth', 0.13);
                            burst(e.x + e.w / 2, e.y + e.h / 2, '#ef4444', 16);
                            spawnFloatingText(e.x + e.w / 2, e.y - 8, '+100', '#4ade80');
                            addScore(100);
                            break;
                        }
                    }
                }

                if (!gone && boss && boss.alive) {
                    if (b.x > boss.x && b.x < boss.x + boss.w && b.y > boss.y && b.y < boss.y + boss.h) {
                        boss.hp -= b.dmg;
                        gone = true;
                        burst(b.x, b.y, '#f97316', 7);
                        spawnFloatingText(b.x, b.y - 10, `-${b.dmg}`, '#fbbf24');
                        updateHUD();
                        if (boss.hp <= 0) {
                            boss.alive = false;
                            arenaLocked = false;
                            document.getElementById('boss-hud').classList.add('hidden');
                            playEarthquakeExplosion();
                            addScreenShake(16, 0.5);
                            hitStopTimer = 0.06;
                            spawnGroundSlamDebris(boss.x + boss.w / 2, boss.floorY, boss.cfg.shockR);
                            burst(boss.x + boss.w / 2, boss.y + boss.h / 2, '#facc15', 36);
                            addScore(500);
                            equipWeapon('boss_laser', 90);
                            openStageClearModal();
                            ctx.restore();
                            return;
                        }
                    }
                }

                if (gone) bullets.splice(i, 1);
            }

            if (!boss && player.x > arenaEndX - 140) {
                addScore(200);
                openStageClearModal();
                ctx.restore();
                return;
            }

            for (const c of coins) {
                if (c.taken) continue;
                const px = player.x + player.w / 2;
                const py = player.y + player.h / 2;
                if (Math.hypot(px - c.x, py - c.y) < c.r + 24) {
                    c.taken = true;
                    sfx(680, 1040, 0.09, 'sine', 0.1);
                    burst(c.x, c.y, '#f59e0b', 7);
                    spawnFloatingText(c.x, c.y - 8, '+20', '#facc15');
                    addScore(20);
                }
            }

            for (const e of enemies) {
                if (!e.alive) continue;
                e.x += e.spd * dt;
                if (e.x < e.minX) { e.x = e.minX; e.spd = Math.abs(e.spd); }
                if (e.x > e.maxX) { e.x = e.maxX; e.spd = -Math.abs(e.spd); }
                if (['wasp', 'bat', 'spark', 'drone'].includes(e.type)) {
                    e.y = e.baseY + Math.sin(now * 0.007 + e.phase) * 16;
                }

                const hitX = player.x + player.w > e.x + 5 && player.x < e.x + e.w - 5;
                const hitY = player.y + player.h > e.y + 5 && player.y < e.y + e.h - 5;
                if (hitX && hitY) {
                    const stomp = player.vy > 0 && prevBottom <= e.y + 16;
                    if (stomp) {
                        e.alive = false;
                        player.vy = -480;
                        player.jumpsLeft = 2;
                        sfx(280, 720, 0.13, 'triangle', 0.13);
                        burst(e.x + e.w / 2, e.y + e.h / 2, '#ef4444', 15);
                        spawnFloatingText(e.x + e.w / 2, e.y - 8, '+100', '#4ade80');
                        addScore(100);
                    } else {
                        hurtPlayer();
                    }
                }
            }

            if (boss && boss.alive && arenaLocked) {
                boss.stateTimer -= dt * 60;

                if (boss.state === 'patrol') {
                    boss.x += boss.vx * dt;
                    if (boss.x < boss.minX) { boss.x = boss.minX; boss.vx = Math.abs(boss.vx); }
                    if (boss.x > boss.maxX) { boss.x = boss.maxX; boss.vx = -Math.abs(boss.vx); }

                    if (boss.stateTimer <= 0) {
                        if (Math.random() < 0.62) {
                            boss.state = 'windup';
                            boss.stateTimer = boss.cfg.tier >= 3 ? 20 : 28;
                            sfx(180, 320, 0.2, 'sine', 0.12);
                        } else {
                            const bx = boss.x + boss.w / 2;
                            const by = boss.y + boss.h * 0.45;
                            const tx = (player.x + player.w / 2) - bx;
                            const ty = (player.y + player.h / 2) - by;
                            const baseA = Math.atan2(ty, tx);
                            const shots = boss.cfg.tier >= 4 ? [-0.16, 0, 0.16] : (boss.cfg.tier >= 2 ? [-0.09, 0.09] : [0]);
                            for (const sp of shots) {
                                enemyBullets.push({
                                    x: bx, y: by,
                                    vx: Math.cos(baseA + sp) * boss.cfg.bulletSpeed,
                                    vy: Math.sin(baseA + sp) * boss.cfg.bulletSpeed,
                                    life: 3.5
                                });
                            }
                            sfx(150, 70, 0.16, 'sawtooth', 0.11);
                            boss.stateTimer = boss.cfg.interval;
                        }
                    }
                } else if (boss.state === 'windup') {
                    if (boss.stateTimer <= 0) {
                        boss.state = 'leap';
                        const targetCenterX = Math.max(boss.minX + boss.w / 2, Math.min(boss.maxX + boss.w / 2, player.x + player.w / 2));
                        const bossCenterX = boss.x + boss.w / 2;
                        const airTime = boss.cfg.tier >= 4 ? 0.68 : 0.85;
                        boss.vx = (targetCenterX - bossCenterX) / airTime;
                        boss.vy = boss.cfg.tier >= 4 ? -860 : -780;
                        sfx(120, 420, 0.25, 'triangle', 0.15);
                    }
                } else if (boss.state === 'leap') {
                    boss.x += boss.vx * dt;
                    if (boss.x < boss.minX) boss.x = boss.minX;
                    if (boss.x > boss.maxX) boss.x = boss.maxX;

                    const grav = boss.vy > 0 ? boss.cfg.leapGrav : 1700;
                    boss.vy += grav * dt;
                    boss.y += boss.vy * dt;

                    if (boss.y >= boss.floorY - boss.h) {
                        boss.y = boss.floorY - boss.h;
                        boss.vy = 0;
                        boss.state = 'slam_recover';
                        boss.stateTimer = boss.cfg.tier >= 4 ? 28 : 40;

                        const impactX = boss.x + boss.w / 2;
                        playEarthquakeExplosion();
                        addScreenShake(18 + boss.cfg.tier * 2, 0.5);
                        hitStopTimer = 0.045;
                        spawnGroundSlamDebris(impactX, boss.floorY, boss.cfg.shockR);
                        burst(impactX, boss.floorY - 8, '#f97316', 28);

                        const distToImpact = Math.abs((player.x + player.w / 2) - impactX);
                        if (distToImpact < boss.cfg.slamRadius && player.onGround) {
                            hurtPlayer();
                        }
                    }
                } else if (boss.state === 'slam_recover') {
                    if (boss.stateTimer <= 0) {
                        boss.state = 'patrol';
                        boss.vx = (player.x > boss.x ? 1 : -1) * boss.cfg.speed;
                        boss.stateTimer = boss.cfg.interval;
                    }
                }

                const bHitX = player.x + player.w > boss.x + 10 && player.x < boss.x + boss.w - 10;
                const bHitY = player.y + player.h > boss.y + 10 && player.y < boss.y + boss.h - 10;
                if (bHitX && bHitY) hurtPlayer();
            }

            for (let i = enemyBullets.length - 1; i >= 0; i--) {
                const eb = enemyBullets[i];
                eb.x += eb.vx * dt;
                eb.y += eb.vy * dt;
                eb.life -= dt;

                if (eb.x > player.x && eb.x < player.x + player.w && eb.y > player.y && eb.y < player.y + player.h) {
                    hurtPlayer();
                    enemyBullets.splice(i, 1);
                    continue;
                }
                if (eb.life <= 0 || eb.x < camX - 100 || eb.x > camX + viewW + 100 || eb.y > viewH + 80) {
                    enemyBullets.splice(i, 1);
                }
            }

            let desiredCam = Math.max(0, player.x - viewW * 0.34);
            if (arenaLocked) {
                const minArenaCam = Math.max(0, arenaStartX - 30);
                const maxArenaCam = Math.max(minArenaCam, arenaEndX - viewW + 30);
                desiredCam = Math.max(minArenaCam, Math.min(maxArenaCam, desiredCam));
            }
            camX += (desiredCam - camX) * Math.min(1, dt * 8);
        }

        // Ground: dirt body with textured soil and a lit grass edge.
        const groundTop = Math.max(325, viewH - 110);
        const night = stage >= 7;
        const dirt = ctx.createLinearGradient(0, groundTop, 0, viewH + 30);
        dirt.addColorStop(0, night ? '#3b2f4a' : '#7c4a21');
        dirt.addColorStop(.35, night ? '#2a2038' : '#5b3417');
        dirt.addColorStop(1, night ? '#0f0a1a' : '#26150a');
        ctx.fillStyle = dirt;
        ctx.fillRect(0, groundTop + 3, viewW, viewH - groundTop + 40);
        ctx.fillStyle = 'rgba(0,0,0,.18)';
        for (let gx = -((camX*.9)%64); gx < viewW; gx += 64) {
            const k = Math.floor((gx + camX*.9) / 64);
            ctx.beginPath(); ctx.ellipse(gx + 20, groundTop + 30 + (k*37%40), 7 + (k%3)*3, 4, 0, 0, Math.PI*2); ctx.fill();
        }
        const grass = ctx.createLinearGradient(0, groundTop - 2, 0, groundTop + 14);
        grass.addColorStop(0, night ? '#6d5bd0' : '#a3e635');
        grass.addColorStop(1, night ? '#3b2f8a' : '#4d7c0f');
        ctx.fillStyle = grass;
        ctx.fillRect(0, groundTop - 2, viewW, 16);
        ctx.fillStyle = night ? '#8b7bff' : '#bef264';
        for (let gx = -((camX)%14); gx < viewW; gx += 14) {
            ctx.beginPath(); ctx.moveTo(gx, groundTop - 2); ctx.lineTo(gx + 3, groundTop - 9); ctx.lineTo(gx + 7, groundTop - 2); ctx.fill();
        }

        for (const p of platforms) {
            const sx = p.x - camX;
            if (sx + p.w < -40 || sx > viewW + 40) continue;
            ctx.save();
            ctx.shadowColor = p.moving ? 'rgba(56,189,248,.55)' : 'rgba(2,6,23,.4)';
            ctx.shadowBlur = p.moving ? 18 : 12; ctx.shadowOffsetY = 4;
            const body = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
            body.addColorStop(0, p.moving ? '#0ea5e9' : (night ? '#4c3f7a' : '#8a5a2b'));
            body.addColorStop(1, p.moving ? '#0c4a6e' : (night ? '#1e1536' : '#3d2410'));
            ctx.fillStyle = body;
            ctx.beginPath(); ctx.roundRect(sx, p.y, p.w, p.h, 8); ctx.fill();
            ctx.restore();
            ctx.fillStyle = p.moving ? '#e0f2fe' : (night ? '#8b7bff' : '#84cc16');
            ctx.beginPath(); ctx.roundRect(sx, p.y - 1, p.w, 7, [8, 8, 2, 2]); ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,.22)';
            ctx.fillRect(sx + 6, p.y + 1, Math.max(0, p.w - 12), 2);
            ctx.fillStyle = 'rgba(0,0,0,.2)';
            for (let tx = sx + 16; tx < sx + p.w - 10; tx += 30) ctx.fillRect(tx, p.y + 11, 12, 2);
        }

        ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.5;
        for (const cr of groundCracks) {
            const sx = cr.x - camX;
            if (sx < -80 || sx > viewW + 80) continue;
            ctx.beginPath();
            ctx.moveTo(sx - 35, cr.y + 2); ctx.lineTo(sx - 14, cr.y + 14);
            ctx.lineTo(sx, cr.y + 6); ctx.lineTo(sx + 16, cr.y + 18); ctx.lineTo(sx + 38, cr.y + 3);
            ctx.stroke();
        }

        drawArenaGates();

        for (const c of crates) {
            if (!c.alive) continue;
            const sx = c.x - camX;
            if (sx + c.w < -30 || sx > viewW + 30) continue;
            ctx.fillStyle = '#d97706'; ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 2.5;
            ctx.beginPath(); ctx.roundRect(sx, c.y, c.w, c.h, 5); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#fef08a'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
            ctx.fillText('★', sx + c.w / 2, c.y + 22);
        }

        for (const wd of weaponDrops) {
            const sx = wd.x - camX;
            const wObj = WEAPONS[wd.wKey];
            ctx.save(); ctx.translate(sx, wd.y);
            ctx.fillStyle = '#0f172a'; ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.roundRect(-34, -12, 68, 24, 8); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#fde047'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
            ctx.fillText(wObj.name, 0, 4);
            ctx.restore();
        }

        for (const c of coins) {
            if (c.taken) continue;
            const sx = c.x - camX;
            const sy = c.y + Math.sin(now * 0.005 + c.bob) * 5;
            if (sx < -30 || sx > viewW + 30) continue;
            ctx.save();
            ctx.shadowColor = '#facc15'; ctx.shadowBlur = 15;
            const coinGrad = ctx.createRadialGradient(sx-3,sy-4,1,sx,sy,c.r+3);
            coinGrad.addColorStop(0,'#fff7ae'); coinGrad.addColorStop(.45,'#facc15'); coinGrad.addColorStop(1,'#b45309');
            ctx.fillStyle = coinGrad; ctx.strokeStyle = '#78350f'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(sx, sy, c.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.restore();
        }

        drawEnemies(now);
        drawBoss();

        for (const eb of enemyBullets) {
            const bx = eb.x - camX;
            ctx.fillStyle = 'rgba(249, 115, 22, 0.35)'; ctx.beginPath(); ctx.arc(bx, eb.y, 15, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.arc(bx, eb.y, 9, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(bx, eb.y, 4, 0, Math.PI * 2); ctx.fill();
        }

        drawMosquitoWithAK(now);

        for (const b of bullets) {
            ctx.save();
            ctx.translate(b.x - camX, b.y);
            ctx.rotate(Math.atan2(b.vy, b.vx));
            ctx.shadowColor = b.color; ctx.shadowBlur = 12;
            ctx.fillStyle = b.color;
            ctx.beginPath(); ctx.roundRect(-9, -3, 18, 6, 3); ctx.fill();
            ctx.restore();
        }

        for (let i = casings.length - 1; i >= 0; i--) {
            const cs = casings[i];
            cs.x += cs.vx * dt; cs.y += cs.vy * dt; cs.vy += 980 * dt;
            cs.rot += cs.vrot * dt; cs.life -= dt;
            if (cs.life <= 0) { casings.splice(i, 1); continue; }
            ctx.save(); ctx.translate(cs.x - camX, cs.y); ctx.rotate(cs.rot);
            ctx.fillStyle = '#eab308'; ctx.fillRect(-3, -1.5, 6, 3); ctx.restore();
        }

        for (let i = debris.length - 1; i >= 0; i--) {
            const db = debris[i];
            db.x += db.vx * dt; db.y += db.vy * dt; db.vy += 1350 * dt;
            db.rot += db.vrot * dt; db.life -= dt;
            if (db.y + db.size / 2 >= db.floorY && db.vy > 0) {
                db.y = db.floorY - db.size / 2; db.vy *= -0.45; db.vx *= 0.72; db.vrot *= 0.6;
            }
            if (db.life <= 0) { debris.splice(i, 1); continue; }
            ctx.save(); ctx.globalAlpha = Math.min(1, db.life);
            ctx.translate(db.x - camX, db.y); ctx.rotate(db.rot);
            ctx.fillStyle = db.color; ctx.fillRect(-db.size / 2, -db.size / 2, db.size, db.size * 0.75); ctx.restore();
        }
        ctx.globalAlpha = 1;

        for (let i = shockwaves.length - 1; i >= 0; i--) {
            const sw = shockwaves[i];
            sw.r += 680 * dt; sw.alpha -= dt * 2.4;
            if (sw.alpha <= 0) { shockwaves.splice(i, 1); continue; }
            ctx.save(); ctx.strokeStyle = `rgba(249, 115, 22, ${Math.max(0, sw.alpha)})`; ctx.lineWidth = 6;
            ctx.beginPath(); ctx.ellipse(sw.x - camX, sw.y, sw.r, sw.r * 0.28, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
        }

        for (let i = particles.length - 1; i >= 0; i--) {
            const pt = particles[i];
            pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 520 * dt; pt.life -= dt * 2.4;
            if (pt.life <= 0) { particles.splice(i, 1); continue; }
            ctx.globalAlpha = Math.max(0, pt.life);
            ctx.fillStyle = pt.color; ctx.fillRect(pt.x - camX, pt.y, pt.size, pt.size);
        }
        ctx.globalAlpha = 1;

        for (let i = floatingTexts.length - 1; i >= 0; i--) {
            const ft = floatingTexts[i];
            ft.y += ft.vy * dt;
            ft.life -= dt;
            if (ft.life <= 0) { floatingTexts.splice(i, 1); continue; }
            ctx.save();
            ctx.globalAlpha = Math.min(1, ft.life * 1.5);
            ctx.font = 'bold 13px sans-serif';
            ctx.textAlign = 'center';
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 3;
            ctx.strokeText(ft.text, ft.x - camX, ft.y);
            ctx.fillStyle = ft.color;
            ctx.fillText(ft.text, ft.x - camX, ft.y);
            ctx.restore();
        }

        if (bannerTimer > 0 && bannerText) {
            ctx.save(); ctx.globalAlpha = Math.min(1, bannerTimer);
            ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
            ctx.beginPath(); ctx.roundRect(viewW / 2 - 175, 86, 350, 36, 12); ctx.fill();
            ctx.fillStyle = '#facc15'; ctx.font = 'bold 13.5px sans-serif'; ctx.textAlign = 'center';
            ctx.fillText(bannerText, viewW / 2, 109); ctx.restore();
        }

        // Cinematic vignette and creators' credit.
        const vg = ctx.createRadialGradient(viewW/2, viewH/2, Math.min(viewW, viewH)*.45, viewW/2, viewH/2, Math.max(viewW, viewH)*.75);
        vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.38)');
        ctx.fillStyle = vg; ctx.fillRect(0, 0, viewW, viewH);
        ctx.save();
        ctx.globalAlpha = .55; ctx.font = '700 10px sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#fff'; ctx.fillText('Made by Malek Khalouf and Akram Kalkal', viewW / 2, viewH - 6);
        ctx.restore();

        ctx.restore();
    }

    requestAnimationFrame(loop);

    // Installable offline mode (PWA).
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
        window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
    }
