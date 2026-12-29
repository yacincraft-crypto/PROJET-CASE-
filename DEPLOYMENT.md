# Café Comptoir deployment

## Windows
A push to `main` runs the Windows build and publishes a stable GitHub release using the version in `package.json`. The Electron app uses electron-updater to check GitHub Releases, download the update, and offer restart/install.

## Web
A push to `main` affecting the web app files runs `.github/workflows/deploy-web.yml` and deploys the repository root to the Cloudflare Pages project `cafe-comptoir-pos`.

One-time requirement: add a Cloudflare API token as a GitHub Actions repository secret named `CLOUDFLARE_API_TOKEN`. The token needs Cloudflare Pages: Edit permission for the Café Comptoir account. Do not commit the token to the repository.

Web URL: https://cafe-comptoir-pos.pages.dev
