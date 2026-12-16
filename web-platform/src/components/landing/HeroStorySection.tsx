import { useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AladaLogoIcon,
  HospitalBuildingIcon,
  SmartWatchSyncIcon,
  SosBeaconIcon,
} from '../icons/AladaIcons';
import { SpecularButton } from '../ui/SpecularButton';
import { useUiPreferences } from '../../context/UiPreferencesContext';
import { ensureGsapPlugins, gsap, prefersReducedMotion } from '../../lib/motion';

const CORE_PILLARS = [
  {
    icon: SosBeaconIcon,
    tone: 'emergency' as const,
    titleTk: 'Gyssagly SOS çagyryşy',
    descTk: 'Bir basyşda ýa-da gan basyşy duýduryşynda takyk ýerleşişiňiz bilen tiz kömek ugradylýar.',
  },
  {
    icon: SmartWatchSyncIcon,
    tone: 'medical' as const,
    titleTk: 'Ýaşuly hossarlyk goragy',
    descTk: 'Ene-ataňyzyň saglyk görkezijilerini we derman wagtlaryny öz telefonyňyzdan yzarlaň.',
  },
  {
    icon: HospitalBuildingIcon,
    tone: 'vital' as const,
    titleTk: 'Iň ýakyn keselhana we 24/7 dermanhana',
    descTk: 'Ähli welaýatlarda gije-gündiz işleýän dermanhanalar, lukmana ýazylmak we ilkinji kömek.',
  },
] as const;

/**
 * 3-Stage Full-Screen GPU-Accelerated Zoom-Through Scroll Hero:
 * 1. Background-removed transparent EKG + ALADA video (VP9 alpha WebM + clean MP4 fallback).
 * 2. Full-bleed edge-to-edge Ambulance video (alada-ambulance-logo.mp4).
 * 3. Full-bleed edge-to-edge Alada Watch SOS video (alada-watch-sos.mp4).
 * Zero edge shrinking (scale >= 1.0 always), zero borders/captions, locked 60fps via GSAP Scrub.
 */
