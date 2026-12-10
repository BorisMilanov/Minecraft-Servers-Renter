# FunMov API

Express и SQLite за React приложението в `client`. Бутонът „Създай сървър“ изпраща заявка към Express, който създава и стартира Paper инстанция за Minecraft Java през MCSManager на Debian `192.168.0.160`.

## Локална разработка

От корена на проекта в PowerShell:

```powershell
Copy-Item server/.env.example server/.env
npm.cmd --prefix server install
```

Стартирай `npm.cmd --prefix server start` и `npm.cmd --prefix client run dev` от корена в отделни терминали. Панелът е на `/account`. Създай акаунт на `/register` с потребителско име (3–20 латински букви, цифри или _) и парола (поне 6 символа), после влизай на `/login`. Паролите се пазят като scrypt хеш, а сесиите — в SQLite за 30 дни. Сървърите на старите анонимни посетители остават в базата, но не се прехвърлят автоматично към новите акаунти.
## Пускане на Debian

Копирай целия проект на `192.168.0.160`. Нужни са Node.js 24+, npm, MCSManager Web и онлайн MCSManager daemon с Docker на Debian. В MCSManager създай API ключ от администраторски акаунт и копирай UUID на daemon от страницата Nodes. Express използва Web API на порт `23333`. MCSManager daemon управлява Docker.

MCSManager монтира работната директория на всяка инстанция в `/data` на игровия контейнер. Ако daemon работи в контейнер, настрой `MCSM_DOCKER_WORKSPACE_PATH` според пътя към `InstanceData` на Debian хоста. Ако стара FunMov инстанция връща `Duplicate mount point: /data`, повторният опит премахва старото допълнително монтиране при разпозната грешка. Старите директории остават на диска.

```bash
cp server/.env.example server/.env
npm --prefix server install
npm --prefix client install
npm --prefix client run build
```

Попълни `MCSM_API_KEY` и `MCSM_DAEMON_ID` в `server/.env`, после задай `MINECRAFT_ENABLED=true` и `MINECRAFT_PROVIDER=mcsmanager`. Остави `MCSM_URL=http://127.0.0.1:23333`, ако панелът и Express са на една машина. Порталът стартира с `npm --prefix server start` и Express сервира готовия React build. За публичен HTTPS зад Nginx на същата машина остави `HOST=127.0.0.1`, включи `SECURE_COOKIE=true` и насочи Nginx към `127.0.0.1:3306`. Включи `TRUST_PROXY=true` само при един доверен reverse proxy, който презаписва `X-Forwarded-For`. Пази `server/.env`, `server/data` и директорията със световете при обновяване.

## Адреси на сървърите

### Тест през локалната мрежа

На Debian провери, че интерфейсът има адрес `192.168.0.160` с `ip -4 -br addr` и че MCSManager вижда Docker на избрания daemon. След настройването на ключовете добави в `server/.env`:

```dotenv
HOST=192.168.0.160
PORT=3306
SECURE_COOKIE=false
MINECRAFT_ENABLED=true
GAME_HOST=192.168.0.160
GAME_ADDRESS_MODE=ip
```

Това е настройка за HTTP тест в доверената LAN. Остави Cloudflare променливите празни за директни LAN адреси. Ако има firewall, разреши TCP `3306` и `25566–25570` от локалната мрежа. Не пренасочвай API порт `3306` от интернет.

Стартирай API на Debian с `npm --prefix server start`. Ако си изградил React на Debian, отвори `http://192.168.0.160:3306`. За разработка от Windows стартирай `npm.cmd --prefix client run dev:lan` от корена и отвори адреса, който Vite показва. Регистрацията, входът и Minecraft заявките използват една и съща SQLite база на Debian.

Отвори **Моят акаунт → Моят Minecraft сървър**, въведи име, приеми EULA и избери **Създай сървър**. След първото зареждане въведи показания адрес, например `192.168.0.160:25566`, в **Minecraft Java → Multiplayer → Direct Connection**. Използвай версията, показана в акаунта.

### Публични адреси

Портовете по подразбиране са TCP `25566–25570`. Резервирай диапазона за FunMov и го пренасочи на ER605 към същите портове на `192.168.0.160` за достъп отвън. За LAN порталът показва адрес като `192.168.0.160:25566`.

