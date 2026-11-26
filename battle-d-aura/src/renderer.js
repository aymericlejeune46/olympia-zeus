// Expressive 60 FPS HTML5 Canvas 2D renderer for Battle d'Aura (Loop 2 Upgraded):
// - 4 street arenas + solo Move-Dex studio stage
// - Animated smartphone-filming crowd with flashes
// - Articulated 2D characters with matching hands, distinct rival looks, and signature move props
// - Clean Z-order (popups never obscure Stare-Down or Timing Ring)

import { FAMILIES, getAuraColorById, getSkinById } from './data.js';

export class ArenaRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.time = 0;
    this.shake = 0;
    this.flash = 0;
    this.speedlines = 0;
    this.speedlineColor = '#FFB800';
    this.popups = [];
    this.particles = [];
    this.crowd = this.generateCrowd();
    this.width = 420;
    this.height = 420;
  }

  generateCrowd() {
    const members = [];
    const count = 18;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      members.push({
        xFrac: 0.04 + t * 0.92,
        scale: 0.72 + Math.sin(i * 1.7) * 0.14,
        phase: i * 0.65,
        hasPhone: i % 2 === 0 || i % 3 === 0,
        flashTimer: Math.random() * 4,
        shirtColor: ['#1D222B', '#28232E', '#1F2A2B', '#2B2120', '#242A36'][i % 5]
      });
    }
    return members;
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = rect.width;
    this.height = rect.height;
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  clearTransientOverlays() {
    this.popups = [];
  }

  triggerImpact({ shake = 8, flash = 0.28, speedlines = 0, color = '#FFB800', burstX = 0.3, burstY = 0.56 }) {
    this.shake = Math.max(this.shake, shake);
    this.flash = Math.max(this.flash, flash);
    if (speedlines > 0) {
      this.speedlines = Math.max(this.speedlines, speedlines);
      this.speedlineColor = color;
    }
    const px = this.width * burstX;
    const py = this.height * burstY;
    for (let i = 0; i < 20; i++) {
      const angle = (Math.PI * 2 * i) / 20 + Math.random() * 0.3;
      const spd = 65 + Math.random() * 145;
      this.particles.push({
        x: px,
        y: py,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 35,
        life: 0.55 + Math.random() * 0.35,
        maxLife: 0.9,
        size: 3 + Math.random() * 4.5,
        color
      });
    }
  }

  addPopup(text, xFrac, yFrac, color = '#FFB800', size = 20) {
    this.popups.push({
      text,
      x: this.width * xFrac,
      y: this.height * yFrac,
      vy: -42,
      life: 1.25,
      maxLife: 1.25,
      color,
      size
    });
  }

  updateEffects(dt) {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 26);
    this.flash = Math.max(0, this.flash - dt * 1.4);
    this.speedlines = Math.max(0, this.speedlines - dt * 1.2);

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.y += p.vy * dt;
      p.vy *= 0.96;
      p.life -= dt;
      if (p.life <= 0) this.popups.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 180 * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    for (const c of this.crowd) {
      c.flashTimer -= dt;
      if (c.flashTimer <= 0) {
        c.flashTimer = 1.6 + Math.random() * 3.8;
      }
    }
  }

  render(state, profile, dt, options = {}) {
    this.updateEffects(dt);
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    if (!w || !h) return;

    const floorFrac = options.floorFrac ?? 0.78;
    const soloMode = Boolean(options.soloMode);
    const poseCaption = options.poseCaption || '';

    ctx.save();
    if (this.shake > 0.2) {
      const sx = (Math.random() - 0.5) * this.shake * 2;
      const sy = (Math.random() - 0.5) * this.shake * 2;
      ctx.translate(sx, sy);
    }

    const arenaId = state?.rival?.arenaId || 'lycee';
    const hypeFrac = (state?.hype || 0) / 100;
    const floorY = h * floorFrac;
    const horizonY = floorY - h * 0.15;

    // 1. Arena Sky & Urban Backdrop
    this.drawArenaBackdrop(ctx, w, h, arenaId, hypeFrac, horizonY, soloMode);

    // 2. Manga Speedlines on big counters / ultimate
    if (this.speedlines > 0.02) {
      this.drawSpeedlines(ctx, w, h, this.speedlines, this.speedlineColor);
    }

    // 3. Background Spectator Circle
    if (!soloMode) {
      this.drawCrowd(ctx, w, h, horizonY, hypeFrac, state?.phase === 'RESOLVE' && !state?.lastExchange?.cringe);
    }

    // 4. Street Asphalt Circle Floor
    this.drawCircleFloor(ctx, w, h, floorY, horizonY, state, soloMode);

    // 5. Player & Rival Articulated Characters
    const playerSkin = getSkinById(profile?.skinId || 'street');
    const playerAura = getAuraColorById(profile?.auraColorId || 'gold');

    if (soloMode) {
      this.drawCharacter(ctx, {
        x: w * 0.5,
        y: floorY,
        facing: 1,
        skin: playerSkin,
        auraColor: playerAura.hex,
        auraPower: 0.85,
        anim: state?.playerAnim || { id: 'idle', time: this.time },
        label: '',
        scale: Math.min(0.95, h / 145)
      });
    } else {
      const rivalSkin = getSkinById(state?.rival?.skin || 'leo_street');
      const rivalAuraHex = state?.rival?.accent || '#FF4D2D';
      const playerX = w * 0.28;
      const rivalX = w * 0.72;

      const playerPower = state ? Math.max(0.18, state.balance / 100 + state.streak * 0.12) : 0.65;
      const rivalPower = state ? Math.max(0.18, 1 - state.balance / 100) : 0.45;

      this.drawCharacter(ctx, {
        x: playerX,
        y: floorY,
        facing: 1,
        skin: playerSkin,
        auraColor: playerAura.hex,
        auraPower: playerPower,
        anim: state?.playerAnim || { id: 'idle', time: this.time },
        label: options.hideLabels ? '' : 'TOI'
      });

      this.drawCharacter(ctx, {
        x: rivalX,
        y: floorY,
        facing: -1,
        skin: rivalSkin,
        auraColor: rivalAuraHex,
        auraPower: rivalPower,
        anim: state?.rivalAnim || { id: 'idle', time: this.time },
        label: options.hideLabels ? '' : state?.rival?.name?.split(' ')[0]?.toUpperCase() || 'RIVAL'
      });

      // Home showcase caption pill
      if (poseCaption) {
        ctx.save();
        ctx.font = '800 11px "Space Grotesk", sans-serif';
        const tw = ctx.measureText(poseCaption).width + 24;
        ctx.fillStyle = 'rgba(13, 16, 22, 0.84)';
        ctx.beginPath();
        ctx.roundRect(14, 14, tw, 26, 13);
        ctx.fill();
        ctx.fillStyle = playerAura.hex;
        ctx.textAlign = 'left';
        ctx.fillText(poseCaption, 26, 31);
        ctx.restore();
      }

      // Rival Intent Speech Bubble during CHOOSE
      if (state?.phase === 'CHOOSE' && state.rivalIntent) {
        this.drawRivalTelegraph(ctx, rivalX, floorY - 148, state.rivalIntent);
      }
    }

    // 6. Particles
    for (const pt of this.particles) {
      const alpha = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 7. Floating TikTok Aura Popups (drawn BEFORE QTE/Stare-Down so they NEVER overlap overlays!)
    if (state?.phase !== 'STARE_DOWN' && state?.phase !== 'TIMING') {
      for (const p of this.popups) {
        const alpha = Math.min(1, p.life / 0.42);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = `900 ${p.size}px "Space Grotesk", sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#0D1014';
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
        ctx.restore();
      }
    }

    // 8. Active QTE Timing Ring overlay (cleanly above character heads)
    if (state?.phase === 'TIMING' && state.activeMove) {
      this.drawTimingRing(ctx, w * 0.5, Math.min(h * 0.33, floorY - 145), state.timing, state.activeMove);
    }

    // 9. Active Stare-Down Overlay
    if (state?.phase === 'STARE_DOWN') {
      this.drawStareDownOverlay(ctx, w, h, state.stareDown);
    }

    // 10. Camera Flash Overlay
    if (this.flash > 0.01) {
      ctx.fillStyle = `rgba(255, 250, 238, ${Math.min(0.65, this.flash)})`;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
  }

  drawArenaBackdrop(ctx, w, h, arenaId, hypeFrac, horizonY, soloMode) {
    const themes = {
      lycee: { top: '#1C2634', mid: '#3D3542', horizon: '#F08A4B' },
      metro: { top: '#101B24', mid: '#19323C', horizon: '#00A896' },
      malaga: { top: '#241826', mid: '#6E2E3B', horizon: '#FF8A3D' },
      republique: { top: '#0D111A', mid: '#1E2738', horizon: '#E63946' }
    };
    const th = themes[arenaId] || themes.lycee;

    const grad = ctx.createLinearGradient(0, 0, 0, horizonY + 20);
    grad.addColorStop(0, th.top);
    grad.addColorStop(0.55, th.mid);
    grad.addColorStop(1, th.horizon);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Warm sun / spotlight glow on horizon
    const sunGrad = ctx.createRadialGradient(w * 0.5, horizonY * 0.72, 10, w * 0.5, horizonY * 0.72, w * 0.52);
    sunGrad.addColorStop(0, `rgba(255, 224, 150, ${0.30 + hypeFrac * 0.25})`);
    sunGrad.addColorStop(1, 'rgba(255, 184, 0, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, w, horizonY + 30);

    if (soloMode) return;

    ctx.fillStyle = 'rgba(13, 16, 22, 0.55)';
    if (arenaId === 'lycee') {
      ctx.fillRect(0, horizonY - 96, w * 0.36, 98);
      ctx.fillRect(w * 0.66, horizonY - 84, w * 0.34, 86);
      ctx.fillStyle = 'rgba(255, 214, 130, 0.22)';
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 4; c++) {
          ctx.fillRect(14 + c * 26, horizonY - 82 + r * 22, 14, 11);
        }
      }
      ctx.strokeStyle = 'rgba(255, 249, 238, 0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, horizonY);
      ctx.lineTo(w * 0.5, Math.max(36, horizonY - 132));
      ctx.stroke();
      ctx.strokeRect(w * 0.5 - 22, Math.max(12, horizonY - 156), 44, 26);
    } else if (arenaId === 'malaga') {
      this.drawPalm(ctx, w * 0.12, horizonY + 4, 1.0);
      this.drawPalm(ctx, w * 0.88, horizonY + 4, -0.95);
    } else if (arenaId === 'metro') {
      ctx.strokeStyle = 'rgba(0, 212, 170, 0.35)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(w * 0.5, horizonY, w * 0.34, Math.PI, 0);
      ctx.stroke();
    } else {
      ctx.save();
      const sweep = Math.sin(this.time * 1.4) * 0.32;
      for (const sx of [w * 0.15, w * 0.85]) {
        ctx.fillStyle = 'rgba(255, 184, 0, 0.09)';
        ctx.beginPath();
        ctx.moveTo(sx, 14);
        ctx.lineTo(w * 0.5 + sweep * w - 55, horizonY + 40);
        ctx.lineTo(w * 0.5 + sweep * w + 55, horizonY + 40);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  drawPalm(ctx, x, y, dir) {
    ctx.save();
    ctx.strokeStyle = 'rgba(18, 14, 24, 0.65)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 14 * dir, y - 62, x + 24 * dir, y - 122);
    ctx.stroke();
    const tx = x + 24 * dir;
    const ty = y - 122;
    ctx.lineWidth = 4;
    for (let a = -2.4; a <= 0.7; a += 0.6) {
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.quadraticCurveTo(tx + Math.cos(a) * 26, ty + Math.sin(a) * 16 - 8, tx + Math.cos(a) * 44, ty + Math.sin(a) * 30 + 10);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawSpeedlines(ctx, w, h, alpha, color) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.45, alpha * 0.5);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    const cx = w * 0.5;
    const cy = h * 0.5;
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2 + this.time * 0.8;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (w * 0.2), cy + Math.sin(a) * (h * 0.2));
      ctx.lineTo(cx + Math.cos(a) * (w * 0.78), cy + Math.sin(a) * (h * 0.78));
      ctx.stroke();
    }
    ctx.restore();
  }

  drawCrowd(ctx, w, h, horizonY, hypeFrac, cheering) {
    const baseY = horizonY + 4;
    const beatBounce = Math.abs(Math.sin(this.time * 6.4)) * (cheering ? 9 : 3.2 + hypeFrac * 4);

    for (const c of this.crowd) {
      const cx = c.xFrac * w;
      const bob = Math.sin(this.time * 5.2 + c.phase) * 2.2 - beatBounce * (0.6 + (c.phase % 0.5));
      const cy = baseY + bob;
      const sc = c.scale;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(sc, sc);

      ctx.fillStyle = c.shirtColor;
      ctx.beginPath();
      ctx.roundRect(-15, -2, 30, 38, 11);
      ctx.fill();

      ctx.fillStyle = '#15181F';
      ctx.beginPath();
      ctx.arc(0, -13, 10.5, 0, Math.PI * 2);
      ctx.fill();

      if (c.hasPhone) {
        const armY = cheering ? -30 : -21;
        ctx.strokeStyle = c.shirtColor;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(10, 4);
        ctx.lineTo(13, armY + 6);
        ctx.stroke();

        ctx.fillStyle = '#E8F7FF';
        ctx.fillRect(9.5, armY - 6, 7.5, 11.5);
        if (c.flashTimer < 0.12 || (cheering && Math.sin(this.time * 18 + c.phase) > 0.85)) {
          ctx.fillStyle = 'rgba(255, 252, 224, 0.85)';
          ctx.beginPath();
          ctx.arc(13, armY, 12, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  drawCircleFloor(ctx, w, h, floorY, horizonY, state, soloMode) {
    const floorGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    floorGrad.addColorStop(0, '#1B1E25');
    floorGrad.addColorStop(1, '#101216');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    const cx = w * 0.5;
    const cy = floorY + 4;
    const rx = soloMode ? w * 0.30 : w * 0.43;
    const ry = soloMode ? Math.min(20, h * 0.1) : Math.min(48, h * 0.12);

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 249, 238, 0.25)';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (!soloMode) {
      const bal = (state?.balance ?? 50) / 100;
      const splitX = w * (0.15 + bal * 0.7);
      const leftGrad = ctx.createLinearGradient(0, cy, splitX, cy);
      leftGrad.addColorStop(0, 'rgba(255, 184, 0, 0.04)');
      leftGrad.addColorStop(1, 'rgba(255, 184, 0, 0.16)');
      ctx.fillStyle = leftGrad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx - 4, ry - 4, 0, Math.PI * 0.5, Math.PI * 1.5);
      ctx.fill();
    }
    ctx.restore();
  }

  computePose(anim) {
    const id = anim?.id || 'idle';
    const t = anim?.time || 0;
    const p = {
      offsetY: 0,
      offsetX: 0,
      torsoTilt: 0,
      headTilt: 0,
      scaleX: 1,
      lArmAngle: 0.36,
      lForearmAngle: 0.26,
      rArmAngle: -0.36,
      rForearmAngle: -0.26,
      lLegAngle: 0.14,
      rLegAngle: -0.14,
      crouch: 0,
      lying: false,
      expression: 'deadpan'
    };

    if (id === 'idle') {
      const b = Math.sin(t * 4.2);
      p.offsetY = b * 2.5;
      p.lArmAngle = 0.35 + b * 0.06;
      p.rArmAngle = -0.35 - b * 0.06;
    } else if (id === 'windup' || id === 'telegraph') {
      const b = Math.sin(t * 9);
      p.crouch = 7;
      p.torsoTilt = -0.1;
      p.lArmAngle = -0.6 + b * 0.15;
      p.rArmAngle = 0.6 - b * 0.15;
      p.expression = 'smug';
    } else if (id === 'six_seven') {
      const wave = Math.sin(t * 11);
      p.lArmAngle = -0.95 + wave * 0.38;
      p.lForearmAngle = -0.7;
      p.rArmAngle = -0.95 - wave * 0.38;
      p.rForearmAngle = -0.7;
      p.torsoTilt = wave * 0.06;
      p.expression = 'deadpan';
    } else if (id === 'six_seven_floor') {
      p.lying = true;
      const wave = Math.sin(t * 11);
      p.lArmAngle = -1.3 + wave * 0.35;
      p.rArmAngle = -1.3 - wave * 0.35;
      p.expression = 'deadpan';
    } else if (id === 'mewing') {
      p.rArmAngle = -1.35;
      p.rForearmAngle = -1.25;
      p.lArmAngle = 0.42;
      p.headTilt = -0.12;
      p.torsoTilt = -0.06;
      p.expression = 'smug';
    } else if (id === 'take_the_l') {
      const hop = Math.abs(Math.sin(t * 12));
      p.offsetY = -hop * 14;
      p.rArmAngle = -2.2;
      p.rForearmAngle = -0.8;
      p.lArmAngle = 0.8;
      p.lLegAngle = Math.sin(t * 12) * 0.45;
      p.rLegAngle = -Math.sin(t * 12) * 0.45;
      p.expression = 'smug';
    } else if (id === 'piccolo') {
      p.lArmAngle = 0.95;
      p.lForearmAngle = -1.35;
      p.rArmAngle = -0.95;
      p.rForearmAngle = 1.35;
      p.torsoTilt = -0.05;
      p.expression = 'deadpan';
    } else if (id === 'boat_kid') {
      const w1 = Math.sin(t * 6.5);
      p.offsetY = Math.sin(t * 6.5) * 3;
      p.lArmAngle = -0.5 + w1 * 0.55;
      p.lForearmAngle = -0.5 + Math.cos(t * 6.5) * 0.4;
      p.rArmAngle = 0.5 + w1 * 0.55;
      p.rForearmAngle = 0.5 - Math.cos(t * 6.5) * 0.4;
      p.torsoTilt = w1 * 0.08;
      p.expression = 'deadpan';
    } else if (id === 'le_vent') {
      if (t < 0.45) {
        p.rArmAngle = -1.4;
        p.rForearmAngle = -0.1;
      } else {
        p.rArmAngle = -2.4;
        p.rForearmAngle = -1.2;
        p.headTilt = -0.2;
      }
      p.expression = 'smug';
    } else if (id === 'the_exit') {
      p.scaleX = -1;
      p.offsetX = -Math.min(26, t * 24);
      const stride = Math.sin(t * 8);
      p.lLegAngle = stride * 0.35;
      p.rLegAngle = -stride * 0.35;
      p.lArmAngle = -stride * 0.25;
      p.rArmAngle = stride * 0.25;
      p.expression = 'deadpan';
    } else if (id === 'siuuu') {
      if (t < 0.42) {
        const j = Math.sin((t / 0.42) * Math.PI);
        p.offsetY = -j * 42;
        p.scaleX = Math.cos((t / 0.42) * Math.PI);
        p.lArmAngle = -2.2;
        p.rArmAngle = 2.2;
      } else {
        p.crouch = 9;
        p.lLegAngle = 0.45;
        p.rLegAngle = -0.45;
        p.lArmAngle = 1.15;
        p.rArmAngle = -1.15;
        p.torsoTilt = 0.14;
        p.expression = 'hype';
      }
    } else if (id === 'dab_360') {
      if (t < 0.38) {
        p.offsetY = -Math.sin((t / 0.38) * Math.PI) * 34;
        p.scaleX = Math.cos((t / 0.38) * Math.PI * 2);
      }
      p.lArmAngle = -2.2;
      p.lForearmAngle = -0.1;
      p.rArmAngle = -1.45;
      p.rForearmAngle = -1.6;
      p.headTilt = 0.42;
      p.torsoTilt = -0.16;
      p.expression = 'deadpan';
    } else if (id === 'high_kick') {
      p.torsoTilt = -0.34;
      p.rLegAngle = -1.85;
      p.lLegAngle = 0.15;
      p.lArmAngle = 1.1;
      p.rArmAngle = -0.7;
      p.expression = 'deadpan';
    } else if (id === 'moscow_move') {
      p.crouch = 26;
      p.scaleX = Math.cos(t * 10);
      p.lLegAngle = 1.1;
      p.rLegAngle = -0.25;
      p.lArmAngle = 1.25;
      p.rArmAngle = -1.25;
      p.expression = 'deadpan';
    } else if (id === 'main_character') {
      p.offsetY = -20 + Math.sin(t * 7) * 5;
      p.lArmAngle = 1.1;
      p.rArmAngle = -1.1;
      p.headTilt = -0.18;
      p.expression = 'hype';
    } else if (id === 'stumble') {
      const w = Math.sin(t * 18);
      p.torsoTilt = 0.25 + w * 0.12;
      p.offsetX = -10;
      p.lArmAngle = -1.2 + w * 0.4;
      p.rArmAngle = 1.2 - w * 0.4;
      p.expression = 'laugh';
    } else if (id === 'victory') {
      p.offsetY = -Math.abs(Math.sin(t * 5)) * 10;
      p.lArmAngle = -2.3;
      p.rArmAngle = 2.3;
      p.expression = 'smug';
    } else if (id === 'defeat') {
      p.crouch = 12;
      p.torsoTilt = 0.35;
      p.headTilt = 0.35;
      p.expression = 'shock';
    }
    return p;
  }

  drawCharacter(ctx, cfg) {
    const { x, y, facing, skin, auraColor, auraPower, anim, label, scale = 1 } = cfg;
    const pose = this.computePose(anim);
    const handColor = skin.hat === 'frog' ? '#36B858' : '#F2C19B';

    ctx.save();
    ctx.translate(x + pose.offsetX * facing, y);
    ctx.scale(scale, scale);

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
    ctx.beginPath();
    ctx.ellipse(0, 4, pose.lying ? 48 : 30, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Signature ground props (Boat Kid water ripples, Moscow Move vortex, SIUUU shockwave)
    this.drawMoveFloorProps(ctx, anim, auraColor);

    // Dynamic Aura Flame / Halo behind character
    if (auraPower > 0.24 || anim?.id === 'main_character') {
      const intensity = anim?.id === 'main_character' ? 1.5 : Math.min(1.15, auraPower);
      this.drawAuraFlame(ctx, 0, -58 + pose.offsetY, auraColor, intensity);
    }

    ctx.save();
    ctx.translate(0, pose.offsetY);
    ctx.scale(facing * (Math.abs(pose.scaleX) < 0.15 ? 0.15 * Math.sign(pose.scaleX || 1) : pose.scaleX), 1);

    if (pose.lying) {
      ctx.translate(0, -14);
      ctx.rotate(-Math.PI * 0.48);
    }

    const hipY = -44 + pose.crouch;

    // Legs
    this.drawLimb(ctx, -9, hipY, -9 + Math.sin(pose.lLegAngle) * 42, hipY + Math.cos(pose.lLegAngle) * 42, 11, skin.pantsColor);
    this.drawLimb(ctx, 9, hipY, 9 + Math.sin(pose.rLegAngle) * 42, hipY + Math.cos(pose.rLegAngle) * 42, 11, skin.pantsColor);

    // Sneakers with accent sole
    const lFootX = -9 + Math.sin(pose.lLegAngle) * 42;
    const lFootY = hipY + Math.cos(pose.lLegAngle) * 42;
    const rFootX = 9 + Math.sin(pose.rLegAngle) * 42;
    const rFootY = hipY + Math.cos(pose.rLegAngle) * 42;
    ctx.fillStyle = '#FFF9EE';
    ctx.beginPath();
    ctx.roundRect(lFootX - 6, lFootY - 4, 17, 9, 4);
    ctx.roundRect(rFootX - 6, rFootY - 4, 17, 9, 4);
    ctx.fill();
    ctx.fillStyle = skin.accentColor;
    ctx.fillRect(lFootX - 5, lFootY + 3, 15, 2.5);
    ctx.fillRect(rFootX - 5, rFootY + 3, 15, 2.5);

    // Torso
    ctx.save();
    ctx.translate(0, hipY);
    ctx.rotate(pose.torsoTilt);

    // Back arm (matching skin-tone hand!)
    this.drawArm(ctx, -14, -34, pose.lArmAngle, pose.lForearmAngle, skin.topColor, handColor);

    // Hoodie / Jacket body
    ctx.fillStyle = skin.topColor;
    ctx.beginPath();
    ctx.roundRect(-18, -42, 36, 46, 12);
    ctx.fill();

    // Street stripe / tie detail
    ctx.fillStyle = skin.accentColor;
    if (skin.hat === 'glasses') {
      ctx.beginPath();
      ctx.moveTo(0, -38);
      ctx.lineTo(5, -18);
      ctx.lineTo(0, -10);
      ctx.lineTo(-5, -18);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillRect(-16, -24, 32, 6);
    }

    // Head
    ctx.save();
    ctx.translate(0, -56);
    ctx.rotate(pose.headTilt);

    ctx.fillStyle = handColor;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();

    if (skin.hat === 'cap') {
      ctx.fillStyle = skin.accentColor;
      ctx.beginPath();
      ctx.arc(0, -5, 17, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(0, -7, 23, 5);
    } else if (skin.hat === 'frog') {
      ctx.fillStyle = '#2FA84F';
      ctx.beginPath();
      ctx.arc(-10, -16, 7, 0, Math.PI * 2);
      ctx.arc(10, -16, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFF9EE';
      ctx.beginPath();
      ctx.arc(-10, -16, 4.5, 0, Math.PI * 2);
      ctx.arc(10, -16, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(-9, -16, 2.2, 0, Math.PI * 2);
      ctx.arc(11, -16, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (skin.hat === 'glasses') {
      ctx.fillStyle = '#6C7382';
      ctx.beginPath();
      ctx.arc(0, -4, 17, Math.PI, 0);
      ctx.fill();
    } else {
      ctx.fillStyle = '#171920';
      ctx.beginPath();
      ctx.arc(-1, -5, 17, Math.PI * 0.95, Math.PI * 0.05);
      ctx.fill();
    }

    this.drawFace(ctx, pose.expression, skin.hat);

    ctx.restore(); // head

    // Front arm
    this.drawArm(ctx, 14, -34, pose.rArmAngle, pose.rForearmAngle, skin.topColor, handColor);

    ctx.restore(); // torso
    ctx.restore(); // character transform

    // Signature upper-body / floating move props (unflipped so text/numbers read cleanly!)
    this.drawMoveAirProps(ctx, anim, facing, pose.offsetY, auraColor);

    // Crisp name pill beneath shadow
    if (label) {
      ctx.font = '800 11px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      const pillW = Math.max(66, ctx.measureText(label).width + 20);
      ctx.fillStyle = 'rgba(13, 16, 22, 0.82)';
      ctx.beginPath();
      ctx.roundRect(-pillW / 2, 12, pillW, 20, 10);
      ctx.fill();
      ctx.fillStyle = auraColor;
      ctx.fillText(label, 0, 26);
    }

    ctx.restore();
  }

  drawMoveFloorProps(ctx, anim, auraColor) {
    const id = anim?.id;
    const t = anim?.time || 0;
    ctx.save();
    if (id === 'boat_kid') {
      // Pacu Jalur stylized turquoise water ripples!
      ctx.strokeStyle = 'rgba(0, 212, 170, 0.65)';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 2; i++) {
        const r = 24 + ((t * 36 + i * 20) % 36);
        ctx.globalAlpha = 1 - (r - 24) / 36;
        ctx.beginPath();
        ctx.ellipse(0, 4, r, r * 0.28, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (id === 'siuuu' && t >= 0.42) {
      const k = Math.min(1, (t - 0.42) * 2.5);
      ctx.strokeStyle = auraColor;
      ctx.lineWidth = 4 * (1 - k);
      ctx.globalAlpha = 1 - k;
      ctx.beginPath();
      ctx.ellipse(0, 4, 24 + k * 54, 8 + k * 16, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (id === 'moscow_move') {
      ctx.strokeStyle = 'rgba(255, 184, 0, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 2, 38, 12, 0, t * 8, t * 8 + Math.PI * 1.4);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawMoveAirProps(ctx, anim, facing, offsetY, auraColor) {
    const id = anim?.id;
    const t = anim?.time || 0;
    ctx.save();
    ctx.textAlign = 'center';

    if (id === 'six_seven' || id === 'six_seven_floor') {
      const w = Math.sin(t * 11) * 10;
      const baseY = id === 'six_seven_floor' ? -46 : -96;
      ctx.font = '900 18px "JetBrains Mono", monospace';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#0D1014';
      ctx.fillStyle = '#FF4D2D';
      ctx.strokeText('6', -28, baseY + w);
      ctx.fillText('6', -28, baseY + w);
      ctx.fillStyle = '#FFB800';
      ctx.strokeText('7', 28, baseY - w);
      ctx.fillText('7', 28, baseY - w);
    } else if (id === 'mewing') {
      const spark = 0.65 + Math.sin(t * 14) * 0.35;
      ctx.globalAlpha = spark;
      ctx.font = '900 16px "Space Grotesk", sans-serif';
      ctx.fillStyle = '#FFF9EE';
      ctx.fillText('✦', 24 * facing, -92);
      ctx.font = '800 11px "Space Grotesk", sans-serif';
      ctx.fillStyle = '#00D4AA';
      ctx.fillText('SHHH', 22 * facing, -112);
    } else if (id === 'take_the_l') {
      ctx.font = '900 20px "Archivo Black", sans-serif';
      ctx.fillStyle = '#FF4D2D';
      ctx.strokeStyle = '#0D1014';
      ctx.lineWidth = 4;
      ctx.strokeText('L', 18 * facing, -118 + offsetY);
      ctx.fillText('L', 18 * facing, -118 + offsetY);
    } else if (id === 'piccolo' || id === 'le_vent') {
      // Dramatic anime wind streaks
      ctx.strokeStyle = id === 'le_vent' ? 'rgba(0, 212, 170, 0.7)' : 'rgba(255, 249, 238, 0.5)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const y = -35 - i * 28;
        const xOff = ((t * 110 + i * 35) % 80) - 40;
        ctx.beginPath();
        ctx.moveTo(xOff - 16, y);
        ctx.lineTo(xOff + 18, y);
        ctx.stroke();
      }
    } else if (id === 'main_character') {
      // Floating Golden Crown
      ctx.font = '24px sans-serif';
      ctx.fillText('👑', 0, -134 + offsetY);
      ctx.strokeStyle = auraColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, -68 + offsetY, 44 + Math.sin(t * 12) * 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawFace(ctx, expression, hat) {
    ctx.strokeStyle = '#151820';
    ctx.fillStyle = '#151820';
    ctx.lineWidth = 2.2;

    if (hat === 'shades') {
      ctx.fillRect(-1, -6, 15, 7);
      ctx.fillStyle = '#00D4AA';
      ctx.fillRect(1, -5, 4, 2);
    } else if (hat === 'glasses') {
      ctx.strokeRect(1, -6, 12, 7);
      ctx.beginPath();
      ctx.arc(7, -2.5, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (expression === 'laugh') {
      ctx.beginPath();
      ctx.moveTo(2, -5);
      ctx.lineTo(8, -2);
      ctx.lineTo(2, 1);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(6, -3, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(1, -8);
      ctx.lineTo(12, -7);
      ctx.stroke();
    }

    ctx.beginPath();
    if (expression === 'deadpan') {
      ctx.moveTo(2, 6);
      ctx.lineTo(11, 6);
    } else if (expression === 'smug') {
      ctx.moveTo(2, 6);
      ctx.quadraticCurveTo(8, 7, 12, 3);
    } else if (expression === 'hype') {
      ctx.fillStyle = '#151820';
      ctx.arc(7, 6, 4.5, 0, Math.PI * 2);
      ctx.fill();
      return;
    } else if (expression === 'laugh') {
      ctx.fillStyle = '#FF4D2D';
      ctx.arc(7, 6, 5, 0, Math.PI);
      ctx.fill();
      return;
    } else {
      ctx.arc(7, 8, 3, Math.PI, 0);
    }
    ctx.stroke();
  }

  drawLimb(ctx, x1, y1, x2, y2, width, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  drawArm(ctx, sx, sy, upperAngle, foreAngle, sleeveColor, handColor) {
    const ex = sx + Math.sin(upperAngle) * 23;
    const ey = sy + Math.cos(upperAngle) * 23;
    const hx = ex + Math.sin(upperAngle + foreAngle) * 20;
    const hy = ey + Math.cos(upperAngle + foreAngle) * 20;
    this.drawLimb(ctx, sx, sy, ex, ey, 9, sleeveColor);
    this.drawLimb(ctx, ex, ey, hx, hy, 8, sleeveColor);
    ctx.fillStyle = handColor;
    ctx.beginPath();
    ctx.arc(hx, hy, 5.2, 0, Math.PI * 2);
    ctx.fill();
  }

  drawAuraFlame(ctx, x, y, hex, intensity) {
    ctx.save();
    ctx.translate(x, y);
    const pulse = 1 + Math.sin(this.time * 9) * 0.08;
    const r = (34 + intensity * 30) * pulse;
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, r);
    grad.addColorStop(0, `${hex}66`);
    grad.addColorStop(0.55, `${hex}28`);
    grad.addColorStop(1, `${hex}00`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.85, r * 1.25, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `${hex}99`;
    for (let i = 0; i < 5; i++) {
      const a = (this.time * 2.4 + i * 1.25) % 1;
      const wx = Math.sin(i * 2.4 + this.time * 4) * 24 * intensity;
      const wy = 32 - a * 95;
      ctx.globalAlpha = (1 - a) * 0.7;
      ctx.beginPath();
      ctx.arc(wx, wy, 3.2 * (1 - a), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawRivalTelegraph(ctx, x, y, intent) {
    const fam = FAMILIES[intent.family];
    if (!fam) return;
    const bob = Math.sin(this.time * 7) * 3;
    const bx = Math.min(this.width - 82, Math.max(82, x));
    const by = Math.max(46, y + bob);

    ctx.save();
    ctx.translate(bx, by);
    ctx.fillStyle = 'rgba(13, 16, 22, 0.92)';
    ctx.strokeStyle = fam.color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-72, -26, 144, 48, 14);
    ctx.fill();
    ctx.stroke();

    ctx.font = '800 10px "Space Grotesk", sans-serif';
    ctx.fillStyle = fam.color;
    ctx.textAlign = 'center';
    ctx.fillText(`PRÉPARE : ${fam.icon} ${fam.label}`, 0, -7);

    ctx.font = '700 12px "Space Grotesk", sans-serif';
    ctx.fillStyle = '#FFF9EE';
    ctx.fillText(intent.moveName, 0, 12);
    ctx.restore();
  }

  drawTimingRing(ctx, cx, cy, timing, move) {
    const targetRadius = 38;
    const maxRadius = 90;
    const currentRadius = Math.max(10, maxRadius - (timing.progress * (maxRadius - targetRadius)) / timing.target);
    const diff = Math.abs(timing.progress - timing.target);
    const isPerfectZone = diff <= 0.085;
    const isGoodZone = diff <= 0.19;

    ctx.save();
    // Crisp dark circular stage cleanly positioned above characters
    ctx.fillStyle = 'rgba(12, 15, 20, 0.62)';
    ctx.beginPath();
    ctx.arc(cx, cy, maxRadius + 10, 0, Math.PI * 2);
    ctx.fill();

    // Sweet-spot gold band
    ctx.strokeStyle = isPerfectZone ? 'rgba(166, 255, 0, 0.55)' : 'rgba(255, 184, 0, 0.34)';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(cx, cy, targetRadius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = isPerfectZone ? '#A6FF00' : '#FFB800';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, targetRadius, 0, Math.PI * 2);
    ctx.stroke();

    // Active shrinking ring
    const ringColor = isPerfectZone ? '#A6FF00' : isGoodZone ? '#00D4AA' : '#FFF9EE';
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.arc(cx, cy, currentRadius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.font = '24px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(move.icon, cx, cy - 6);

    ctx.font = '900 11px "Space Grotesk", sans-serif';
    ctx.fillStyle = isPerfectZone ? '#A6FF00' : '#FFF9EE';
    ctx.fillText(isPerfectZone ? 'PARFAIT !' : 'TAPE !', cx, cy + 16);
    ctx.restore();
  }

  drawStareDownOverlay(ctx, w, h, sd) {
    const cx = w * 0.5;
    const cy = h * 0.31;
    const timeFrac = Math.max(0, 1 - sd.elapsed / sd.duration);

    ctx.save();
    ctx.fillStyle = sd.holding ? 'rgba(0, 212, 170, 0.14)' : 'rgba(255, 77, 45, 0.20)';
    ctx.fillRect(0, 0, w, h);

    const jx = (Math.random() - 0.5) * sd.shakeIntensity * 4.5;
    ctx.translate(jx, 0);
    ctx.fillStyle = 'rgba(13, 16, 22, 0.94)';
    ctx.strokeStyle = sd.holding ? '#00D4AA' : '#FF4D2D';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(cx - 144, cy - 58, 288, 118, 18);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = '900 15px "Space Grotesk", sans-serif';
    ctx.fillStyle = '#FFB800';
    ctx.fillText('🗿 NE SOURIS PAS !', cx, cy - 31);

    ctx.font = '700 13px "Space Grotesk", sans-serif';
    ctx.fillStyle = '#FFF9EE';
    ctx.fillText(sd.taunt, cx, cy - 8);

    // Calmness bar
    const bw = 224;
    ctx.fillStyle = '#242A36';
    ctx.beginPath();
    ctx.roundRect(cx - bw / 2, cy + 7, bw, 14, 7);
    ctx.fill();

    ctx.fillStyle = sd.holding ? '#00D4AA' : '#FF4D2D';
    ctx.beginPath();
    ctx.roundRect(cx - bw / 2, cy + 7, bw * (sd.calmness / 100), 14, 7);
    ctx.fill();

    // Remaining duration progress strip
    ctx.fillStyle = 'rgba(255, 249, 238, 0.18)';
    ctx.beginPath();
    ctx.roundRect(cx - bw / 2, cy + 27, bw, 5, 3);
    ctx.fill();
    ctx.fillStyle = '#FFB800';
    ctx.beginPath();
    ctx.roundRect(cx - bw / 2, cy + 27, bw * timeFrac, 5, 3);
    ctx.fill();

    ctx.font = '800 11px "Space Grotesk", sans-serif';
    ctx.fillStyle = sd.holding ? '#00D4AA' : '#FF8F7A';
    ctx.fillText(sd.holding ? 'SANG-FROID VERROUILLÉ — TIENS BON !' : 'MAINTIENS LE BOUTON EN BAS !', cx, cy + 48);
    ctx.restore();
  }
}
