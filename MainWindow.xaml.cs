using System.Threading; using System; using System.IO; using System.Diagnostics; using System.Windows; using Microsoft.Web.WebView2.Core;
using System.Net.Http; using System.Text.Json; using System.Threading.Tasks; using System.Text.RegularExpressions; using CmlLib.Core; using CmlLib.Core.Auth; using CmlLib.Core.ProcessBuilder; using CmlLib.Core.ModLoaders.FabricMC;
namespace LPT;
public partial class MainWindow : Window {
 [System.Runtime.InteropServices.DllImport("user32.dll")] private static extern bool ReleaseCapture();
 [System.Runtime.InteropServices.DllImport("user32.dll")] private static extern IntPtr SendMessage(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);
 private bool busy;
 private CancellationTokenSource? preparation;
 private sealed class PreparationHandler(CancellationToken token) : DelegatingHandler(new HttpClientHandler { AllowAutoRedirect=false }) {
   protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken requestToken) {
     using var linked=CancellationTokenSource.CreateLinkedTokenSource(token,requestToken);
     return await base.SendAsync(request,linked.Token);
   }
 }
 private static bool TrustedPage(string source) => Uri.TryCreate(source, UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps && uri.Host == "lpt.local" && uri.IsDefaultPort && string.IsNullOrEmpty(uri.UserInfo) && uri.AbsolutePath == "/index.html";
 private static bool SafeId(string id) => Regex.IsMatch(id, @"\A[A-Za-z0-9][A-Za-z0-9._+-]{0,127}\z");
 private static async Task InstallApi(HttpClient http, string api,CancellationToken token) {
 const string url="https://maven.fabricmc.net/net/fabricmc/fabric-api/fabric-api/0.119.2+1.21.4/fabric-api-0.119.2+1.21.4.jar";
 // Maven SHA-512 sidecar, obtained over HTTPS; not an independent signature.
 var checksum=(await http.GetStringAsync(url+".sha512",token)).Trim().Split((char[]?)null,StringSplitOptions.RemoveEmptyEntries)[0];
 if(!Regex.IsMatch(checksum,@"\A[0-9a-fA-F]{128}\z")) throw new InvalidDataException("Invalid Fabric API checksum.");
 async Task<bool> Matches(string file) { using var stream=File.OpenRead(file); return string.Equals(Convert.ToHexString(await System.Security.Cryptography.SHA512.HashDataAsync(stream,token)),checksum,StringComparison.OrdinalIgnoreCase); }
 if(File.Exists(api) && await Matches(api)) return;
 var temp=api+"."+Guid.NewGuid().ToString("N")+".tmp";
 try { using(var response=await http.GetAsync(url,HttpCompletionOption.ResponseHeadersRead,token)) { response.EnsureSuccessStatusCode(); using var input=await response.Content.ReadAsStreamAsync(); using var output=new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None); var buffer=new byte[81920]; long total=0; int n; while((n=await input.ReadAsync(buffer.AsMemory(),token))>0){total+=n;if(total>64L*1024*1024)throw new InvalidDataException("Fabric API too large.");await output.WriteAsync(buffer.AsMemory(0,n),token);} } if(!await Matches(temp))throw new InvalidDataException("Fabric API checksum mismatch."); File.Move(temp,api,true); } finally { if(File.Exists(temp))File.Delete(temp); }
 }

 private bool Installed(string version) { try { var folder=Path.Combine(GameRoot,version); var id=File.ReadAllText(Path.Combine(folder,".lpt-installed")).Trim(); if(!SafeId(id))return false; return File.Exists(Path.Combine(folder,"versions",id,id+".json")) && File.Exists(Path.Combine(folder,"versions",version,version+".jar")); } catch { return false; } }
 private void InstalledState(){Browser.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(new {kind="installed",versions=new System.Collections.Generic.Dictionary<string,bool>{{"1.21.4",Installed("1.21.4")},{"1.21.11",Installed("1.21.11")}}}));}

 private static readonly string GameRoot = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"LPTOpen","Minecraft");
 private void SettingsState(){Browser.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(new {kind="settings",folder=GameRoot}));}
 private void FolderCommand(string msg){try{
 if(msg=="settings"){SettingsState();return;} if(busy)throw new Exception("Закройте игру и дождитесь окончания загрузки.");
 var a=msg.Split('|');if(a.Length!=3 || (a[1]!="1.21.4"&&a[1]!="1.21.11") || (a[2]!="mods"&&a[2]!="shaderpacks"&&a[2]!="resourcepacks"&&a[2]!="logs"&&a[2]!="game"))return;
 var path=Path.Combine(GameRoot,a[1],a[2]=="game"?string.Empty:a[2]);Directory.CreateDirectory(path);Process.Start(new ProcessStartInfo(path){UseShellExecute=true});
 }catch(Exception ex){MessageBox.Show(this,ex.Message,"LPT Client");}}

 private bool modBusy;
 private CancellationTokenSource? modDownload;
 private static readonly HttpClient CatalogHttp=new HttpClient(){Timeout=TimeSpan.FromMinutes(3)};
 private static async Task<JsonElement> ModJson(string path,CancellationToken token=default){using var req=new HttpRequestMessage(HttpMethod.Get,"https://api.modrinth.com/v2/"+path);req.Headers.UserAgent.ParseAdd("LPTClient/1.0");using var res=await CatalogHttp.SendAsync(req,token);res.EnsureSuccessStatusCode();using var doc=JsonDocument.Parse(await res.Content.ReadAsStringAsync(token));return doc.RootElement.Clone();}
 private static bool ModId(string id)=>Regex.IsMatch(id,@"\A[A-Za-z0-9]{8}\z");
 private void ModPost(object data)=>Browser.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(data));
 private async Task Catalog(string message)
 {
     var args = message.Split('|');
     if (args.Length != 4 || args[1] is not ("1.21.4" or "1.21.11") ||
         !int.TryParse(args[2], out int request) || args[3].Length > 80) return;
     try {
         var facets = JsonSerializer.Serialize(new[] { new[] { "project_type:mod" }, new[] { "categories:fabric" }, new[] { "versions:" + args[1] } });
         var data = await ModJson("search?limit=30&query=" + Uri.EscapeDataString(args[3]) + "&facets=" + Uri.EscapeDataString(facets));
         var items = new System.Collections.Generic.List<object>();
         foreach (var hit in data.GetProperty("hits").EnumerateArray()) {
             var title = hit.GetProperty("title").GetString() ?? "";
             if (title.Contains("LPT Visual", StringComparison.OrdinalIgnoreCase)) continue;
             items.Add(new {
                 id = hit.GetProperty("project_id").GetString(), title,
                 description = hit.GetProperty("description").GetString(),
                 author = hit.TryGetProperty("author", out var author) ? author.GetString() : null,
                 icon = hit.TryGetProperty("icon_url", out var icon) ? icon.GetString() : null,
                 downloads = hit.TryGetProperty("downloads", out var downloads) && downloads.TryGetInt64(out var count) ? (long?)count : null,
                 versions = hit.TryGetProperty("versions", out var versions) ? (JsonElement?)versions : null,
                 categories = hit.TryGetProperty("categories", out var categories) ? (JsonElement?)categories : null
             });
         }
         ModPost(new { kind = "catalog", request, items });
     } catch (Exception ex) {
         Trace.WriteLine(ex.Message);
         ModPost(new { kind = "catalog", request, items = Array.Empty<object>(), error = "Не удалось загрузить каталог Modrinth. Повтори поиск." });
     }
 }
 private async Task GetMod(string msg){var a=msg.Split('|');if(a.Length!=3||(a[1]!="1.21.4"&&a[1]!="1.21.11")||!ModId(a[2]))return;if(busy||modBusy){ModPost(new{kind="modresult",message="Дождись завершения загрузки или закрой игру."});return;}using var cancel=new CancellationTokenSource();modDownload=cancel;modBusy=true;try{var folder=Path.Combine(GameRoot,a[1],"mods");Directory.CreateDirectory(folder);var seen=new System.Collections.Generic.HashSet<string>();await FetchMod(a[2],null,a[1],folder,seen,cancel.Token);ModPost(new{kind="modresult",message="Мод и обязательные зависимости скачаны."});}catch(Exception ex){ModPost(new{kind="modresult",message="Ошибка: "+ex.Message});}finally{modDownload=null;modBusy=false;FinishPendingClose();}}
 private async Task FetchMod(string? project,string? pinned,string game,string folder,System.Collections.Generic.HashSet<string> seen,CancellationToken token=default){token.ThrowIfCancellationRequested();if(seen.Count>=40)throw new Exception("Слишком много зависимостей.");if(pinned!=null&&!ModId(pinned)||pinned==null&&(project==null||!ModId(project)))throw new Exception("Некорректный ID мода.");JsonElement version;if(pinned!=null)version=await ModJson("version/"+pinned,token);else{var versions=await ModJson("project/"+project+"/version?loaders=%5B%22fabric%22%5D&game_versions="+Uri.EscapeDataString(JsonSerializer.Serialize(new[]{game})),token);if(versions.GetArrayLength()==0)throw new Exception("Нет совместимой версии мода.");version=versions[0];}var id=version.GetProperty("id").GetString()!;if(!seen.Add(id))return;bool compatible=false,fabric=false;foreach(var x in version.GetProperty("game_versions").EnumerateArray())if(x.GetString()==game)compatible=true;foreach(var x in version.GetProperty("loaders").EnumerateArray())if(x.GetString()=="fabric")fabric=true;if(!compatible||!fabric)throw new Exception("Несовместимая зависимость.");foreach(var dep in version.GetProperty("dependencies").EnumerateArray())if(dep.GetProperty("dependency_type").GetString()=="required")await FetchMod(dep.GetProperty("project_id").GetString(),dep.GetProperty("version_id").GetString(),game,folder,seen,token);var files=version.GetProperty("files");if(files.GetArrayLength()==0)throw new Exception("Нет файла мода.");var file=files[0];foreach(var f in files.EnumerateArray())if(f.GetProperty("primary").GetBoolean()){file=f;break;}var name=file.GetProperty("filename").GetString()!;if(name!=Path.GetFileName(name)||!name.EndsWith(".jar",StringComparison.OrdinalIgnoreCase)||name.StartsWith("LPTVisual",StringComparison.OrdinalIgnoreCase))throw new Exception("Недопустимое имя файла.");var url=new Uri(file.GetProperty("url").GetString()!);if(url.Scheme!="https"||url.Host!="cdn.modrinth.com")throw new Exception("Недопустимый адрес файла.");var hash=file.GetProperty("hashes").GetProperty("sha512").GetString();var dest=Path.Combine(folder,name);if(File.Exists(dest)){using var old=File.OpenRead(dest);if(string.Equals(Convert.ToHexString(await System.Security.Cryptography.SHA512.HashDataAsync(old,token)),hash,StringComparison.OrdinalIgnoreCase))return;throw new Exception("Файл уже существует: "+name);}var temp=dest+"."+Guid.NewGuid().ToString("N")+".tmp";try{using(var res=await CatalogHttp.GetAsync(url,HttpCompletionOption.ResponseHeadersRead,token)){res.EnsureSuccessStatusCode();using var input=await res.Content.ReadAsStreamAsync();using var output=File.Create(temp);byte[] buffer=new byte[81920];long total=0;int n;while((n=await input.ReadAsync(buffer.AsMemory(),token))>0){total+=n;if(total>128L*1024*1024)throw new Exception("Файл слишком большой.");await output.WriteAsync(buffer.AsMemory(0,n),token);}}using(var stream=File.OpenRead(temp))if(!string.Equals(Convert.ToHexString(await System.Security.Cryptography.SHA512.HashDataAsync(stream,token)),hash,StringComparison.OrdinalIgnoreCase))throw new Exception("Ошибка контрольной суммы.");File.Move(temp,dest);}finally{if(File.Exists(temp))File.Delete(temp);}}
 private bool closePending;
 public MainWindow()
 {
     InitializeComponent(); LptPlay.Play.Setup(SignInButton,SignInStatus); Closed+=(_,_)=>loginLifetime.Cancel();
     Closing += (_, e) => {
         if (preparation is null && modDownload is null) return;
         e.Cancel = true;
         closePending = true;
         preparation?.Cancel();
         modDownload?.Cancel();
         
     };
 }
 private void FinishPendingClose()
 {
     if (closePending && preparation is null && modDownload is null)
         Dispatcher.BeginInvoke(new Action(Close));
 }
 private async Task OpenLauncherAsync(){if(identity is null)return; try{var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"LPTOpen","WebView")); await Browser.EnsureCoreWebView2Async(env); Browser.CoreWebView2.SetVirtualHostNameToFolderMapping("lpt.local",Path.Combine(AppContext.BaseDirectory,"ui"),CoreWebView2HostResourceAccessKind.DenyCors); Browser.CoreWebView2.NavigationStarting+=(_,e)=>{if(!TrustedPage(e.Uri))e.Cancel=true;}; Browser.CoreWebView2.Settings.AreDevToolsEnabled=false; Browser.CoreWebView2.Settings.AreDefaultContextMenusEnabled=false; Browser.CoreWebView2.Settings.AreHostObjectsAllowed=false; Browser.CoreWebView2.NewWindowRequested+=(_,e)=>e.Handled=true; Browser.CoreWebView2.PermissionRequested+=(_,e)=>e.State=CoreWebView2PermissionState.Deny; Browser.CoreWebView2.DownloadStarting+=(_,e)=>e.Cancel=true; Browser.CoreWebView2.FrameNavigationStarting+=(_,e)=>e.Cancel=true; Browser.CoreWebView2.WebMessageReceived+=async (_,e)=>{if(identity is not null && TrustedPage(e.Source)) {string msg; try {msg=e.TryGetWebMessageAsString();} catch(ArgumentException){return;} if(string.IsNullOrEmpty(msg)||msg.Length>256)return; if(msg=="cancel"){preparation?.Cancel();return;} if(msg=="close"){Close();return;} if(msg=="min"){WindowState=WindowState.Minimized;return;} if(msg=="drag"){ReleaseCapture(); SendMessage(new System.Windows.Interop.WindowInteropHelper(this).Handle, 0x0112, new IntPtr(0xF012), IntPtr.Zero);return;} if(msg.StartsWith("catalog|",StringComparison.Ordinal)){await Catalog(msg);return;} if(msg.StartsWith("getmod|",StringComparison.Ordinal)){await GetMod(msg);return;} if(msg=="installed"){InstalledState();ModPost(new{kind="discordOnline",message=identity});return;} if(msg=="settings" || msg.StartsWith("folder|")){FolderCommand(msg);return;} if(msg.StartsWith("play|",StringComparison.Ordinal) || msg.StartsWith("download|",StringComparison.Ordinal)) await Play(msg);}}; var htmlPath=Path.Combine(AppContext.BaseDirectory,"ui","index.html"); var html=File.ReadAllText(htmlPath); if(!html.TrimStart().StartsWith("<!doctype html>",StringComparison.OrdinalIgnoreCase)) throw new InvalidDataException("ui/index.html is not HTML. Re-extract the project and rebuild."); Browser.Source=new Uri("https://lpt.local/index.html?scrollfix=2"); Browser.Visibility=Visibility.Visible; SignInScreen.Visibility=Visibility.Collapsed; }catch(Exception ex){Trace.TraceError(ex.ToString());SignInStatus.Text="Не удалось открыть интерфейс лаунчера. Закрой приложение и попробуй снова.";}}
 private void Status(string message, bool active, int? progress=null) { Browser.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(new {message, active, progress, cancellable=active && preparation!=null && !preparation.IsCancellationRequested})); }
 private static async Task HideWhilePlaying(Window launcher, Process game) {
   launcher.Hide();
   try {
     await game.WaitForExitAsync();
   } finally {
     launcher.Show();
     if(launcher.WindowState==WindowState.Minimized)launcher.WindowState=WindowState.Normal;
     launcher.Activate();
   }
 }
 private async Task Play(string message) {
 if(busy)return; if(modBusy){Status("Дождись окончания загрузки модов",false);return;} busy=true;
 using var cancel=new CancellationTokenSource(); preparation=cancel; var token=cancel.Token; Process? process=null;
 try {
 var parts=message.Split('|');
 if(parts.Length!=4 || (parts[0]!="play" && parts[0]!="download") || (parts[1]!="1.21.4" && parts[1]!="1.21.11") || !Regex.IsMatch(parts[2],@"\A[A-Za-z0-9_]{3,16}\z") || !int.TryParse(parts[3],out int ram) || ram<2 || ram>16) throw new Exception("Проверь ник, версию и RAM.");
 bool downloadOnly=parts[0]=="download"; string version=parts[1]; string nick=parts[2];
 Status("Проверка доступа через LPT…",true,0);
 if (!await LptPlay.Play.Access(token,false)) { Status("Доступ закрыт",false); return; }
 Status("Подготовка Minecraft…",true,0);
 string folder=Path.Combine(GameRoot,version); Directory.CreateDirectory(folder);
 await Task.Run(async ()=>{
 var path=new MinecraftPath(folder); var launcher=new MinecraftLauncher(path); using var http=new HttpClient(new PreparationHandler(token)){Timeout=TimeSpan.FromMinutes(3)};
 launcher.FileProgressChanged+=(_,e)=>Dispatcher.BeginInvoke(new Action(()=>{if(preparation==cancel&&!token.IsCancellationRequested){int? percent=e.TotalTasks>0?(int)Math.Clamp(100L*e.ProgressedTasks/e.TotalTasks,0L,100L):null;Status(percent.HasValue?$"Скачивание: {percent}%":"Загрузка файлов…",true,percent);}}));
 await launcher.InstallAsync(version,token);
 await Dispatcher.InvokeAsync(()=>{token.ThrowIfCancellationRequested();Status("Установка Fabric...",true);});
 var fabric=new FabricInstaller(http); string id=await fabric.Install(version,path); if(!SafeId(id))throw new InvalidDataException("Invalid Fabric version ID."); await launcher.InstallAsync(id,token);
 if(version=="1.21.4") {
 var mods=Path.Combine(folder,"mods"); Directory.CreateDirectory(mods);
 var api=Path.Combine(mods,"fabric-api-0.119.2+1.21.4.jar");
 await InstallApi(http,api,token);
 }
 if (version == "1.21.11") {
   var mods = Path.Combine(folder, "mods");
   Directory.CreateDirectory(mods);
   bool hasApi = false;
   foreach (var file in Directory.EnumerateFiles(mods, "*.jar")) {
     try {
       using var jar = System.IO.Compression.ZipFile.OpenRead(file);
       var metadata = jar.GetEntry("fabric.mod.json");
       if (metadata == null) continue;
       using var stream = metadata.Open();
       using var json = JsonDocument.Parse(stream);
       if (json.RootElement.TryGetProperty("id",out var modId) && modId.GetString()=="fabric-api") { hasApi=true; break; }
     } catch (InvalidDataException) {} catch (JsonException) {}
   }
   if (!hasApi) await FetchMod("P7dR8mSH",null,version,mods,new System.Collections.Generic.HashSet<string>(),token);
 } await Dispatcher.InvokeAsync(()=>{token.ThrowIfCancellationRequested();Status("Проверка установки...",true);});
 await Dispatcher.InvokeAsync(()=>{
   token.ThrowIfCancellationRequested();
   File.WriteAllText(Path.Combine(folder,".lpt-installed"),id);
   if(downloadOnly)preparation=null;
 });
 if(downloadOnly)return;
 var session=MSession.CreateOfflineSession(nick);
 process=await launcher.BuildProcessAsync(id,new MLaunchOption{MaximumRamMb=ram*1024,Session=session},token);
 if (!await Dispatcher.InvokeAsync(() => LptPlay.Play.Access(token,true)).Task.Unwrap()) throw new OperationCanceledException(token);
 await Dispatcher.InvokeAsync(()=>{
 token.ThrowIfCancellationRequested();
 LptPlay.Play.Prepare(process);
 if(!process.Start())throw new Exception("Не удалось запустить Minecraft.");
 LptPlay.Play.Started(process);
 Status("Ожидание окна Minecraft…",true);
 });
 try {
   while(true){
     token.ThrowIfCancellationRequested();
     process.Refresh();
     if(process.HasExited)throw new Exception($"Minecraft закрылся до появления окна. Лог: {folder}\\logs\\latest.log");
     if(process.MainWindowHandle!=IntPtr.Zero)break;
     await Task.Delay(200,token);
   }
   await Dispatcher.InvokeAsync(()=>{
     token.ThrowIfCancellationRequested();
     preparation=null;
   });
 } catch(OperationCanceledException) when(token.IsCancellationRequested){
   try { if(!process.HasExited)process.Kill(entireProcessTree:true); }
   catch(InvalidOperationException) when(process.HasExited){}
   await process.WaitForExitAsync();
   throw;
 }
 });
 if(!downloadOnly && process!=null) {
   await HideWhilePlaying(this,process);
   if(process.ExitCode!=0)throw new Exception($"Minecraft завершился с кодом {process.ExitCode}. Лог: {folder}\\logs\\latest.log");
 }
 InstalledState(); Status(downloadOnly?$"Fabric {version} установлен":"Minecraft закрыт",false);
 }catch(Exception) when(token.IsCancellationRequested){InstalledState();Status("Отменено",false);}
 catch(Exception ex){InstalledState();Status("Ошибка запуска",false);MessageBox.Show(this,ex.Message,"LPT Client");}finally{process?.Dispose();preparation=null;busy=false;FinishPendingClose();}
 }
}

