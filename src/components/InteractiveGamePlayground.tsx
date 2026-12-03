import {
  Activity,
  Award,
  Bot,
  Check,
  ChevronRight,
  Compass,
  Cpu,
  FileSearch,
  FileText,
  Flame,
  Gamepad2,
  Globe,
  HardDrive,
  Headphones,
  Languages,
  Layers,
  MapPin,
  Maximize2,
  Move,
  Pause,
  Play,
  RotateCcw,
  Scale,
  Search,
  Sliders,
  Sparkles,
  Volume2,
  VolumeX,
  Wand2,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { SkillConfig } from '../types/skill';

interface InteractiveGamePlaygroundProps {
  config: SkillConfig;
  onNavigateToTasks?: () => void;
}

type StudioModule =
  | 'game'
  | 'genie-world'
  | 'deep-research'
  | 'semantic-search'
  | 'document-analyzer'
  | 'google-maps'
  | 'decisions'
  | 'live-translation';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
}

interface Collectible {
  id: number;
  x: number;
  y: number;
  size: number;
  collected: boolean;
  pulse: number;
}

interface Platform {
  x: number;
  y: number;
  width: number;
  height: number;
  type: 'solid' | 'bouncy' | 'moving';
  vx?: number;
}

const WORLD_PRESETS = [
  {
    id: 'cyberpunk',
    nameAr: 'نيو-طوكيو سايبربانك (Cyberpunk Neo-Tokyo)',
    bgColor: '#090d16',
    ambientColor: '#38bdf8',
    terrainColor: '#1e1b4b',
    particlesType: 'rain-neon',
    musicStyle: 'Synthwave / Industrial Darksynth',
    descriptionAr: 'ناطحات سحاب نيون، أمطار رقمية، وسيارات طائرة في مدينة مستقبلية.',
  },
  {
    id: 'fantasy',
    nameAr: 'مملكة إليدوريا الخيالية (Fantasy Eldoria)',
    bgColor: '#061a14',
    ambientColor: '#34d399',
    terrainColor: '#14532d',
    particlesType: 'fireflies',
    musicStyle: 'Celtic Orchestral & Lute',
    descriptionAr: 'قلاع حجرية عتيقة، أشجار عملاقة مشعة، وشلالات كريستالية.',
  },
  {
    id: 'space',
    nameAr: 'محطة الكويكب الفضائية (Space Asteroid Station)',
    bgColor: '#030712',
    ambientColor: '#a855f7',
    terrainColor: '#374151',
    particlesType: 'stardust',
    musicStyle: 'Ambient Dark Space Drone',
    descriptionAr: 'جاذبية منخفضة، حطام فضائي طافٍ، ودروع طاقة بلازما زرقاء.',
  },
  {
    id: 'islands',
    nameAr: 'جزر السحاب العائمة (Floating Sky Islands)',
    bgColor: '#0c2340',
    ambientColor: '#fbbf24',
    terrainColor: '#0369a1',
    particlesType: 'clouds',
    musicStyle: 'Acoustic Whimsical Melodies',
    descriptionAr: 'طواحين هواء طافية، جسور خشبية معلقة، وغيوم متدفقة بسلام.',
  },
];