За адреси като `game.funmov.uk` задай `GAME_ADDRESS_MODE=domain`, създай Cloudflare DNS-only A запис `mc-node.funmov.uk` към публичния IPv4 на рутера и попълни `CF_ZONE_ID` и `CF_DNS_TOKEN` с DNS Edit за `funmov.uk`. API добавя SRV запис с порта на всеки сървър. Играчът въвежда само `game.funmov.uk` в Java Edition. При локална връзка през публичното име е нужен NAT loopback или локален DNS за `mc-node.funmov.uk`.

Всеки акаунт има един безплатен сървър с лимит на контейнера 4 GB и до 8 играчи. Първото зареждане може да отнеме няколко минути. Повторният опит търси съществуващата MCSManager инстанция по уникалното ѝ име. Провери конзолата ѝ в MCSManager при проблем. Съществуващите заявки от старата Docker интеграция запазват своя provider и не се импортират автоматично в панела.

### Paper плъгини

Сървърите използват винаги най-новата версия на Minecraft (`VERSION=LATEST`) с Paper и Java 25, включително alpha/beta Paper билдове (`PAPER_CHANNEL=experimental`). Обновяват се сами при всяко стартиране, а световете не могат да се върнат към по-стара версия. Виж `server/src/paper.js`. Лимитът на контейнера е RAM-ът на плана, като 512 MB под него остават извън Java heap. Преди активиране провери дали хостът има достатъчно RAM за броя едновременни инстанции.

Потребител с файлов достъп до съответната инстанция в MCSManager може да качи съвместим `.jar` файл в папка `plugins` и да рестартира инстанцията. При директно Docker провизиране администраторът добавя файла в `plugins` в съответния `funmov-<id>` volume, монтиран като `/data`, и рестартира контейнера. Достъпът през сайта и достъпът през MCSManager са отделни.

Съществуващите инстанции запазват Java и паметта, с които са създадени. Версията им преминава на най-новата при следващото стартиране през сайта. Преминаването им към новия план изисква отделно обновяване със запазване на данните.

### Stripe monthly plans

Paid plans are 3 GB / 10 players for EUR 3.50 (3 servers) and 6 GB / 25 players for EUR 7.50 (1 server) each month. The 5 GB and 7 GB plans were retired on 2026-12-10; servers already on them keep their RAM and price. The free plan "Brick" has 1 GB / 4 players and 3 places; it needs no payment and starts straight away. Paid Checkout currently creates a new server reservation. Existing servers require a separate migration to change plans.

Set these values in server/.env on the API host:
- STRIPE_SECRET_KEY — the Stripe account secret key, initially a test key.
- STRIPE_WEBHOOK_SECRET — the webhook endpoint signing secret.
- PUBLIC_URL — the public origin of FunMov, for example https://funmov.uk.

Install dependencies with npm --prefix server install and rebuild the frontend with npm --prefix client run build, then restart the API. Checkout creates its recurring EUR price from the server-side plan catalogue.

Register a Stripe snapshot webhook at PUBLIC_URL/api/stripe/webhook for checkout.session.completed, checkout.session.expired, customer.subscription.created, customer.subscription.updated, and customer.subscription.deleted. The endpoint verifies the raw request signature. Enable Stripe's customer portal for payment-method updates, invoices and subscription cancellation. Keep plan switching disabled in the portal because existing server migrations are not implemented.

Before enabling live keys, complete a Stripe test Checkout and verify provisioning, duplicate event delivery, cancelled checkout, failed recurring payment, and cancellation. The API also reconciles subscriptions every 30 seconds. Delinquent or ended subscriptions suspend the server without deleting the world. Restoring an active matching subscription resumes the server. Pending checkout reserves a port until its session expires or the user cancels the order.

Both Docker and MCSManager allocate the purchased RAM and fixed player limit. Java heap reserves 512 MB below the container limit. Payment confirmation starts provisioning. Provisioning failure keeps the paid reservation and offers a retry and subscription management.

Stripe keys are server-only. Checkout collects payment details on Stripe's hosted page.

