/**
 * Valentine Heart Animation
 * Inspired by Li Xun's mathematical heart curve
 * 
 * Heart parametric equations:
 *   x(t) = 16 * sin³(t)
 *   y(t) = 13 * cos(t) - 5 * cos(2t) - 2 * cos(3t) - cos(4t)
 * 
 * Extended with shrink/expand animation for particle-based "beating" effect
 */

(function () {
    'use strict';

    // =============================================
    // Configuration
    // =============================================
    const CONFIG = {
        // Heart shape
        heartPointCount: 300,         // Points sampled on heart curve
        heartScale: 10,               // Base scale of heart
        trailLength: 50,              // Number of inner "shrink" layers

        // Particles
        particleCount: 2000,          // Total particle count
        particleSizeMin: 1,
        particleSizeMax: 3.5,

        // Beat animation
        beatDuration: 900,            // ms for one beat cycle
        beatScale: 0.08,              // how much the heart expands/contracts
        doubleBeat: true,             // realistic double-beat pattern

        // Colors
        colors: [
            '#ff1744',   // red
            '#ff4081',   // pink
            '#ff6090',   // light pink
            '#e91e63',   // deep pink
            '#f50057',   // accent pink
            '#ff80ab',   // soft pink
            '#c51162',   // deep
            '#ff5252',   // bright red
        ],
        glowColor: 'rgba(255, 23, 68, 0.15)',

        // Background particles
        bgParticleCount: 40,
    };

    // =============================================
    // Canvas Setup
    // =============================================
    const canvas = document.getElementById('heart-canvas');
    const ctx = canvas.getContext('2d');

    let width, height, centerX, centerY, scale;

    function resize() {
        width = canvas.width = window.innerWidth;
        height = canvas.height = window.innerHeight;
        centerX = width / 2;
        centerY = height / 2;
        // Responsive scale
        scale = Math.min(width, height) / 50 * CONFIG.heartScale / 10;
    }

    window.addEventListener('resize', resize);
    resize();

    // =============================================
    // Heart Curve Math (Li Xun / Parametric Heart)
    // =============================================

    /**
     * Heart parametric equation
     * @param {number} t - parameter [0, 2π]
     * @returns {{x: number, y: number}}
     */
    function heartPoint(t) {
        const x = 16 * Math.pow(Math.sin(t), 3);
        const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
        return { x, y };
    }

    /**
     * Generate points along the heart curve
     */
    function generateHeartPoints(count) {
        const points = [];
        for (let i = 0; i < count; i++) {
            const t = (i / count) * Math.PI * 2;
            points.push(heartPoint(t));
        }
        return points;
    }

    // Pre-generate heart outline points
    const heartOutlinePoints = generateHeartPoints(CONFIG.heartPointCount);

    // =============================================
    // Particle System
    // =============================================

    class Particle {
        constructor() {
            this.reset();
        }

        reset() {
            // Random position inside or on heart
            const layer = Math.random(); // 0 = center, 1 = edge
            const t = Math.random() * Math.PI * 2;
            const hp = heartPoint(t);

            // Shrink factor: particles fill inside the heart
            const shrink = 0.2 + Math.pow(layer, 0.5) * 0.8;

            this.baseX = hp.x * shrink;
            this.baseY = hp.y * shrink;
            this.layer = layer; // how far from center (0-1)

            // Visual properties
            this.size = CONFIG.particleSizeMin + Math.random() * (CONFIG.particleSizeMax - CONFIG.particleSizeMin);
            this.color = CONFIG.colors[Math.floor(Math.random() * CONFIG.colors.length)];
            this.alpha = 0.4 + Math.random() * 0.6;
            this.alphaBase = this.alpha;

            // Slight random drift for organic feel
            this.driftX = (Math.random() - 0.5) * 0.3;
            this.driftY = (Math.random() - 0.5) * 0.3;
            this.driftSpeed = 0.5 + Math.random() * 1.5;
            this.driftOffset = Math.random() * Math.PI * 2;

            // Sparkle
            this.sparkleSpeed = 1 + Math.random() * 3;
            this.sparkleOffset = Math.random() * Math.PI * 2;
        }
    }

    // Create particles
    const particles = [];
    for (let i = 0; i < CONFIG.particleCount; i++) {
        particles.push(new Particle());
    }

    // =============================================
    // Beat Animation
    // =============================================

    function getBeatScale(time) {
        const cycle = (time % CONFIG.beatDuration) / CONFIG.beatDuration;

        if (CONFIG.doubleBeat) {
            // Realistic double-beat: lub-dub pattern
            // First beat (systole)
            if (cycle < 0.15) {
                const t = cycle / 0.15;
                return 1 + CONFIG.beatScale * Math.sin(t * Math.PI);
            }
            // Brief pause
            if (cycle < 0.25) {
                return 1;
            }
            // Second beat (diastole) - slightly smaller
            if (cycle < 0.4) {
                const t = (cycle - 0.25) / 0.15;
                return 1 + CONFIG.beatScale * 0.6 * Math.sin(t * Math.PI);
            }
            // Rest period
            return 1;
        } else {
            return 1 + CONFIG.beatScale * Math.sin(cycle * Math.PI * 2);
        }
    }

    // =============================================
    // Flying Hearts (small hearts that fly away)
    // =============================================

    class FlyingHeart {
        constructor(x, y) {
            this.x = x;
            this.y = y;
            this.vx = (Math.random() - 0.5) * 3;
            this.vy = -2 - Math.random() * 3;
            this.size = 5 + Math.random() * 10;
            this.alpha = 1;
            this.rotation = (Math.random() - 0.5) * 0.5;
            this.rotationSpeed = (Math.random() - 0.5) * 0.05;
            this.color = CONFIG.colors[Math.floor(Math.random() * CONFIG.colors.length)];
            this.life = 1;
            this.decay = 0.005 + Math.random() * 0.01;
        }

        update() {
            this.x += this.vx;
            this.y += this.vy;
            this.vy += 0.02; // slight gravity
            this.vx *= 0.99;
            this.rotation += this.rotationSpeed;
            this.life -= this.decay;
            this.alpha = this.life;
        }

        draw(ctx) {
            if (this.life <= 0) return;

            ctx.save();
            ctx.translate(this.x, this.y);
            ctx.rotate(this.rotation);
            ctx.globalAlpha = this.alpha * 0.7;

            // Draw mini heart
            const s = this.size;
            ctx.beginPath();
            ctx.moveTo(0, s * 0.3);
            ctx.bezierCurveTo(-s * 0.5, -s * 0.3, -s, s * 0.1, 0, s);
            ctx.bezierCurveTo(s, s * 0.1, s * 0.5, -s * 0.3, 0, s * 0.3);
            ctx.fillStyle = this.color;
            ctx.shadowColor = this.color;
            ctx.shadowBlur = 10;
            ctx.fill();
            ctx.closePath();

            ctx.restore();
        }

        isDead() {
            return this.life <= 0;
        }
    }

    const flyingHearts = [];
    let lastHeartSpawn = 0;

    function spawnFlyingHeart(time) {
        if (time - lastHeartSpawn > 300) {
            // Spawn from random point on heart edge
            const t = Math.random() * Math.PI * 2;
            const hp = heartPoint(t);
            const beatS = getBeatScale(time);
            const x = centerX + hp.x * scale * beatS;
            const y = centerY + hp.y * scale * beatS;
            flyingHearts.push(new FlyingHeart(x, y));
            lastHeartSpawn = time;
        }
    }

    // =============================================
    // Background Particles (floating dots)
    // =============================================

    function createBackgroundParticles() {
        const container = document.getElementById('background-particles');
        for (let i = 0; i < CONFIG.bgParticleCount; i++) {
            const particle = document.createElement('div');
            particle.className = 'bg-particle';

            const size = 2 + Math.random() * 4;
            const x = Math.random() * 100;
            const duration = 8 + Math.random() * 15;
            const delay = Math.random() * duration;
            const hue = 330 + Math.random() * 40; // pink-red range

            particle.style.width = `${size}px`;
            particle.style.height = `${size}px`;
            particle.style.left = `${x}%`;
            particle.style.background = `hsla(${hue}, 100%, 65%, 0.6)`;
            particle.style.boxShadow = `0 0 ${size * 2}px hsla(${hue}, 100%, 65%, 0.4)`;
            particle.style.animationDuration = `${duration}s`;
            particle.style.animationDelay = `-${delay}s`;

            container.appendChild(particle);
        }
    }

    createBackgroundParticles();

    // =============================================
    // Glow Effect
    // =============================================

    function drawGlow(time) {
        const beatS = getBeatScale(time);
        const glowSize = 200 * scale / 10 * beatS;

        const gradient = ctx.createRadialGradient(
            centerX, centerY, 0,
            centerX, centerY, glowSize
        );
        gradient.addColorStop(0, 'rgba(255, 23, 68, 0.12)');
        gradient.addColorStop(0.4, 'rgba(255, 64, 129, 0.06)');
        gradient.addColorStop(0.7, 'rgba(233, 30, 99, 0.03)');
        gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');

        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, width, height);
    }

    // =============================================
    // Draw Heart Outline (subtle glow line)
    // =============================================

    function drawHeartOutline(time) {
        const beatS = getBeatScale(time);
        const pulse = Math.sin(time * 0.003) * 0.3 + 0.7;

        ctx.beginPath();
        for (let i = 0; i <= heartOutlinePoints.length; i++) {
            const point = heartOutlinePoints[i % heartOutlinePoints.length];
            const x = centerX + point.x * scale * beatS;
            const y = centerY + point.y * scale * beatS;
            if (i === 0) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
        }
        ctx.closePath();
        ctx.strokeStyle = `rgba(255, 64, 129, ${0.15 * pulse})`;
        ctx.lineWidth = 1.5;
        ctx.shadowColor = 'rgba(255, 23, 68, 0.5)';
        ctx.shadowBlur = 15;
        ctx.stroke();
        ctx.shadowBlur = 0;
    }

    // =============================================
    // Main Render Loop
    // =============================================

    function render(time) {
        // Clear canvas
        ctx.clearRect(0, 0, width, height);

        // Subtle background fill
        ctx.fillStyle = 'rgba(10, 0, 16, 0.1)';
        ctx.fillRect(0, 0, width, height);

        // Draw glow
        drawGlow(time);

        // Get beat scale
        const beatS = getBeatScale(time);

        // Draw heart outline
        drawHeartOutline(time);

        // Draw particles
        for (const p of particles) {
            // Drift animation
            const driftX = Math.sin(time * 0.001 * p.driftSpeed + p.driftOffset) * p.driftX;
            const driftY = Math.cos(time * 0.001 * p.driftSpeed + p.driftOffset) * p.driftY;

            // Sparkle
            const sparkle = Math.sin(time * 0.002 * p.sparkleSpeed + p.sparkleOffset);
            const alpha = p.alphaBase * (0.6 + sparkle * 0.4);

            // Position with beat
            const x = centerX + (p.baseX + driftX) * scale * beatS;
            const y = centerY + (p.baseY + driftY) * scale * beatS;

            // Size: particles on outer layer pulsate more
            const sizeMultiplier = 1 + sparkle * 0.3 * p.layer;
            const size = p.size * sizeMultiplier;

            // Draw
            ctx.beginPath();
            ctx.arc(x, y, size, 0, Math.PI * 2);
            ctx.fillStyle = p.color;
            ctx.globalAlpha = alpha;

            // Glow for edge particles
            if (p.layer > 0.85) {
                ctx.shadowColor = p.color;
                ctx.shadowBlur = 8;
            }

            ctx.fill();
            ctx.shadowBlur = 0;
        }

        ctx.globalAlpha = 1;

        // Flying hearts
        spawnFlyingHeart(time);
        for (let i = flyingHearts.length - 1; i >= 0; i--) {
            flyingHearts[i].update();
            flyingHearts[i].draw(ctx);
            if (flyingHearts[i].isDead()) {
                flyingHearts.splice(i, 1);
            }
        }

        requestAnimationFrame(render);
    }

    // =============================================
    // Mouse Interaction - Hearts burst on click
    // =============================================

    canvas.addEventListener('click', (e) => {
        for (let i = 0; i < 8; i++) {
            flyingHearts.push(new FlyingHeart(e.clientX, e.clientY));
        }
        // Auto-play music on first canvas click
        tryPlayMusic();
    });

    canvas.addEventListener('mousemove', (e) => {
        if (Math.random() > 0.85) {
            flyingHearts.push(new FlyingHeart(e.clientX, e.clientY));
        }
    });

    // =============================================
    // Background Music Control
    // =============================================

    const bgMusic = document.getElementById('bg-music');
    const musicToggle = document.getElementById('music-toggle');
    const musicIcon = document.getElementById('music-icon');
    let musicStarted = false;

    function startMusic() {
        if (musicStarted || !bgMusic) return;
        bgMusic.volume = 0.5;
        bgMusic.play().then(() => {
            musicStarted = true;
            musicToggle.classList.add('playing');
            musicIcon.textContent = '🎵';
        }).catch(() => { });
    }

    // Toggle button for pause/play
    if (musicToggle) {
        musicToggle.addEventListener('click', () => {
            if (!bgMusic) return;

            if (bgMusic.paused) {
                bgMusic.volume = 0.5;
                bgMusic.play().then(() => {
                    musicStarted = true;
                    musicToggle.classList.add('playing');
                    musicIcon.textContent = '🎵';
                }).catch(() => { });
            } else {
                bgMusic.pause();
                musicToggle.classList.remove('playing');
                musicIcon.textContent = '🔇';
            }
        });
    }

    // =============================================
    // Splash Screen → Start Music + Animation
    // =============================================

    const splashScreen = document.getElementById('splash-screen');

    if (splashScreen) {
        splashScreen.addEventListener('click', () => {
            // Fade out splash
            splashScreen.classList.add('hidden');

            // Start music (guaranteed to work because this is a user gesture)
            startMusic();

            // Remove splash from DOM after fade animation
            setTimeout(() => {
                splashScreen.remove();
            }, 1000);
        });
    }

    // =============================================
    // Start
    // =============================================

    requestAnimationFrame(render);

})();