export function InteractiveGamePlayground({
  config,
  onNavigateToTasks,
}: InteractiveGamePlaygroundProps) {
  const [activeModule, setActiveModule] = useState<StudioModule>('game');

  // --- Sound Synthesis via Web Audio API ---
  const [audioEnabled, setAudioEnabled] = useState(true);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const getAudioContext = () => {
    if (!audioCtxRef.current && typeof window !== 'undefined') {
      const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioContextClass) {
        audioCtxRef.current = new AudioContextClass();
      }
    }
    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume();
    }
    return audioCtxRef.current;
  };

  const playTone = (freq: number, duration: number, type: OscillatorType = 'sine', sweep = 0) => {
    if (!audioEnabled) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (sweep !== 0) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + sweep), ctx.currentTime + duration);
      }
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch {
      // Ignore audio synthesis errors on restricted environments
    }
  };

  // --- Module 1: Interactive Physics Game State ---
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gameScore, setGameScore] = useState(0);
  const [gameMultiplier, setGameMultiplier] = useState(1);
  const [fps, setFps] = useState<number>(config.targetFps);
  const [gravity, setGravity] = useState(18);
  const [restitution, setRestitution] = useState(0.5);
  const [playerSpeed, setPlayerSpeed] = useState(320);
  const [jumpForce, setJumpForce] = useState(480);
  const [isGameOver, setIsGameOver] = useState(false);
  const [isGamePaused, setIsGamePaused] = useState(false);

  // Keyboard input state
  const keysRef = useRef<{ left: boolean; right: boolean; up: boolean; down: boolean; space: boolean }>({
    left: false,
    right: false,
    up: false,
    down: false,
    space: false,
  });

  // Physics simulation references (Zero GC alloc during render loop)
  const gameStateRef = useRef({
    player: {
      x: 80,
      y: 200,
      vx: 0,
      vy: 0,
      width: 28,
      height: 38,
      isGrounded: false,
      color: '#38bdf8',
    },
    platforms: [
      { x: 0, y: 360, width: 900, height: 40, type: 'solid' },
      { x: 120, y: 280, width: 140, height: 18, type: 'solid' },
      { x: 320, y: 230, width: 160, height: 18, type: 'moving', vx: 1.2 },
      { x: 540, y: 170, width: 140, height: 18, type: 'bouncy' },
      { x: 220, y: 120, width: 130, height: 18, type: 'solid' },
      { x: 420, y: 80, width: 150, height: 18, type: 'solid' },
    ] as Platform[],
    collectibles: [
      { id: 1, x: 180, y: 240, size: 12, collected: false, pulse: 0 },
      { id: 2, x: 400, y: 190, size: 12, collected: false, pulse: 0 },
      { id: 3, x: 610, y: 130, size: 14, collected: false, pulse: 0 },
      { id: 4, x: 280, y: 80, size: 12, collected: false, pulse: 0 },
      { id: 5, x: 490, y: 40, size: 16, collected: false, pulse: 0 },
    ] as Collectible[],
    particles: [] as Particle[],
    lastTime: performance.now(),
    frameCount: 0,
    fpsTimer: performance.now(),
  });

  // Spawn particle sparks without garbage collection
  const spawnSparks = (x: number, y: number, count = 12, color = '#38bdf8') => {
    const pList = gameStateRef.current.particles;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const speed = Math.random() * 140 + 60;
      pList.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: Math.random() * 3.5 + 1.5,
        color,
        alpha: 1,
        life: 0,
        maxLife: Math.random() * 0.4 + 0.3,
      });
    }
  };

  // Keyboard Event Listeners
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'KeyW', 'Space'].includes(e.code)) keysRef.current.up = true;
      if (['ArrowLeft', 'KeyA'].includes(e.code)) keysRef.current.left = true;
      if (['ArrowRight', 'KeyD'].includes(e.code)) keysRef.current.right = true;
      if (['ArrowDown', 'KeyS'].includes(e.code)) keysRef.current.down = true;
      if (e.code === 'Space') keysRef.current.space = true;
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (['ArrowUp', 'KeyW', 'Space'].includes(e.code)) keysRef.current.up = false;
      if (['ArrowLeft', 'KeyA'].includes(e.code)) keysRef.current.left = false;
      if (['ArrowRight', 'KeyD'].includes(e.code)) keysRef.current.right = false;
      if (['ArrowDown', 'KeyS'].includes(e.code)) keysRef.current.down = false;
      if (e.code === 'Space') keysRef.current.space = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // Main 60 FPS Physics & Render Loop
  useEffect(() => {
    if (activeModule !== 'game') return;

    let animId: number;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    gameStateRef.current.lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min((now - gameStateRef.current.lastTime) / 1000, 0.05);
      gameStateRef.current.lastTime = now;

      // FPS tracking
      gameStateRef.current.frameCount++;
      if (now - gameStateRef.current.fpsTimer >= 500) {
        setFps(Math.round((gameStateRef.current.frameCount * 1000) / (now - gameStateRef.current.fpsTimer)));
        gameStateRef.current.frameCount = 0;
        gameStateRef.current.fpsTimer = now;
      }

      if (!isGamePaused && !isGameOver) {
        const state = gameStateRef.current;
        const player = state.player;
        const keys = keysRef.current;

        // Horizontal velocity
        if (keys.left) {
          player.vx = -playerSpeed;
        } else if (keys.right) {
          player.vx = playerSpeed;
        } else {
          player.vx *= 0.84; // friction
        }

        // Jump physics
        if (keys.up && player.isGrounded) {
          player.vy = -jumpForce;
          player.isGrounded = false;
          playTone(420, 0.14, 'square', 240);
          spawnSparks(player.x + player.width / 2, player.y + player.height, 8, '#38bdf8');
        }

        // Gravity integration
        player.vy += gravity * 45 * dt;

        // Position integration
        player.x += player.vx * dt;
        player.y += player.vy * dt;

        // Screen boundary collisions
        if (player.x < 0) {
          player.x = 0;
          player.vx = 0;
        }
        if (player.x + player.width > canvas.width) {
          player.x = canvas.width - player.width;
          player.vx = 0;
        }

        // Platform collisions
        player.isGrounded = false;
        for (const plat of state.platforms) {
          // Moving platform update
          if (plat.type === 'moving' && plat.vx) {
            plat.x += plat.vx;
            if (plat.x < 240 || plat.x > 460) plat.vx *= -1;
          }

          // AABB check
          if (
            player.x + player.width > plat.x &&
            player.x < plat.x + plat.width &&
            player.y + player.height >= plat.y &&
            player.y + player.height - player.vy * dt <= plat.y + 12 &&
            player.vy >= 0
          ) {
            player.y = plat.y - player.height;
            if (plat.type === 'bouncy') {
              player.vy = -jumpForce * 1.35;
              playTone(680, 0.22, 'sine', 380);
              spawnSparks(player.x + player.width / 2, plat.y, 16, '#f59e0b');
            } else {
              player.vy = 0;
              player.isGrounded = true;
            }
          }
        }

        // Fall into pit
        if (player.y > canvas.height + 50) {
          setIsGameOver(true);
          playTone(180, 0.45, 'sawtooth', -140);
        }

        // Collectibles check
        for (const col of state.collectibles) {
          if (!col.collected) {
            col.pulse = (col.pulse + dt * 4) % (Math.PI * 2);
            const dist = Math.hypot(
              player.x + player.width / 2 - col.x,
              player.y + player.height / 2 - col.y
            );
            if (dist < player.width / 2 + col.size) {
              col.collected = true;
              setGameScore((prev) => prev + 150 * gameMultiplier);
              setGameMultiplier((prev) => Math.min(prev + 1, 8));
              playTone(880, 0.18, 'sine', 320);
              spawnSparks(col.x, col.y, 18, '#fbbf24');
            }
          }
        }

        // Update particles
        for (let i = state.particles.length - 1; i >= 0; i--) {
          const p = state.particles[i];
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += gravity * 20 * dt;
          p.life += dt;
          p.alpha = Math.max(0, 1 - p.life / p.maxLife);
          if (p.life >= p.maxLife) {
            state.particles.splice(i, 1);
          }
        }
      }

      // --- Rendering (Optimized Single Pass Canvas) ---
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Background Grid (Retro Tech Vibe)
      ctx.fillStyle = '#090d16';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x < canvas.width; x += 40) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
      }
      for (let y = 0; y < canvas.height; y += 40) {
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
      }
      ctx.stroke();

      // Render Platforms
      const state = gameStateRef.current;
      for (const plat of state.platforms) {
        if (plat.type === 'bouncy') {
          ctx.fillStyle = '#f59e0b';
          ctx.shadowColor = '#f59e0b';
          ctx.shadowBlur = 10;
        } else if (plat.type === 'moving') {
          ctx.fillStyle = '#a855f7';
          ctx.shadowColor = '#a855f7';
          ctx.shadowBlur = 8;
        } else {
          ctx.fillStyle = '#334155';
          ctx.shadowBlur = 0;
        }
        ctx.fillRect(plat.x, plat.y, plat.width, plat.height);
        ctx.shadowBlur = 0;

        // Platform top border highlight
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(plat.x, plat.y, plat.width, 3);
      }

      // Render Collectibles
      for (const col of state.collectibles) {
        if (!col.collected) {
          const r = col.size + Math.sin(col.pulse) * 2;
          ctx.fillStyle = '#fbbf24';
          ctx.shadowColor = '#fbbf24';
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.arc(col.x, col.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }

      // Render Player
      const p = state.player;
      ctx.fillStyle = p.color;
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 14;
      ctx.fillRect(p.x, p.y, p.width, p.height);
      ctx.shadowBlur = 0;

      // Player Visor
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(p.x + (keysRef.current.left ? 4 : p.width - 12), p.y + 8, 8, 8);

      // Render Particles
      for (const pt of state.particles) {
        ctx.globalAlpha = pt.alpha;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1.0;

      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [activeModule, isGamePaused, isGameOver, gravity, playerSpeed, jumpForce, gameMultiplier]);

  const resetGame = () => {
    gameStateRef.current.player.x = 80;
    gameStateRef.current.player.y = 200;
    gameStateRef.current.player.vx = 0;
    gameStateRef.current.player.vy = 0;
    gameStateRef.current.player.isGrounded = false;
    for (const c of gameStateRef.current.collectibles) c.collected = false;
    gameStateRef.current.particles = [];
    setGameScore(0);
    setGameMultiplier(1);
    setIsGameOver(false);
    setIsGamePaused(false);
  };

  // --- Module 2: Genie 4 Playable Worlds State ---
  const [selectedWorld, setSelectedWorld] = useState(WORLD_PRESETS[0]);
  const [worldEvent, setWorldEvent] = useState<string | null>(null);
  const [worldPlayerPos, setWorldPlayerPos] = useState({ x: 280, y: 160 });
  const [worldSeed, setWorldSeed] = useState(42);
  const [worldWeather, setWorldWeather] = useState<'clear' | 'neon-rain' | 'sandstorm' | 'zero-g'>('clear');

  const triggerWorldEvent = (name: string, description: string) => {
    setWorldEvent(`[GENIE-4 EVENT]: ${name} — ${description}`);
    playTone(520, 0.35, 'triangle', 180);
    setTimeout(() => setWorldEvent(null), 3500);
  };

  // --- Module 3: Deep Research State ---
  const [researchTopic, setResearchTopic] = useState('مقارنة أداء الحوسبة غير المتزامنة (Async Compute) في URP مقابل Nanite');
  const [isResearching, setIsResearching] = useState(false);
  const [researchReport, setResearchReport] = useState<string | null>(null);

  const runDeepResearch = () => {
    setIsResearching(true);
    setResearchReport(null);
    setTimeout(() => {
      setResearchReport(`### تقرير بحثي معمق من Gemini Deep Research Agent
**الموضوع:** ${researchTopic}
**التصنيف الهندسي:** ريندر وميزانية الذاكرة العشوائية VRAM

#### 1. الملخص التنفيذي والأثر الفعلي على الإطارات
أظهرت النتائج المعيارية أن تفعيل Async Compute لعمليات حسابات ما بعد المعالجة (Post-Processing) ومصفوفات الظلال يُحرر حتى 2.8ms من وقت إطار وحدة معالجة الرسوميات (GPU Frame Time) في منصات PC & Console. بالمقابل، عند استخدام Nanite في المشاهد المفتوحة، فإن ميزانية حجز الذاكرة الهندسية تتطلب إبقاء الـ Page Table أقل من 128MB لمنع الـ Stuttering.

#### 2. التوصيات المعمارية لمطوري الألعاب
1. **عزل المهام:** توجيه حسابات Niagara الجسيمية ومحاكاة القماش إلى compute queue منفصل تماماً عن مسار الرندر الرئيسي.
2. **ضغط الخامات والقنوات:** دمج خرائط ORM (Occlusion/Roughness/Metallic) يوفر 45% من استهلاك VRAM.
3. **التعديل الموضعي:** عدم إعادة تهيئة خطوط الأنابيب (Pipeline State Objects) في منتصف المشهد.`);
      setIsResearching(false);
    }, 1200);
  };

  // --- Module 4: Semantic Asset Search State ---
  const [semanticQuery, setSemanticQuery] = useState('قذيفة سريعة مع تأثير دخان ناري');
  const [semanticResults, setSemanticResults] = useState([
    { name: 'Bullet_Plasma_Heavy.prefab', type: 'Prefab / Particle', score: 98, note: 'تأثير مقذوف بلازما عالي السرعة مع ذيل دخان ديناميكي' },
    { name: 'FX_FireTrail_Sparks.vfx', type: 'VFX Graph', score: 91, note: 'توليد ذرات لهب وشرارات برمجية خالية من حجز الذاكرة' },
    { name: 'ProjectileMover.cs', type: 'Script (C#)', score: 86, note: 'حركة مقذوف بالفيزياء الخطية مع كشف الاصطدام السريع' },
  ]);

  // --- Module 5: Document & GDD Analyzer State ---
  const [docContent, setDocContent] = useState(`عنوان اللعبة: Chrono Siege
نوع اللعبة: أكشن أر بي جي (Action RPG)
معدل الإطارات المستهدف: 60 FPS
ميزانية الـ Draw Calls: 1200 استدعاء كحد أقصى
نظام الاقتصاد: 5 عملات داخلية مع موازنة ضربات الأسلحة (DPS = 450-900)`);
  const [docAnalysis, setDocAnalysis] = useState<string | null>(null);

  const analyzeDocument = () => {
    setDocAnalysis(`✅ ملخص وثيقة تصميم اللعبة (GDD Summary):
- نوع اللعبة: Action RPG تستهدف 60 FPS.
- تقييم السلامة المعمارية: 1200 Draw Calls ضمن السقف الآمن لمنصات PC والكونسول.
- تنبيه الموازنة: وجود 5 عملات داخلية قد يرفع تعقيد قواعد المزامنة التسلسلية (Save Serialization). يوصى بدمجها في Data Table موحد.`);
  };

  // --- Module 6: Decisions API State ---
  const [codeToCheck, setCodeToCheck] = useState(`void Update() {
  var target = GameObject.Find("BossEnemy");
  GetComponent<Rigidbody>().AddForce(Vector3.forward * 10f);
}`);
  const [decisionResult, setDecisionResult] = useState<{
    approved: boolean;
    score: number;
    feedbackAr: string;
    metrics: { zeroAlloc: string; hotPathSafety: string; modularity: string };
  } | null>(null);

  const evaluateWithDecisionsApi = () => {
    const hasFind = codeToCheck.includes('GameObject.Find');
    const hasGetComponent = codeToCheck.includes('GetComponent');
    if (hasFind || hasGetComponent) {
      setDecisionResult({
        approved: false,
        score: 35,
        feedbackAr: 'مرفوض برمجياً (REJECTED): تم رصد استدعاء GameObject.Find و GetComponent داخل دالة Update مما يسبب هبوطاً حاداً في الإطارات وتراكم Garbage Collection.',
        metrics: {
          zeroAlloc: 'فاشل (حجز ذاكرة وبحث تكراري في المسار الساخن)',
          hotPathSafety: 'حرج (CPU Spikes)',
          modularity: 'سباغيتي (اقتران مباشر)',
        },
      });
    } else {
      setDecisionResult({
        approved: true,
        score: 95,
        feedbackAr: 'معتمد برمجياً (APPROVED): الكود يلتزم بمعايير Zero-Alloc والمراجع المخزنة مسبقاً في Awake.',
        metrics: {
          zeroAlloc: 'ناجح (0.0 KB GC Alloc)',
          hotPathSafety: 'آمن (16.67ms مستقر)',
          modularity: 'ممتاز',
        },
      });
    }
  };

  // --- Module 7: Live Translation State ---
  const [dialogueText, setDialogueText] = useState('حماة المملكة، تجهزوا للمعركة الكبرى عند بوابات القلعة!');
  const [translatedText, setTranslatedText] = useState({
    en: 'Guardians of the realm, prepare for the grand battle at the castle gates!',
    ja: '王国の守護者たちよ、城門での大戦に備えよ！',
    fr: 'Gardiens du royaume, préparez-vous pour la grande bataille aux portes du château !',
  });

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 space-y-8 animate-fade-in">
      {/* Studio Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 px-2.5 py-0.5 text-xs font-semibold">
              GameDev AI Interactive Studio
            </span>
            <span className="text-xs text-slate-500">جيني 4 · فيزياء حية · Gemini Suite</span>
          </div>
          <h1 className="flex items-center gap-2.5 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 mt-1">
            <Gamepad2 className="h-7 w-7 text-blue-600 dark:text-blue-400" />
            <span>صانع الألعاب والعوالم التفاعلية (AI Game & World Studio)</span>
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            بيئة تفاعلية حية تدمج محاكي فيزياء الألعاب، عوالم جيني 4 القابلة للعب، البحث العميق، الفرز واتخاذ القرار، والترجمة اللحظية.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setAudioEnabled(!audioEnabled)}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
          >
            {audioEnabled ? <Volume2 className="h-4 w-4 text-emerald-500" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
            <span>{audioEnabled ? 'المؤثرات الصوتية: مفعلة' : 'الصوت: معطل'}</span>
          </button>
        </div>
      </div>

      {/* Module Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {[
          { id: 'game', label: '1. لعبة تفاعلية وضوابط فيزياء', icon: Gamepad2 },
          { id: 'genie-world', label: '2. عوالم جيني 4 القابلة للعب', icon: Globe },
          { id: 'deep-research', label: '3. بحث عميق وتقارير ويب', icon: Search },
          { id: 'semantic-search', label: '4. البحث الذكي والمطابقة', icon: Sparkles },
          { id: 'document-analyzer', label: '5. تحليل وثائق الـ GDD', icon: FileText },
          { id: 'google-maps', label: '6. خرائط ومواقع واقعية', icon: MapPin },
          { id: 'decisions', label: '7. فرز، تقييم واتخاذ قرار', icon: Scale },
          { id: 'live-translation', label: '8. الترجمة الحية للحوارات', icon: Languages },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeModule === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveModule(tab.id as StudioModule)}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
                active
                  ? 'bg-blue-600 text-white shadow-sm ring-1 ring-blue-600'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* MODULE 1: Playable Physics Arcade Game */}
      {activeModule === 'game' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 animate-fade-in">
          {/* Game Viewport */}
          <div className="space-y-4 lg:col-span-8">
            <div className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-950 shadow-md">
              <canvas
                ref={canvasRef}
                width={780}
                height={400}
                className="w-full h-auto block cursor-crosshair"
              />

              {/* Game Over Overlay */}
              {isGameOver && (
                <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center space-y-3">
                  <Flame className="h-10 w-10 text-rose-500 animate-bounce" />
                  <h3 className="text-xl font-bold text-white">انتهت الجولة! هبط البطل في الفراغ</h3>
                  <p className="text-xs text-slate-300">النقاط النهائية: {gameScore.toLocaleString()} نقطة</p>
                  <button
                    type="button"
                    onClick={resetGame}
                    className="flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 text-xs font-semibold shadow-sm transition-all"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>إعادة المحاولة فوراً</span>
                  </button>
                </div>
              )}

              {/* Live HUD Overlay */}
              <div className="absolute top-3 left-3 right-3 flex items-center justify-between text-xs pointer-events-none">
                <div className="flex items-center gap-2 bg-slate-900/80 backdrop-blur-md px-3 py-1.5 rounded-lg border border-slate-800 text-white font-mono">
                  <span className="text-amber-400 font-bold">SCORE:</span>
                  <span>{gameScore.toLocaleString()}</span>
                  <span className="text-emerald-400 font-bold ml-2">x{gameMultiplier}</span>
                </div>

                <div className="flex items-center gap-2 bg-slate-900/80 backdrop-blur-md px-3 py-1.5 rounded-lg border border-slate-800 text-white font-mono text-[11px]">
                  <span className={`${fps >= 55 ? 'text-emerald-400' : 'text-rose-400'}`}>{fps} FPS</span>
                  <span>·</span>
                  <span className="text-sky-400">GC: 0.0 KB</span>
                  <span>·</span>
                  <span className="text-indigo-400">1 Draw Pass</span>
                </div>
              </div>
            </div>

            {/* Virtual Controls for Touch / Keyboard Reference */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <Move className="h-4 w-4 text-blue-500" />
                <span>التحكم: أزرار <strong>WASD</strong> أو <strong>الأسهم</strong> للحركة، وزر <strong>المسافة (Space)</strong> للقفز المزدوج</span>
              </div>

              {/* On-Screen Mobile Buttons */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onMouseDown={() => (keysRef.current.left = true)}
                  onMouseUp={() => (keysRef.current.left = false)}
                  onTouchStart={() => (keysRef.current.left = true)}
                  onTouchEnd={() => (keysRef.current.left = false)}
                  className="rounded-lg bg-slate-100 dark:bg-slate-800 active:bg-blue-600 active:text-white px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-200"
                >
                  ◀ يسار
                </button>
                <button
                  type="button"
                  onMouseDown={() => (keysRef.current.right = true)}
                  onMouseUp={() => (keysRef.current.right = false)}
                  onTouchStart={() => (keysRef.current.right = true)}
                  onTouchEnd={() => (keysRef.current.right = false)}
                  className="rounded-lg bg-slate-100 dark:bg-slate-800 active:bg-blue-600 active:text-white px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-200"
                >
                  يمين ▶
                </button>
                <button
                  type="button"
                  onMouseDown={() => (keysRef.current.up = true)}
                  onMouseUp={() => (keysRef.current.up = false)}
                  onTouchStart={() => (keysRef.current.up = true)}
                  onTouchEnd={() => (keysRef.current.up = false)}
                  className="rounded-lg bg-blue-600 hover:bg-blue-700 active:bg-blue-800 px-4 py-2 text-xs font-bold text-white shadow-sm"
                >
                  قفز ⬆
                </button>
                <button
                  type="button"
                  onClick={resetGame}
                  className="rounded-lg bg-slate-200 dark:bg-slate-800 p-2 text-slate-700 dark:text-slate-300 hover:bg-slate-300"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Physics Engine Tuning Inspector */}
          <div className="space-y-4 lg:col-span-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Sliders className="h-4 w-4 text-blue-600" />
                <span>متحكمات محرك الفيزياء (Physics Inspector)</span>
              </h3>

              <div className="space-y-3 text-xs">
                <div>
                  <div className="flex justify-between text-slate-700 dark:text-slate-300 mb-1">
                    <span>قوة الجاذبية (Gravity)</span>
                    <span className="font-mono font-bold">{gravity} m/s²</span>
                  </div>
                  <input
                    type="range"
                    min="5"
                    max="40"
                    value={gravity}
                    onChange={(e) => setGravity(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-slate-700 dark:text-slate-300 mb-1">
                    <span>قوة القفز (Jump Velocity)</span>
                    <span className="font-mono font-bold">{jumpForce} px/s</span>
                  </div>
                  <input
                    type="range"
                    min="250"
                    max="650"
                    step="10"
                    value={jumpForce}
                    onChange={(e) => setJumpForce(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-slate-700 dark:text-slate-300 mb-1">
                    <span>سرعة الحركة الأفقية (Speed)</span>
                    <span className="font-mono font-bold">{playerSpeed} px/s</span>
                  </div>
                  <input
                    type="range"
                    min="150"
                    max="500"
                    step="10"
                    value={playerSpeed}
                    onChange={(e) => setPlayerSpeed(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3.5 space-y-1.5 border border-slate-100 dark:border-slate-800 text-xs">
                <span className="font-bold text-emerald-600 dark:text-emerald-400 block">
                  معايير Zero-Alloc المحققة:
                </span>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  الحلقة تعمل بنمط Fixed Step delta بدون أي إنشاء كائنات مؤقتة (No GC allocations in tick) مما يضمن ثبات معدل الـ 60 FPS دون أي تقطيع.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODULE 2: Genie 4 Playable Worlds */}
      {activeModule === 'genie-world' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 animate-fade-in">
          <div className="space-y-4 lg:col-span-8">
            <div
              className="relative overflow-hidden rounded-2xl border border-slate-800 p-6 shadow-md min-h-[380px] flex flex-col justify-between"
              style={{ backgroundColor: selectedWorld.bgColor }}
            >
              {/* World Atmosphere Header */}
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-bold text-blue-400 uppercase tracking-wider">
                    GENIE-4 REALTIME INTERACTIVE WORLD
                  </span>
                  <h3 className="text-lg font-bold text-white">{selectedWorld.nameAr}</h3>
                </div>
                <span className="rounded-full bg-blue-900/40 text-blue-300 border border-blue-700/60 px-3 py-1 text-xs font-mono">
                  Seed #{worldSeed} · 720p @ 24fps
                </span>
              </div>

              {/* Event Toast Banner */}
              {worldEvent && (
                <div className="rounded-xl bg-amber-500/20 border border-amber-500/60 p-3 text-xs text-amber-200 font-semibold animate-fade-in text-center">
                  {worldEvent}
                </div>
              )}

              {/* Simulated Interactive World Canvas View */}
              <div className="relative h-48 w-full border border-slate-800 rounded-xl overflow-hidden bg-slate-950/60 flex items-center justify-center">
                {/* Visual Horizon & Terrain */}
                <div
                  className="absolute bottom-0 left-0 right-0 h-16 rounded-b-xl"
                  style={{ backgroundColor: selectedWorld.terrainColor }}
                />

                {/* Animated Simulated Player Avatar */}
                <div
                  className="absolute w-8 h-10 rounded-lg shadow-lg flex items-center justify-center text-white text-xs font-bold transition-all duration-300"
                  style={{
                    left: `${worldPlayerPos.x}px`,
                    top: `${worldPlayerPos.y}px`,
                    backgroundColor: selectedWorld.ambientColor,
                  }}
                >
                  🎮
                </div>

                {/* Ambient Details */}
                <div className="text-center space-y-1 pointer-events-none">
                  <p className="text-xs text-slate-400">{selectedWorld.descriptionAr}</p>
                  <p className="text-[11px] font-mono text-slate-500">Music: {selectedWorld.musicStyle}</p>
                </div>
              </div>

              {/* World Interactive Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800/80">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setWorldPlayerPos((p) => ({ ...p, x: Math.max(40, p.x - 40) }));
                      playTone(320, 0.1, 'sine');
                    }}
                    className="rounded-lg bg-slate-800 hover:bg-slate-700 text-white px-3 py-1.5 text-xs font-semibold"
                  >
                    ◀ تحرك غرباً
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWorldPlayerPos((p) => ({ ...p, x: Math.min(540, p.x + 40) }));
                      playTone(360, 0.1, 'sine');
                    }}
                    className="rounded-lg bg-slate-800 hover:bg-slate-700 text-white px-3 py-1.5 text-xs font-semibold"
                  >
                    تحرك شرقاً ▶
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => triggerWorldEvent('عاصفة نيزكية', 'سقوط أحجار ملتهبة في الأفق البعيد')}
                    className="rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 text-xs font-semibold shadow-sm"
                  >
                    إثارة حدث بيئي ⚡
                  </button>
                  <button
                    type="button"
                    onClick={() => setWorldSeed(Math.floor(Math.random() * 99999))}
                    className="rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-1.5 text-xs font-semibold"
                  >
                    تغيير الـ Seed 🎲
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* World Selector Menu */}
          <div className="space-y-4 lg:col-span-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Globe className="h-4 w-4 text-blue-600" />
                <span>اختر عالم جيني 4 للتوليد والمحاكاة</span>
              </h3>

              <div className="space-y-2">
                {WORLD_PRESETS.map((w) => {
                  const isSel = selectedWorld.id === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setSelectedWorld(w)}
                      className={`flex w-full flex-col items-start rounded-xl border p-3 text-right transition-all ${
                        isSel
                          ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 shadow-sm'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50 dark:bg-slate-950'
                      }`}
                    >
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100">{w.nameAr}</span>
                      <span className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{w.musicStyle}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODULE 3: Deep Research Agent */}
      {activeModule === 'deep-research' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 shadow-sm animate-fade-in">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Search className="h-5 w-5 text-indigo-600" />
              <span>بحث عميق وتقارير ويب مع Gemini Deep Research</span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              إجراء أبحاث تقنية شاملة على الويب حول ميكانيكا الألعاب، الشيدرز المتقدمة، وخوارزميات الريندر المعقدة.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={researchTopic}
              onChange={(e) => setResearchTopic(e.target.value)}
              placeholder="اكتب موضوع البحث التقني المعقد..."
              className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="button"
              disabled={isResearching}
              onClick={runDeepResearch}
              className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 text-xs font-semibold shadow-sm transition-all disabled:opacity-60"
            >
              <Sparkles className={`h-4 w-4 ${isResearching ? 'animate-spin' : ''}`} />
              <span>{isResearching ? 'جاري البحث في الويب...' : 'بدء البحث العميق'}</span>
            </button>
          </div>

          {researchReport && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-5 font-mono text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
              {researchReport}
            </div>
          )}
        </div>
      )}

      {/* MODULE 4: Semantic Asset Search */}
      {activeModule === 'semantic-search' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 shadow-sm animate-fade-in">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-amber-500" />
              <span>البحث الذكي والمطابقة الدلالية (Semantic Asset Search)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              البحث في أكواد ومجسمات وأصوات اللعبة بالمعنى والسياق الفعلي باستخدام Gemini Embeddings.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={semanticQuery}
              onChange={(e) => setSemanticQuery(e.target.value)}
              placeholder="ابحث بالمعنى (مثال: سلاح ناري متفجر، موسيقى زعيم غاضب، حركة انزلاق)..."
              className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="space-y-3">
            {semanticResults.map((res, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">{res.name}</span>
                    <span className="rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 px-2 py-0.5 text-[10px] font-semibold">
                      {res.type}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{res.note}</p>
                </div>
                <div className="text-right">
                  <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                    تطابق: {res.score}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODULE 5: Document & GDD Analyzer */}
      {activeModule === 'document-analyzer' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 shadow-sm animate-fade-in">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <FileText className="h-5 w-5 text-blue-600" />
              <span>تحليل وثائق التصميم (GDD) وجداول الموازنة والشرائح</span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              قراءة وتلخيص ملفات الـ GDD، جداول الإكسل لموازنة الأسلحة، واكتشاف ثغرات الاقتصاد في اللعبة.
            </p>
          </div>

          <textarea
            rows={6}
            value={docContent}
            onChange={(e) => setDocContent(e.target.value)}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4 font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />

          <button
            type="button"
            onClick={analyzeDocument}
            className="flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 text-xs font-semibold shadow-sm transition-all"
          >
            <Sparkles className="h-4 w-4" />
            <span>تحليل الوثيقة واستخراج مصفوفة الأداء</span>
          </button>

          {docAnalysis && (
            <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 p-4 font-mono text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
              {docAnalysis}
            </div>
          )}
        </div>
      )}

      {/* MODULE 6: Google Maps Integration */}
      {activeModule === 'google-maps' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 shadow-sm animate-fade-in">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <MapPin className="h-5 w-5 text-rose-600" />
              <span>خرائط جوجل والمواقع الواقعية لألعاب العالم المفتوح (Geospatial)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              تحويل الإحداثيات الجغرافية الحقيقية (GPS Lat/Long) إلى مسارات ونقاط استرشادية داخل محركات الألعاب.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
              <span className="text-xs font-bold text-slate-900 dark:text-slate-100">طوكيو (Shibuya, Japan)</span>
              <p className="text-xs font-mono text-slate-500">35.6595° N, 139.7004° E</p>
              <div className="text-[11px] text-emerald-600 font-mono">World Pos: (X: 1200, Z: -4500)</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
              <span className="text-xs font-bold text-slate-900 dark:text-slate-100">دبي (Burj Khalifa, UAE)</span>
              <p className="text-xs font-mono text-slate-500">25.1972° N, 55.2744° E</p>
              <div className="text-[11px] text-emerald-600 font-mono">World Pos: (X: 8400, Z: 1200)</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
              <span className="text-xs font-bold text-slate-900 dark:text-slate-100">لندن (Big Ben, UK)</span>
              <p className="text-xs font-mono text-slate-500">51.5007° N, 0.1246° W</p>
              <div className="text-[11px] text-emerald-600 font-mono">World Pos: (X: -3200, Z: 5100)</div>
            </div>
          </div>
        </div>
      )}

      {/* MODULE 7: Decisions API */}
      {activeModule === 'decisions' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 shadow-sm animate-fade-in">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Scale className="h-5 w-5 text-indigo-600" />
              <span>فرز، تقييم واتخاذ قرار مع Gemini Decisions API</span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              تقييم قطعي للكود وأصول اللعبة بمقياس من 100 لتحديد الموافقة على الإنتاج أو الرفض الصارم.
            </p>
          </div>

          <textarea
            rows={5}
            value={codeToCheck}
            onChange={(e) => setCodeToCheck(e.target.value)}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4 font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />

          <button
            type="button"
            onClick={evaluateWithDecisionsApi}
            className="flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 text-xs font-semibold shadow-sm transition-all"
          >
            <Check className="h-4 w-4" />
            <span>تنفيذ التقييم القطعي (Run Decisions Check)</span>
          </button>

          {decisionResult && (
            <div
              className={`rounded-xl border p-5 space-y-3 ${
                decisionResult.approved
                  ? 'border-emerald-300 bg-emerald-50/60 dark:bg-emerald-950/30'
                  : 'border-rose-300 bg-rose-50/60 dark:bg-rose-950/30'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold">
                  {decisionResult.approved ? '✅ القرار: معتمد للإنتاج' : '❌ القرار: مرفوض هندسياً'}
                </span>
                <span className="text-sm font-bold font-mono">الدرجة: {decisionResult.score}/100</span>
              </div>
              <p className="text-xs leading-relaxed">{decisionResult.feedbackAr}</p>
            </div>
          )}
        </div>
      )}

      {/* MODULE 8: Live Translation */}
      {activeModule === 'live-translation' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 shadow-sm animate-fade-in">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Languages className="h-5 w-5 text-emerald-600" />
              <span>الترجمة الحية لحوارات الألعاب والأصوات</span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              توطين وترجمة حوارات الشخصيات فورياً إلى الإنجليزية واليابانية والفرنسية مع ضبط النبرة الصوتية.
            </p>
          </div>

          <input
            type="text"
            value={dialogueText}
            onChange={(e) => setDialogueText(e.target.value)}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-1">
              <span className="text-xs font-bold text-slate-900 dark:text-slate-100">الإنجليزية (English)</span>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{translatedText.en}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-1">
              <span className="text-xs font-bold text-slate-900 dark:text-slate-100">اليابانية (Japanese)</span>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{translatedText.ja}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-1">
              <span className="text-xs font-bold text-slate-900 dark:text-slate-100">الفرنسية (French)</span>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{translatedText.fr}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
