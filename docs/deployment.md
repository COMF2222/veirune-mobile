# Установка и публикация Veirune для Android

## Установка на телефон

Скачай APK из [последнего релиза](https://github.com/COMF2222/veirune-mobile/releases/latest).
Открой файл на телефоне. Если Android попросит, разреши установку из того приложения, где открыт APK.
Чтобы сохранить вход и данные, установи новую версию поверх предыдущей.

В Veirune нажми **Подключить с ПК**. На компьютере открой **Настройки → Аккаунт → Подключить телефон**,
введи код с телефона и подтверди тот же аккаунт SoundCloud в браузере.
Код действует 10 минут. У телефона будет отдельная сессия.

## Сервер

Мобильный клиент использует общий сервер Veirune. Если менялся API, сначала выпусти бэкенд
по инструкциям в `OPERATIONS.md` репозитория `veirune-backend`. Проверь публичный адрес
и вход перед выпуском APK. Для смены VPS есть отдельная инструкция `MIGRATION.md`.

Сервер ищет опубликованные версии в `COMF2222/veirune-mobile` и кэширует метаданные на две минуты.
Приложение проверяет обновления при запуске, возвращении на экран и раз в 30 минут.
Запустить проверку вручную можно в настройках.

## Подпись

Постоянный ключ уже создан локально: `%LOCALAPPDATA%\Fastcloud\mobile-signing\fastcloud-mobile-release.p12`. Пароль зашифрован Windows DPAPI в `signing.json` рядом с ним. Ключ не находится в репозитории. Сохрани резервную копию ключа и пароля в защищённом хранилище: копия одного `signing.json` на другой ПК не расшифруется. При потере ключа обновление поверх установленного приложения станет невозможно.

Если GitHub CLI ещё нет:

```powershell
winget install --id GitHub.cli --source winget
```

Открой новый PowerShell:

```powershell
gh auth login
cd D:\projects\fastcloud-mobile
powershell -NoProfile -File tools/configure-github-signing.ps1
```

Последняя команда отправит четыре секрета подписи только в `COMF2222/veirune-mobile`: `FASTCLOUD_ANDROID_KEYSTORE_BASE64`, `FASTCLOUD_ANDROID_STORE_PASSWORD`, `FASTCLOUD_ANDROID_KEY_ALIAS`, `FASTCLOUD_ANDROID_KEY_PASSWORD`. Скрипт не выводит значения. Это делает владелец; автоматически секреты не передавались.

## Выпуск новой версии

В примере используется номер 0.2.1. Подставь номер следующей версии и опиши изменения на двух языках.

```powershell
Set-Location D:\projects\fastcloud-mobile
npm.cmd ci
python tools/bump-version.py 0.2.1 --ru "Описание изменений" --en "Release description"
npm.cmd run check
npm.cmd test
npm.cmd run apk
python tools/stage-android-release.py
```

Скрипт обновляет `package.json`, `package-lock.json` и `docs/release-notes.json`.
Проверь установку APK поверх предыдущей версии, звук с заблокированным экраном, работу клавиатуры
и синхронизацию по [списку проверок](verification.md). Приложение из обычной сборки checks.yml
подписано отладочным ключом. Для проверки обновления используй подписанный APK из папки `release`.

После коммита изменений отправь `main` на GitHub. Когда проверки пройдут, поставь тег на проверенный коммит.

```powershell
git tag -a v0.2.1 -m "Veirune Mobile v0.2.1"
git push origin refs/tags/v0.2.1
```

`release.yml` сверяет версию и сертификат, затем публикует APK, `latest-android.json` и описание.
Проверь обновление в установленном приложении. Android запросит подтверждение установки.

## Сайт

Сайт [Veirune](https://veirune.comf.workers.dev/) получает ссылки на APK из мобильных релизов,
а ссылки на версии для Windows и Linux из десктопных. Адреса вручную менять не нужно.
При изменении самого сайта смотри README в `veirune-website`.

## Значки

На Android есть 12 вариантов. По умолчанию выбран №9 «Луна». Выбор хранится на этом устройстве.
Лаунчер может обновить значок с задержкой.

При желании обновить публичное описание GitHub, сохранив рабочие адреса репозиториев:

```powershell
gh repo edit COMF2222/veirune --description "Veirune — SoundCloud player for Windows and Linux: lyrics, themes, recommendations" --homepage "https://veirune.comf.workers.dev/"
gh repo edit COMF2222/veirune-mobile --description "Veirune Mobile — SoundCloud player for Android" --homepage "https://veirune.comf.workers.dev/#mobile"
```

Проверка релиза принимает форматы apksigner 36 и 37 и сверяет сертификат с
`android/release-certificate.sha256`. Это публичный отпечаток, а не секрет.
Не создавай новый ключ для исправления CI: иначе обновления установленного APK не заработают.
