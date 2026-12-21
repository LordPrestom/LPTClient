# LPT Open · Windows launcher preview

LPT Open is a standalone source edition of the LPT Client launcher for Minecraft Java Edition. It features browser-based LPT sign-in, local nickname profiles, a Fabric version selector, RAM settings, a Modrinth catalog and a seasonal WebView2 interface.

This preview combines the earlier WPF launcher with newer LPT session and access checks. It has its own local data directory. It does not reproduce the 1.3.1 binary, bundle the Visual mod or HUD, or install updates from the production channel. The login service and game distributions are external. Use a licensed copy of Minecraft. The LPT login and local nicknames do not provide a Microsoft account or access to authenticated servers.

## Build on Windows x64

Install the .NET 10 SDK, Microsoft Edge WebView2 Runtime and a compatible Java runtime for gameplay. Node.js is only used for JavaScript syntax checks in CI.

~~~powershell
dotnet restore LPTClient.csproj --locked-mode
dotnet publish LPTClient.csproj -c Release --no-restore --self-contained false -o ../LPT-preview
~~~

Keep the published files together and launch LPT.Open.exe with the .NET 10 Desktop Runtime installed. Read [Privacy](PRIVACY.md) before signing in. Close the app and remove the publish folder to uninstall. Data under %LOCALAPPDATA%\LPTOpen includes game saves. Back it up before removing that directory.

## Code signing policy

This preview is unsigned. SignPath Foundation has not approved or signed it. Only the open edition is in scope for a future application. LordPrestom maintains the code and reviews contributions. Signing requests would require explicit maintainer approval after review of the repository, build workflow, dependency changes and build output. Never send signing keys, session files or passwords in issues or pull requests.

[MIT license](LICENSE) · [Dependency notices](NOTICES.md) · [Privacy](PRIVACY.md)

Independent project. Minecraft is a trademark of its respective owners. This launcher is not affiliated with Mojang or Microsoft.