export function HeroStorySection() {
  const { t } = useUiPreferences();
  const navigate = useNavigate();
  const stageRef = useRef<HTMLElement | null>(null);

  const ekgLayerRef = useRef<HTMLDivElement | null>(null);
  const ekgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ambulanceLayerRef = useRef<HTMLDivElement | null>(null);
  const watchLayerRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  const ekgVideoRef = useRef<HTMLVideoElement | null>(null);
  const ambulanceVideoRef = useRef<HTMLVideoElement | null>(null);
  const watchVideoRef = useRef<HTMLVideoElement | null>(null);

  // GPU white-background removal + 3x3 unsharp mask for Stage 1 crisp transparent EKG logo
  useEffect(() => {
    const vid = ekgVideoRef.current;
    const canvas = ekgCanvasRef.current;
    if (!vid || !canvas) return;

    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true });
    if (!gl) return;

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    };

    const vs = compile(
      gl.VERTEX_SHADER,
      'attribute vec2 aPos;varying vec2 vUv;void main(){vUv=vec2(aPos.x*0.5+0.5,1.0-(aPos.y*0.5+0.5));gl_Position=vec4(aPos,0.0,1.0);}',
    );
    const fs = compile(
      gl.FRAGMENT_SHADER,
      `precision mediump float;
      uniform sampler2D uTex;
      uniform vec2 uTexel;
      varying vec2 vUv;
      void main(){
        vec3 c = texture2D(uTex, vUv).rgb;
        vec3 blur = (
          texture2D(uTex, vUv + vec2(uTexel.x, 0.0)).rgb +
          texture2D(uTex, vUv - vec2(uTexel.x, 0.0)).rgb +
          texture2D(uTex, vUv + vec2(0.0, uTexel.y)).rgb +
          texture2D(uTex, vUv - vec2(0.0, uTexel.y)).rgb
        ) * 0.25;
        vec3 sharp = clamp(c + (c - blur) * 1.15, 0.0, 1.0);
        float maxC = max(sharp.r, max(sharp.g, sharp.b));
        float minC = min(sharp.r, min(sharp.g, sharp.b));
        float chroma = maxC - minC;
        float colorDensity = 1.0 - minC;
        float neutralShadow = smoothstep(0.42, 0.72, minC) * (1.0 - smoothstep(0.03, 0.14, chroma));
        float alpha = smoothstep(0.04, 0.58, colorDensity) * (1.0 - neutralShadow);
        if (alpha < 0.015) { gl_FragColor = vec4(0.0); return; }
        float whiteAmount = minC * smoothstep(0.25, 0.85, minC);
        vec3 pureColor = clamp((sharp - vec3(whiteAmount)) / max(1.0 - whiteAmount, 0.18), 0.0, 1.0);
        float luma = dot(pureColor, vec3(0.299, 0.587, 0.114));
        vec3 vivid = clamp(mix(vec3(luma), pureColor, 1.18), 0.0, 1.0);
        gl_FragColor = vec4(vivid * alpha, alpha);
      }`,
    );
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    const uTexel = gl.getUniformLocation(prog, 'uTexel');
    let rafId = 0;
    let visible = true;
    let splashReady =
      document.documentElement.dataset.splashDone === '1' ||
      !document.getElementById('alada-boot-splash');

    const render = () => {
      if (!visible || !splashReady) return;
      if (vid.readyState >= 2 && vid.videoWidth > 0) {
        const w = Math.min(vid.videoWidth, 1280);
        const h = Math.round((w * vid.videoHeight) / vid.videoWidth);
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
          gl.viewport(0, 0, w, h);
        }
        gl.uniform2f(uTexel, 1 / w, 1 / h);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, vid);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      rafId = requestAnimationFrame(render);
    };

    const startHeroEkg = () => {
      splashReady = true;
      if (!visible) return;
      try {
        vid.currentTime = 0;
      } catch {
        // Ignore seek error before metadata loads
      }
      vid.muted = true;
      vid.playsInline = true;
      void vid.play().catch(() => {});
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(render);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
        if (visible && splashReady) {
          void vid.play().catch(() => {});
          cancelAnimationFrame(rafId);
          rafId = requestAnimationFrame(render);
        } else {
          cancelAnimationFrame(rafId);
          vid.pause();
        }
      },
      { threshold: 0.02 },
    );
    if (stageRef.current) observer.observe(stageRef.current);

    if (splashReady) {
      startHeroEkg();
    } else {
      vid.pause();
      window.addEventListener('alada:splash-done', startHeroEkg, { once: true });
    }

    return () => {
      visible = false;
      cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener('alada:splash-done', startHeroEkg);
      gl.deleteTexture(tex);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  useEffect(() => {
    const startVideo = (v: HTMLVideoElement | null) => {
      if (!v) return;
      v.muted = true;
      v.playsInline = true;
      void v.play().catch(() => {});
    };
    startVideo(ambulanceVideoRef.current);
    startVideo(watchVideoRef.current);

    if (prefersReducedMotion()) return;
    ensureGsapPlugins();

    const ctx = gsap.context(() => {
      if (
        !stageRef.current ||
        !ekgLayerRef.current ||
        !ambulanceLayerRef.current ||
        !watchLayerRef.current
      ) {
        return;
      }

      // All layers stay full-bleed (scale >= 1.0) so edges never shrink
      gsap.set(ekgLayerRef.current, { opacity: 1, scale: 1 });
      gsap.set(ambulanceLayerRef.current, { opacity: 0, scale: 1 });
      gsap.set(watchLayerRef.current, { opacity: 0, scale: 1 });

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: stageRef.current,
          start: 'top top',
          end: '+=280%',
          scrub: 1.35,
          pin: true,
          anticipatePin: 1,
          onUpdate: (self) => {
            if (progressBarRef.current) {
              progressBarRef.current.style.transform = `scaleX(${Math.max(0.04, self.progress)})`;
            }
          },
        },
      });

      // Stage 1 -> Stage 2: Smooth full-screen zoom-through + long silky crossfade
      tl.to(
        ekgLayerRef.current,
        { scale: 1.18, opacity: 0, duration: 0.44, ease: 'sine.inOut' },
        0.06,
      ).to(
        ambulanceLayerRef.current,
        { scale: 1.06, opacity: 1, duration: 0.44, ease: 'sine.inOut' },
        0.1,
      );

      // Stage 2 -> Stage 3: Seamless full-screen zoom-through + long silky crossfade
      tl.to(
        ambulanceLayerRef.current,
        { scale: 1.18, opacity: 0, duration: 0.44, ease: 'sine.inOut' },
        0.54,
      ).to(
        watchLayerRef.current,
        { scale: 1.06, opacity: 1, duration: 0.44, ease: 'sine.inOut' },
        0.58,
      );

      // Gentle continuous forward glide before unpinning into content below
      tl.to(watchLayerRef.current, { scale: 1.14, duration: 0.24, ease: 'sine.out' }, 0.98);
    }, stageRef);

    return () => ctx.revert();
  }, []);

  return (
    <div>
      {/* Pinned 3-Stage Full-Screen Borderless Zoom-Through Video Stage */}
      <section
        ref={stageRef}
        aria-label="ALADA 3-tapgyrly wideo tanyşdyryşy"
        className="relative h-[100dvh] w-full overflow-hidden bg-transparent"
      >
        {/* Stage 1: Crisp Background-Removed Transparent EKG + ALADA Video */}
        <div
          ref={ekgLayerRef}
          className="absolute inset-0 flex items-center justify-center p-6 will-change-transform sm:p-12"
        >
          <canvas
            ref={ekgCanvasRef}
            width={1280}
            height={720}
            aria-hidden="true"
            className="max-h-[78dvh] w-full max-w-4xl object-contain"
          />
          <video
            ref={ekgVideoRef}
            src="/visuals/alada-ekg-splash.mp4"
            width={1920}
            height={1080}
            loop
            muted
            playsInline
            preload="auto"
            aria-hidden="true"
            className="pointer-events-none absolute h-px w-px opacity-0"
          />
        </div>

        {/* Stage 2: Full-Screen Edge-to-Edge Ambulance Video */}
        <div
          ref={ambulanceLayerRef}
          className="pointer-events-none absolute inset-0 will-change-transform"
        >
          <video
            ref={ambulanceVideoRef}
            src="/visuals/alada-ambulance-logo.mp4"
            width={1920}
            height={1080}
            autoPlay
            loop
            muted
            playsInline
            preload="metadata"
            className="h-full w-full object-cover"
          />
        </div>

        {/* Stage 3: Full-Screen Edge-to-Edge Alada Watch SOS Video */}
        <div
          ref={watchLayerRef}
          className="pointer-events-none absolute inset-0 will-change-transform"
        >
          <video
            ref={watchVideoRef}
            src="/visuals/alada-watch-sos.mp4"
            width={1920}
            height={1080}
            autoPlay
            loop
            muted
            playsInline
            preload="metadata"
            className="h-full w-full object-cover"
          />
        </div>

        {/* Hairline Scroll Progress Bar */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-3 z-20 mx-auto h-0.5 w-32 overflow-hidden rounded-full bg-white/15"
        >
          <div
            ref={progressBarRef}
            className="h-full origin-left bg-gradient-to-r from-rose-500 via-sky-400 to-blue-500"
            style={{ transform: 'scaleX(0.04)' }}
          />
        </div>
      </section>

      {/* Post-scroll Content & Actions */}
      <section className="border-t border-slate-500/15 py-20 sm:py-28">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12">
          <div className="space-y-8 lg:col-span-7">
            <div>
              <p className="font-display text-xs font-semibold tracking-[0.2em] text-rose-400 uppercase">
                ALADA Tiz Kömek
              </p>
              <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-ink-primary sm:text-5xl">
                {t('hero.pillarsHeading')}
              </h1>
            </div>

            <div className="divide-y divide-slate-500/15 border-y border-slate-500/15">
              {CORE_PILLARS.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.titleTk} className="flex items-start gap-4 py-5">
                    <span className="mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-slate-500/20 bg-surface">
                      <Icon size={20} tone={item.tone} />
                    </span>
                    <div>
                      <h2 className="font-display text-base font-bold text-ink-primary">
                        {item.titleTk}
                      </h2>
                      <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
                        {item.descTk}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-3">
              <SpecularButton
                size="md"
                tone="emergency"
                onClick={() => navigate('/auth/register')}
                className="font-display text-xs font-bold tracking-wide"
              >
                Lukmançylyk kartasyny aç
              </SpecularButton>
              <SpecularButton
                size="md"
                tone="medical"
                onClick={() => navigate('/dermanhana')}
                className="font-display text-xs font-bold"
              >
                AI Dermanhana
              </SpecularButton>
              <SpecularButton
                size="md"
                tone="glass"
                onClick={() => navigate('/treningler')}
                className="font-display text-xs font-bold"
              >
                Ilkinji Kömek Treningleri
              </SpecularButton>
            </div>
          </div>

          <div className="alada-bento-surface flex flex-col items-center justify-center p-8 text-center lg:col-span-5">
            <AladaLogoIcon size={108} />
            <img
              src="/visuals/alada-wordmark.png"
              alt="ALADA"
              width={260}
              height={54}
              loading="lazy"
              className="mt-4 h-10 w-auto bg-transparent object-contain opacity-95 select-none"
              style={{ background: 'transparent' }}
              draggable={false}
            />
            <p className="mt-3 max-w-xs text-xs leading-relaxed text-ink-secondary">
              5 welaýat, Aşgabat we Arkadag boýunça tiz kömek brigadalaryny, keselhana lukmanlaryny
              we maşgala hossarlygyny birleşdirýän milli sanly gorag tory.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              <Link
                to="/ulgam"
                className="rounded-full bg-gradient-medical px-4 py-2 text-xs font-bold text-white"
              >
                4-basgançakly ulgam
              </Link>
              <Link
                to="/mobil-sagat"
                className="rounded-full border border-slate-500/25 bg-surface px-4 py-2 text-xs font-bold text-ink-primary"
              >
                Wear OS we Mobil
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
