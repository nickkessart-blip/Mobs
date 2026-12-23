# GitHub Pages и выпуск

Workflow `.github/workflows/pages.yml` запускает:
1. Проверку синтаксиса всех модулей.
2. Детерминированные тесты ИИ, волн, курсора, гачи и наград.
3. Browser smoke в Chromium на desktop и Android-like landscape touch.
4. Публикацию корня репозитория в GitHub Pages.

Для первого включения репозитория нужно один раз открыть **Settings → Pages** и выбрать **Build and deployment → Source: GitHub Actions**. После этого каждый push в `main` проверяется и публикует статическую игру.

Ожидаемый адрес проекта: `https://nickkessart-blip.github.io/Mobs/`. Считать страницу опубликованной можно только после успешного job Deploy to GitHub Pages и проверки URL в браузере.

Runtime офлайн-first: Phaser локальный, ассеты процедурные, внешних запросов к CDN нет. Service worker активируется на HTTPS и кеширует базовый runtime.
