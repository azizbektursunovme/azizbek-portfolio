(() => {
  "use strict";

  if (customElements.get("portfolio-cat")) return;

  const spriteUrl = new URL("mushuk.webp", document.currentScript.src).href;
  const width = 240;
  const height = 220;
  const edge = 193;
  const head = [146, 10, 468, 350];
  const paws = [[152, 413, 125, 83], [493, 414, 125, 83]];
  // Atlas bounds and lid limits, in pixels of mushuk.webp.
  const eyes = [
    { x: 277, y: 158, width: 76, height: 80, top: 173, bottom: 221 },
    { x: 414, y: 158, width: 76, height: 80, top: 173, bottom: 221 }
  ];
  const eyeAt = eye => [eye.x - head[0], eye.y - head[1]];
  const colors = ["#e8775f", "#ebc092", "#ece7dc"];
  const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
  const mix = (from, to, amount) => from + (to - from) * amount;
  const smooth = value => {
    const t = clamp(value);
    return t * t * (3 - 2 * t);
  };
  const between = (time, start, end) => smooth((time - start) / (end - start));

  const template = document.createElement("template");
  template.innerHTML = `
    <style>
      :host {
        position: absolute;
        z-index: 1;
        display: block;
        top: 0;
        right: var(--portfolio-cat-inset, clamp(16px, 6vw, 86px));
        width: var(--portfolio-cat-width, clamp(126px, 16vw, 228px));
        aspect-ratio: 12 / 11;
        transform: translateY(-87.72727%);
        pointer-events: none;
      }
      canvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
      }
      button {
        position: absolute;
        inset: 14% 13% 7%;
        padding: 0;
        border: 0;
        border-radius: 38% 38% 24% 24%;
        background: transparent;
        cursor: pointer;
        pointer-events: auto;
        touch-action: manipulation;
        -webkit-tap-highlight-color: transparent;
      }
      button:focus-visible {
        outline: 1px dashed #e8775f;
        outline-offset: 4px;
      }
    </style>
    <canvas aria-hidden="true"></canvas>
    <button type="button" hidden></button>`;

  function drawEye(context, sprite, eye, gaze, lid) {
    if (lid < 0.02 && Math.abs(gaze) < 0.05) return;

    const [x, y] = eyeAt(eye);
    const span = eye.bottom - eye.top;
    const above = eye.top - eye.y;
    const below = eye.height - above - span;
    const strips = 12;

    for (let index = 0; index < strips; index += 1) {
      const left = Math.round(eye.width * index / strips);
      const right = Math.round(eye.width * (index + 1) / strips);
      const stripWidth = right - left;
      const falloff = Math.sin(Math.PI * index / (strips - 1));
      const squeeze = span * lid * falloff * 0.49;
      const slide = 5 * gaze * falloff * (1 - lid);
      const upper = above + squeeze * 1.25;
      const lower = above + span - squeeze * 0.75;
      const sourceX = eye.x + left - slide;

      context.drawImage(sprite, sourceX, eye.y, stripWidth, above, x + left, y, stripWidth, upper);
      context.drawImage(sprite, sourceX, eye.top, stripWidth, span, x + left, y + upper, stripWidth, lower - upper);
      context.drawImage(sprite, sourceX, eye.bottom, stripWidth, below, x + left, y + lower, stripWidth, eye.height - lower);
    }
  }

  function drawPaw(context, sprite, index, x, y, rotation = 0) {
    context.save();
    context.translate(x, y);
    context.rotate(rotation);
    context.drawImage(sprite, ...paws[index], -28, -18.6, 56, 37.2);
    context.restore();
  }

  function diamond(context, x, y, radius, rotation, color) {
    context.save();
    context.translate(x, y);
    context.rotate(rotation);
    context.beginPath();
    context.moveTo(0, -radius);
    context.quadraticCurveTo(radius * 0.15, -radius * 0.18, radius * 0.72, 0);
    context.quadraticCurveTo(radius * 0.15, radius * 0.18, 0, radius);
    context.quadraticCurveTo(-radius * 0.15, radius * 0.18, -radius * 0.72, 0);
    context.quadraticCurveTo(-radius * 0.15, -radius * 0.18, 0, -radius);
    context.fillStyle = color;
    context.fill();
    context.restore();
  }

  function drawSpark(context, time, reduced) {
    const x = 206;
    const y = 122;
    if (reduced) {
      diamond(context, x, y, 6, 0, colors[0]);
      return;
    }

    if (time < 0.62) {
      const reveal = between(time, 0.05, 0.25);
      diamond(context, x + 3 * (1 - reveal), y - 11 * (1 - reveal), 7 * reveal, time * 0.65, colors[0]);
      return;
    }

    const scatter = clamp((time - 0.62) / 0.60);
    const distance = 1 - (1 - scatter) ** 2;
    context.save();
    context.globalAlpha = (1 - scatter) ** 1.4;
    diamond(context, x + distance * 24, y - distance * 22, mix(6, 1, scatter), scatter * 1.4, colors[0]);
    diamond(context, x + distance * 13, y + distance * 12, mix(4, 0.7, scatter), -scatter, colors[1]);
    diamond(context, x - distance * 14, y - distance * 23, mix(3, 0.5, scatter), scatter * 2, colors[2]);
    context.restore();
  }

  class PortfolioCat extends HTMLElement {
    #canvas;
    #button;
    #context;
    #sprite = new Image();
    #motion = matchMedia("(prefers-reduced-motion: reduce)");
    #events;
    #intersection;
    #resize;
    #frameId = 0;
    #visible = false;
    #sceneTop = 0;
    #targetReveal = 0;
    #reveal = 0;
    #bounds;
    #lastFrame = 0;
    #lastPaint = 0;
    #pointerX = 0;
    #pointerY = 0;
    #gazeX = 0;
    #gazeY = 0;
    #noticedAt = 0;
    #introduced = false;
    #queued = false;
    #reactionAt = -Infinity;
    #focus = false;

    constructor() {
      super();
      const shadow = this.attachShadow({ mode: "open" });
      shadow.append(template.content.cloneNode(true));
      this.#canvas = shadow.querySelector("canvas");
      this.#context = this.#canvas.getContext("2d", { alpha: true });
      this.#button = shadow.querySelector("button");
      this.#sprite.decoding = "async";
    }

    connectedCallback() {
      if (!this.#context) return;
      this.#events = new AbortController();
      const { signal } = this.#events;
      this.#button.setAttribute("aria-label", this.getAttribute("play-label") || "Mushuk animatsiyasini takrorlash");
      this.#button.addEventListener("click", () => this.play(), { signal });
      this.#button.addEventListener("focus", () => {
        this.#focus = this.#button.matches(":focus-visible");
        this.#schedule();
      }, { signal });
      this.#button.addEventListener("blur", () => {
        this.#focus = false;
        this.#schedule();
      }, { signal });
      window.addEventListener("pointermove", this.#lookAt, { passive: true, signal });
      window.addEventListener("pointerout", this.#leaveWindow, { passive: true, signal });
      window.addEventListener("resize", this.#measure, { passive: true, signal });
      window.addEventListener("scroll", this.#measure, { passive: true, capture: true, signal });
      document.addEventListener("visibilitychange", this.#schedule, { signal });
      document.addEventListener("portfolio:email-copied", () => this.play(), { signal });
      this.#motion.addEventListener("change", this.#motionChanged, { signal });
      this.#sprite.addEventListener("load", this.#schedule, { signal });

      this.#resize = new ResizeObserver(this.#measure);
      this.#resize.observe(this);
      this.#intersection = new IntersectionObserver(([entry]) => {
        this.#visible = entry.isIntersecting;
        this.#pointerX = this.#pointerY = 0;
        this.#measure();
      });
      this.#intersection.observe(this);
      if (!this.#sprite.src) this.#sprite.src = spriteUrl;
      this.#measure();
    }

    disconnectedCallback() {
      this.#events?.abort();
      this.#resize?.disconnect();
      this.#intersection?.disconnect();
      cancelAnimationFrame(this.#frameId);
      this.#visible = false;
      this.#frameId = this.#lastFrame = this.#lastPaint = 0;
    }

    play() {
      if (!this.#visible || this.#targetReveal < 0.85) {
        this.#queued = true;
      } else {
        this.#startReaction(performance.now());
      }
      this.#schedule();
    }

    #startReaction(time) {
      this.#queued = false;
      this.#introduced = true;
      this.#reactionAt = time;
    }

    #motionChanged = () => {
      this.#reactionAt = -Infinity;
      this.#schedule();
    };

    #measure = () => {
      this.#bounds = this.getBoundingClientRect();
      const viewport = window.innerHeight;
      this.#sceneTop = this.#bounds.top + this.#bounds.height * edge / height;
      const spaceBelow = document.documentElement.scrollHeight - window.scrollY - this.#sceneTop;
      const sceneDepth = Math.min(150, viewport * 0.22, Math.max(20, spaceBelow));
      this.#targetReveal = clamp((viewport + 6 - this.#sceneTop) / sceneDepth);
      if (this.#targetReveal < 0.05) this.#noticedAt = 0;
      this.#schedule();
    };

    #lookAt = event => {
      if (!this.#visible || event.pointerType !== "mouse" || this.#motion.matches) return;
      const bounds = this.#bounds;
      const dx = (event.clientX - bounds.left - bounds.width * 0.5) / bounds.width;
      const dy = (event.clientY - this.#sceneTop + bounds.height * 0.46) / bounds.height;
      const proximity = 1 - smooth((Math.hypot(dx, dy) - 0.75) / 2);
      this.#pointerX = clamp(dx * 1.6, -1, 1) * proximity;
      this.#pointerY = clamp(dy * 1.5, -1, 1) * proximity;
    };

    #leaveWindow = event => {
      if (event.relatedTarget === null) this.#pointerX = this.#pointerY = 0;
    };

    #schedule = () => {
      if (!this.#frameId && this.#visible && !document.hidden && this.#sprite.naturalWidth) {
        this.#frameId = requestAnimationFrame(this.#frame);
      }
    };

    #frame = now => {
      this.#frameId = 0;
      if (!this.#visible || document.hidden) return;

      const reduced = this.#motion.matches;
      const elapsed = this.#lastFrame ? clamp(now - this.#lastFrame, 0, 67) : 16;
      this.#lastFrame = now;
      const easing = 1 - Math.exp(-elapsed / 52);
      const target = reduced || this.#focus ? 1 : this.#targetReveal;
      this.#reveal = reduced ? 1 : mix(this.#reveal, target, easing);
      this.#gazeX = reduced ? 0 : mix(this.#gazeX, this.#pointerX, easing);
      this.#gazeY = reduced ? 0 : mix(this.#gazeY, this.#pointerY, easing);
      this.#button.hidden = this.#reveal < 0.76;

      if (this.#reveal > 0.90) {
        if (!this.#noticedAt) this.#noticedAt = now;
        const automatic = !reduced && !this.#introduced && !this.hasAttribute("manual") &&
          now - this.#noticedAt > 350;
        if (automatic || this.#queued) this.#startReaction(now);
      }

      const reaction = (now - this.#reactionAt) / 1000;
      const active = reaction < (reduced ? 0.65 : 1.26);
      const moving = active || Math.abs(target - this.#reveal) > 0.012 ||
        Math.abs(this.#gazeX - this.#pointerX) + Math.abs(this.#gazeY - this.#pointerY) > 0.025;
      if (active || moving || reduced || now - this.#lastPaint > 31) {
        this.#paint(now / 1000, reaction, active, reduced);
        this.#lastPaint = now;
      }
      if (!reduced || active) this.#schedule();
    };

    #paint(time, reaction, active, reduced) {
      const context = this.#context;
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const pixelWidth = Math.round(this.#bounds.width * dpr);
      const pixelHeight = Math.round(this.#bounds.height * dpr);
      if (pixelWidth < 1 || pixelHeight < 1) return;
      if (this.#canvas.width !== pixelWidth || this.#canvas.height !== pixelHeight) {
        this.#canvas.width = pixelWidth;
        this.#canvas.height = pixelHeight;
      }
      context.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
      context.clearRect(0, 0, width, height);
      if (this.#reveal < 0.01) return;

      const pose = smooth(this.#reveal);
      const acting = active && !reduced;
      const notice = acting ? between(reaction, 0.12, 0.38) * (1 - between(reaction, 0.65, 0.98)) : 0;
      const windup = acting ? between(reaction, 0.28, 0.49) * (1 - between(reaction, 0.49, 0.61)) : 0;
      const reach = acting ? between(reaction, 0.47, 0.62) * (1 - between(reaction, 0.64, 1.04)) : 0;
      const recoil = acting ? between(reaction, 0.60, 0.71) * (1 - between(reaction, 0.73, 1.12)) : 0;
      const gaze = mix(this.#gazeX, 1, notice * 0.85);
      const breath = reduced ? 0 : Math.sin(time * 2.3) * 0.8;
      const peek = mix(169, 0, pose);
      const blinkPhase = (time + 1.8) % 5.8;
      const blink = reduced ? 0 : 1 - smooth(Math.abs(blinkPhase - 0.16) / 0.16);
      const lid = Math.max(blink, recoil * 0.79);

      context.save();
      context.beginPath();
      context.rect(0, 0, width, edge + 0.6);
      context.clip();
      context.translate(120 + gaze * 4.2, edge + 6 + peek + breath + this.#gazeY * 2.5 + recoil * 13 + windup * 7);
      context.rotate(gaze * 0.041 - recoil * 0.043);
      const headScale = 0.471;
      context.scale(headScale, headScale);
      context.translate(-head[2] / 2, -head[3]);
      context.drawImage(this.#sprite, ...head, 0, 0, head[2], head[3]);
      eyes.forEach(eye => drawEye(context, this.#sprite, eye, gaze, lid));
      context.restore();

      const grip = between(pose, 0.30, 0.79);
      if (grip > 0) {
        context.save();
        context.globalAlpha = grip;
        drawPaw(context, this.#sprite, 0, 52, 188 + (1 - grip) * 15 - recoil * 1.8, -0.045 - recoil * 0.08);
        drawPaw(context, this.#sprite, 1, 185 + reach * 14 - windup * 6,
          188 + (1 - grip) * 17 - reach * 52 + windup * 4, 0.04 + reach * 0.36 - windup * 0.19);
        context.restore();
      }
      if (active) drawSpark(context, reaction, reduced);
    }
  }

  customElements.define("portfolio-cat", PortfolioCat);
})();
