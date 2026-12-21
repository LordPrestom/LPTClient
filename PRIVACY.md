# LPT Open privacy

Before signing in, you can close the launcher to decline the online service. LPT sign-in is required to play through this launcher. If a saved session exists, it is checked automatically on startup.

The launcher opens lptclient.online in your browser for account approval. The launcher stores a Windows user-protected session in %LOCALAPPDATA%\LPTOpen\session.bin. It sends session credentials, launcher version, session identifiers and game start, heartbeat and end events to lptclient.online over HTTPS. The server can deny access or request that the game close. Local profiles, avatars and preferences use the local WebView2 profile. To stop automatic login, close the app and remove session.bin. Never share this file.

Game installation and mod searches contact Minecraft distribution services, Fabric and Modrinth. These services receive normal network metadata including your IP address and requested files. Searches send the search terms and selected version to Modrinth. Downloaded mods have their own behavior. Only install mods you trust.

- https://privacy.microsoft.com/privacystatement
- https://modrinth.com/legal/privacy
- https://fabricmc.net/

This describes the launcher code. For questions about server-side retention or account deletion, contact the maintainer via the project page without posting personal details publicly.
