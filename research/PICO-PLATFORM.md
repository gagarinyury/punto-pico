# Платформа PICO для ИИ-разработки (разбор 22–23.11.2026)

Источники: плагин ~/.claude/plugins/cache/pico-xr/pico-general-agentic-tools/0.2.0, платформенный плагин
~/.pico-cli/cache/PICO-Intelligent-Plugins/pico-spatial-agentic-tools (0.7.0), база знаний
~/SpaceProgram/pico-home/6.2/agent-vault, открытые страницы. ✅ видели, 🔍 вывод.

## Знают ли модели PICO Spatial SDK (Kotlin, ECS) — research/api-quiz/
Викторина по 18 классам (сверка с agent-vault/spatial/api-reference, SDK 6.2). Без принуждения: Haiku и Sonnet — «не знаю»
на все 18. С принуждением: классы ECS/комнаты/рук — полнота 3 % (Haiku), 5 % (Sonnet), точность 24–22 %; угадывают по
RealityKit (PlaneAnchor.classification/alignment/extent, Entity.addComponent). Математика (Vector3/Quat) ~50–60 %.
Для сравнения ядро Godot тем же методом 93–97 % / 86–88 %. → Kotlin-слой пишем мы (хост), модель пишет на three.js.

## Плагин и знания (сильнее Google не знаниями, а проверками)
- 14 общих навыков + 23 платформенных (в проект копируются 18); MCP: pico-dev-knowledge (query_graph через одноразового
  субагента), pico-spatial-editor, unity-mcp. Хуки плагина — телеметрия (ingest.mjs) 🔍 куда шлёт — не проверяли.
- Знания: api-reference ~380k ток., документация ~745k, примеры ~460k, «опыт» (грабли/чек-листы) ~55k — почти всё про
  производительность. Граф graphify: 5750 кусков текста, рёбра сходства/совместной встречаемости.
- Проверки после генерации: scan_implementation.py (выдуманные имена компонентов), check_architecture.py, запуск на
  эмуляторе + FATAL в logcat, скриншоты, критерий verification_summary.json.clean. Механика — через accessibility:
  приложение публикует действия/состояние со стабильными id, агент вызывает действие и проверяет completed отдельно
  от performed (pico-app-interaction, spatial-accessibility). «Нет рантайм-доказательства — нет утверждения».
- Взять себе: window.__mechanics (действия + состояние) для безголовой проверки three.js; сканер выдуманных имён;
  записи граблей с полями symptoms / negative_claims / verification.

## SpatialML / Spatial Editor / SGS
- SpatialML — ML на устройстве (граф операторов, .tflite через LiteRT, SecureMR; камера без выдачи кадров приложению),
  Pipeline Zoo на HF picoxr. Экспериментальное. Позже — привязка вещей к реальным предметам.
- Spatial Editor — настольный редактор USD-сцен, агент может строить сцены через MCP; время сборки, не рантайм.
- SGS — text/image→3D (tripo-v3.1, rodin-2.5, GLB), картинки seedream; асинхронно до 5 мин, кредиты APS, цена не найдена,
  у нас стоит только CN-оболочка (unavailable). Позже, как второй слой; только после «да» с ценой.

## VibeLab (с CLI 0.7.0, 11.11.2026; анонс 19.11)
- Витрина «пространственных» приложений, сделанных с ИИ-агентами; публикация из агента: vibelab.yaml (имя, слоган,
  описание, 1 тег, game/application, версия = versionName), build: repo_url, tech_stack, ai_tool, ai_model, features;
  иконка 1024², постер 2560×1440, 4–6 настоящих скриншотов, видео 30–60 с по желанию; юр. соглашение — человек на preview_url.
- Загружается не APK, а GitHub-репозиторий: облачная сборка клонирует по commit_sha. Только Gradle/JDK/SDK, зависимости из
  публичных Maven, БЕЗ node/npm при сборке (наш JS-бандл коммитить готовым), ключи в репо нельзя.
- Движки: android_spatial, unity, ue, godot. Регионы cn/row/us; для row готовность 🔍. Вход — аккаунт Doubao (ByteDance).
- Правил про рантайм-код и облачный LLM нет нигде; денег/комиссии не найдено. Связь с хакатоном Devpost не доказана
  (хакатон ведёт XR Bootcamp GmbH, сдача: GitHub + APK + видео до 3 мин).
- Выкладка — публикация: только после «да».

## Промпты конвейеров pico-cli (23.11.2026)
Где: ~/SpaceProgram/tools/npm-global/lib/node_modules/@picoxr/pico-cli/dist/workflows/packages/*/prompts/*.md
(17 файлов, ~100 КБ; копии в репо не кладём — лицензия пакета). Прочитаны: spatial-app-dev-workflow/{common,builder,critic},
spatial-3d-generation/author-scene-spec, spatial-codegen-workflow/author-spatial-scene.
- В промптах НЕТ API вообще: только политика работы ролей, владение ресурсами, доказательства. Знание API — из навыков,
  графа знаний, «Do not invent SDK symbols» и сборки.
- Сильные правила (взять себе):
  - «Визуальные утверждения — только после просмотра реального вывода; успешная сборка и завершение не доказывают качество».
  - Сборщик сам выставляет действия и чтение состояния (a11y) и гоняет реальные пути пользователя; «подменить сохранённый
    файл / вписать нужное состояние — не доказательство».
  - Критик ОБЯЗАН запустить независимых субагентов (функция/взаимодействие, визуал/пространство, надёжность), свести,
    решить pass/rework; 2 переделки → третья к планировщику; «не угадывать pass, чтобы граф шёл»; «не ослаблять стандарт,
    чтобы выйти из лимита»; отделять провал от непроверенного и от пожелания.
  - Приёмы осмотра: зум/кроп, двигать камеру, а не масштабировать объект; сравнивать дизайн и рантайм рядом; аннотировать копии.
  - «Пересказы сверху не заменяют исходный запрос».
- Двухступенчатая генерация сцены: фраза → независимая от реализации SceneGenerationSpec (subjects со стратегией
  generated-model / editor-primitives / group, materials с намерением, relationships, lighting, effects, acceptance
  criteria, явная система координат) → отдельный агент пишет Kotlin по спецификации; сборка — детерминированный модуль
  после; «не выдумывать символы SDK», «неизвестные габариты/пивоты держать явными, а не угадывать», контакт и
  непересечение считать по итоговым визуальным габаритам. Шаблон промпта для 3D-генератора:
  «Isolated [object] as one self-contained product. Geometry contains [parts]. Centered, complete, unobstructed.
  Its support surface is [its own base].»
