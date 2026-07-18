# SafeShip Desktop (Mac)

Cliente nativo do SafeShip para macOS. É um shell Electron que renderiza o
próprio SaaS (`https://safeship.space`), então **login, Elasticsearch e o motor
de scan continuam 100% no servidor** — nenhum segredo vai no `.dmg`. O usuário
SaaS entra com a mesma conta e vê os mesmos dados (mesmo backend, mesmo ES).

Por cima disso, camadas nativas:

- Ícone do **Blocky** no dock e como app.
- Menu nativo em PT-BR + atalhos (`⌘R` recarregar, `⌘N` novo scan).
- **Notificação nativa** quando um scan termina (mostra a nota A–F).
- Deep link `safeship://<path>` abre o app na tela certa.
- **Auto-update** via GitHub Releases (electron-updater).
- Links externos abrem no navegador padrão.

## Desenvolvimento

```bash
npm install
npm run icon     # gera build/icon.icns a partir de assets/blocky.svg
npm start        # abre o app apontando pra safeship.space
```

## Build do .dmg

```bash
npm run pack     # build rápido, sem assinar (dist/mac/SafeShip.app) — pra testar
npm run dist     # .dmg assinado + notarizado (precisa das credenciais abaixo)
npm run publish  # .dmg + publica release no GitHub (auto-update)
```

## Assinatura + notarização (Apple Developer)

O `electron-builder.yml` já está com `hardenedRuntime: true`, entitlements e
`notarize: true`. Falta só fornecer as credenciais via ambiente antes do build.

**1. Certificado "Developer ID Application"** instalado no Keychain (baixe do
Apple Developer → Certificates). O electron-builder acha ele sozinho. Em CI,
use um `.p12`:

```bash
export CSC_LINK=/caminho/DeveloperID.p12
export CSC_KEY_PASSWORD='senha-do-p12'
```

**2. Notarização** — recomendado via App Store Connect **API key** (`.p8`):

```bash
export APPLE_API_KEY=/caminho/AuthKey_XXXX.p8
export APPLE_API_KEY_ID=XXXXXXXXXX
export APPLE_API_ISSUER=aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee
export APPLE_TEAM_ID=SEU_TEAM_ID
```

Alternativa (Apple ID + senha específica de app):

```bash
export APPLE_ID='pietrogoncalvesmedeiros@gmail.com'
export APPLE_APP_SPECIFIC_PASSWORD='xxxx-xxxx-xxxx-xxxx'
export APPLE_TEAM_ID=SEU_TEAM_ID
```

Depois: `npm run dist`. O `.dmg` sai em `dist/` já assinado e notarizado,
abrindo sem aviso do Gatekeeper.

## Auto-update

`publish` no `electron-builder.yml` aponta pra `pietrogmedeiros/shipsafe-desktop`
no GitHub. `npm run publish` cria o release e sobe os artefatos (`.dmg`,
`latest-mac.yml`, blockmap). O app checa esse repo no launch e baixa updates.
Requer `GH_TOKEN` no ambiente com permissão de release.
