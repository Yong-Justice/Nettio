# Nettio 0.1: Android preview (browser-only steps)
1. Extract the ZIP on a computer.
2. On github.com: **+** > **New repository** > name `nettio` > Private > **Create repository**.
3. Click **uploading an existing file**, drag in the `apps` folder and the other files, then **Commit changes**.
4. **Add file** > **Create new file** > name it `.github/workflows/android.yml` > paste everything from `workflow-copy.txt` > **Commit changes**. Skip if that file already uploaded.
5. Open **Actions** > **Build APK** > wait for the green tick > **Artifacts** > **Nettio-APK**.
6. Unzip it, send the APK to your phone, tap it and allow installation.

If you get a red cross, open the failed step and send Claude the error text.

## Not built yet
Neon database, API, admin website, sign-up and roles, booking, pricing, payments (NotchPay, Saspay), reports, notifications, French.
