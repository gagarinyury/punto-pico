# Кубики со всех экосистем очков (разведка 22.11.2026, 4 агента Sonnet, сводка)

✅ проверено по официальным докам/GitHub, 🔍 не проверено до конца. Полные таблицы — в транскрипте сессии; здесь то, что
меняет решения для Пунто.

## Берём (бесплатно, MIT/Apache)

| Кубик | Что даёт | Куда |
|---|---|---|
| **IWSDK** 1.1 + `llms.txt` / `skill.md` / MCP `iwsdk-runtime` (~45 tools) ✅ | руки (grab/poke/ray/scale), plane/mesh, occlusion, Havok, UI, звук; агентский слой: скриншот, ECS-снимок, IWER-эмулятор | веб-Пунто (Quest); `skill.md`/`llms.txt` — в промпт кодера |
| **XR Blocks** (Google, v0.25, Apache) ✅ | надстройка над three.js: руки, пинч-луч, UI, глубина, Rapier, звук, Gemini Live; **MCP `xrblocks-mcp`** (`search_api` — сверка API против выдумок) + 7 skills; netblocks (мультиплеер), Roomcraft (JSON-план вместо JS) | веб-Пунто на Aura (Chrome); идеи `Reality Model`, skills, датасет VCXR60 (60 промптов) — в наш стенд кодера |
| **pmndrs uikit / handle / pointer-events**, **three-mesh-bvh**, **three.quarks** ✅ | UI-панели, захват/жесты, быстрый raycast, частицы — чистый three без WASM | общий `core` → и веб, и PICO (V8) |
| **crashcat** (физика на чистом JS) 🔍 зрелость | физика без WASM/Worker | запасной вариант для PICO V8 (Havok/Rapier в V8 не проверены) |
| **Javet / quickjs-ng / Zipline** ✅ | JS-движок в Kotlin | уже Javet на PICO; тот же мост → Android XR SceneCore, Meta Spatial SDK |
| **PICO Intelligent Plugins** (Apache) ✅ | навыки агента, MCP знаний, размещение на стене/столе/полу | уже стоит |
| **Kenney / Quaternius** (CC0) ✅ | ассеты | уже Kenney-звуки |
| **TRELLIS / TripoSR** (MIT) ✅ | картинка → GLB на своём сервере (Gemini рисует → GLB); Hunyuan3D — НЕЛЬЗЯ (ЕС) | позже, «модель по фразе» |

## Платформы: самый дешёвый путь

- **Android XR / Aura**: WebXR в Chrome (AR, hit-test, hand-input, anchors, depth ✅; plane-detection 🔍 нет в офиц. списке) →
  веб-Пунто может пойти почти как есть. Для Catalyst (EAP требует приложение на XR SDK в Play Store) — нативный путь:
  Kotlin + SceneCore + ARCore for Jetpack XR + наш V8-мост (как PICO).
- **Meta нативно** (Horizon Store, по желанию): Meta Spatial SDK 0.15 (Kotlin, Jolt) — мост как у PICO.
- **visionOS**: WebXR только `immersive-vr` (без комнаты); «вещь в комнате» — только своим мостом в RealityKit. Не сейчас.
- **WebSpatial** (ByteDance, MIT): React-декларативный, без three.js/физики/плоскостей — не основа, только как образец схемы.

## Совместная игра
Готового кросс-платформенного нет: Quest Shared Spaces (только Quest), Apple SharePlay (только visionOS), у PICO нет.
Свой слой: наш together.mjs (Пунто) или Colyseus (MIT); идеи — Snap Sync Kit (ColocatedWorld), XR Blocks netblocks.

## Прецеденты и конкуренты
Google **Vibe Coding XR** (arxiv 2603.24591, Gem для разработчиков, фраза → WebXR-сцена), Microsoft LLMR, DreamCodeVR (Unity,
академия), Snap Lens Studio AI/CLAD (в редакторе), Meta Horizon GenAI (для создателей). **Потребительского продукта
«сказал → живая интерактивная вещь в комнате» ни в одном сторе не найдено.**

## Не берём
Needle Engine (~€49/мес), Multisynq/Croquet (архив/платно), Liveblocks (SaaS), Meta Voice SDK (не для веба),
Hunyuan3D (лицензия исключает ЕС), Meshy и генераторы Spatial Editor (платно за вызов — только с «да»).
