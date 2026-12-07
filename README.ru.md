<p align="center">
  <img src="./assets/agent-toolroom.png" width="104" height="104" alt="" />
</p>
<h1 align="center">Agent Toolroom</h1>
<p align="center">
  Показывает, какие скиллы, MCP-серверы и пользовательские агенты настроены в ваших редакторах и проектах.
</p>
<p align="center">
  <a href="https://github.com/FantaStudio/AgentToolRoom/releases/tag/v0.1.0"><img src="./docs/media/badges/version.svg" alt="Версия v0.1.0" /></a>
  <img src="./docs/media/badges/status.svg" alt="Ранняя версия" />
  <img src="./docs/media/badges/platform.svg" alt="macOS на Apple Silicon" />
  <img src="./docs/media/badges/windows.svg" alt="Windows x64" />
  <a href="./LICENSE"><img src="./docs/media/badges/license.svg" alt="Лицензия MIT" /></a>
</p>
<p align="center">
  <a href="#установка">Установить</a>&nbsp;&nbsp;&nbsp;
  <a href="./CHANGELOG.md">Что нового</a>&nbsp;&nbsp;&nbsp;
  <a href="./CONTRIBUTING.md">Как помочь проекту</a>&nbsp;&nbsp;&nbsp;
  <a href="./README.md" lang="en">English</a>
</p>

![Библиотека Agent Toolroom с примерами скиллов, настроек MCP и агентов, с фильтрами по редакторам и провайдерам](./docs/media/library.png)

_Библиотека Toolroom с демонстрационными данными._

## Что можно делать

- **Посмотреть, что настроено.** Найдите инструмент по имени, описанию или пути в Codex, Cursor, VS Code / Copilot, Claude Code и [других поддерживаемых редакторах и агентах](./docs/features.md#sources-and-discovery). Подключите папку проекта, чтобы увидеть его инструменты.
- **Найти и установить пакеты.** Ищите в публичных каталогах или импортируйте совместимый пакет с GitHub. Перед подтверждением Toolroom покажет, какие файлы установит. Встроенный каталог публичных скиллов доступен без интернета.
- **Управлять скиллами.** Копируйте скиллы в другие редакторы, проверяйте обновления для совместимых установок с GitHub и включайте автообновление по желанию. Toolroom сохраняет копию при замене скилла и пропускает локально изменённые копии при автообновлении.
- **Искать через ИИ-ассистента.** Откройте **Настройки → ИИ-агенты**, чтобы подключить [локальный MCP-сервер Toolroom](./docs/tasks/agent-integration.md). Попросите ассистента найти публичные пакеты или показать последний опубликованный недельный рейтинг skills.sh.

## Установка

Скачайте файл для своей платформы из [GitHub Releases](https://github.com/FantaStudio/AgentToolRoom/releases).

- **macOS 13 и новее на Apple Silicon.** Распакуйте архив arm64 и перенесите **Agent Toolroom.app** в папку **Программы**. У сборки нет подписи Apple Developer ID и нотариального заверения Apple. [Руководство Apple по запуску загруженных приложений](https://support.apple.com/ru-ru/102445)
- **Windows x64.** Запустите установщик для Windows. Он устанавливает приложение для вашей учётной записи. При первой загрузке Windows может показать предупреждение SmartScreen. [Как работает SmartScreen](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation)

Сверьте контрольную сумму файла с соответствующей строкой в `SHA256SUMS.txt`. На macOS используйте `shasum -a 256 <файл>`. На Windows выполните `Get-FileHash <файл> -Algorithm SHA256` в PowerShell.

В разделе **Настройки → Обновления приложения** можно проверить версию вручную или настроить фоновую проверку. На Mac кнопка скачивает ZIP через браузер. Распакуйте его и замените приложение в «Программах». На Windows Toolroom проверяет подпись перед установкой из приложения. Если выпуск без файлов подписи, установщик скачивается через браузер.

## Где хранятся данные

Список локальных инструментов остаётся на вашем компьютере. Toolroom показывает выбранные поля из поддерживаемых файлов и исключает из каталога учётные данные и значения переменных окружения. Для поиска, загрузок и обновлений приложение обращается к публичным источникам. При переводе описание публичной карточки отправляется в MyMemory. MCP-сервер ищет по публичным каталогам и не имеет доступа к списку локальных инструментов. [Обработка данных и безопасность Electron](./docs/architecture.md#data-handling-and-electron-security)

## Разработка

Понадобятся Node.js 24 (в репозитории закреплена версия `24.22.3`) и npm 10 или новее.

```sh
npm ci
npm start
```

Команда `npm run check` проверяет типы, линт, форматирование, архитектуру, дублирование и запускает юнит-тесты. Команда `npm run test:desktop` запускает проверки в Electron. См. [прогоны CI](https://github.com/FantaStudio/AgentToolRoom/actions/workflows/ci.yml), [процесс разработки](./docs/workflow.md) и [описание возможностей](./docs/features.md).

Чтобы обновить [встроенный каталог скиллов](./docs/tasks/bundled-skill-catalogue.md), запустите `npm run catalogue:refresh` и проверьте изменения в `catalogue/catalogue.json`.

## Участники проекта

Со списком участников можно ознакомиться [на GitHub](https://github.com/FantaStudio/AgentToolRoom/graphs/contributors). В [руководстве для участников](./CONTRIBUTING.md) описано, как предложить улучшение. Об уязвимостях сообщайте способом, указанным в [политике безопасности](./SECURITY.md).

[Уведомления о сторонних материалах](./THIRD_PARTY_LICENSES.md) указывают на исходный шаблон Electron React Boilerplate и материалы, включённые в проект.
