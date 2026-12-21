using System.Diagnostics;
using System.IO;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;

namespace LptPlay;
public static partial class Play {
 const string Site="https://lptclient.online/";
 static readonly HttpClient Http=new(new HttpClientHandler{AllowAutoRedirect=false,UseCookies=false}){Timeout=TimeSpan.FromSeconds(9)};
 static readonly string PathName=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"LPTOpen","session.bin");
 static string secret="", epoch="";
 static TextBlock? label;

 public static void Setup(Button b, TextBlock t){

   ConfigureSignIn(b,t);
 }
 public static void Prepare(Process game){
   game.StartInfo.Environment["LPT_BADGE"]=Convert.ToHexStringLower(RandomNumberGenerator.GetBytes(32));
 }
 static async Task<JsonElement> Call(string op,string token,string id,CancellationToken stop,string badge=""){
   using var form=new FormUrlEncodedContent(new Dictionary<string,string>{{"op",op},{"token",token},{"epoch",id},{"badge",badge},{"version","0.1.0"}});
   using var r=await Http.PostAsync(Site+"play-control.php",form,stop).ConfigureAwait(false);
   if((int)r.StatusCode==401&&r.Content.Headers.ContentType?.MediaType=="application/json")return JsonSerializer.SerializeToElement(new{status="expired"});
   r.EnsureSuccessStatusCode();
   return JsonSerializer.Deserialize<JsonElement>(await r.Content.ReadAsStringAsync(stop).ConfigureAwait(false));
 }
 static string Status(JsonElement r)=>r.GetProperty("status").GetString()??"";
 static void Notice(string s)=>Application.Current.Dispatcher.InvokeAsync(()=>MessageBox.Show(s,"LPT Client"));
 public static async Task<string> Login(CancellationToken stop){
   bool restoring=automatic;
   string key=ReadSession();
   if(restoring&&key.Length!=64){
     ShowLogin();
     throw new InvalidOperationException("Войди через сайт LPT.");
   }
   if(key.Length==64)Checking();
   bool opened=false;
   while(true){
     stop.ThrowIfCancellationRequested();
     if(key.Length!=64){
       key=Convert.ToHexStringLower(RandomNumberGenerator.GetBytes(32));
       var challenge=Convert.ToHexStringLower(SHA256.HashData(Encoding.ASCII.GetBytes(key)));
       if(label!=null)label.Text="Сверь код на сайте: "+challenge[..8].ToUpperInvariant();
       Process.Start(new ProcessStartInfo(Site+"play.html#"+challenge){UseShellExecute=true});
       opened=true;
     }
     var result=await CheckSession(key,stop);
     var status=Status(result);
     if(status=="blocked"){Retry();throw new InvalidOperationException("Запуск игры заблокирован владельцем LPT.");}
     if(status=="ok"){
       await FinishWheel(stop);
       secret=key;
       
       if(opened)SaveSession(key);
       return result.GetProperty("login").GetString()!;
     }
     if(status!="expired"){Retry();throw new InvalidOperationException("Не удалось проверить аккаунт. Повтори проверку.");}
     if(!opened){
       expiredKey=key;
       ShowLogin();
       throw new InvalidOperationException("Срок входа истёк. Подтверди вход на сайте.");
     }
     await Task.Delay(3000,stop);
   }
 }
 public static async Task<bool> Access(CancellationToken stop,bool begin){
   if(secret.Length!=64)return false;
   try{
    var r=await Call(begin?"begin":"check",secret,"",stop);
    switch(Status(r)){
     case "ok":if(begin)epoch=r.GetProperty("epoch").GetString()!;return true;
     case "blocked":Notice("Запуск игры заблокирован владельцем LPT.");break;
     case "busy":Notice("На этом аккаунте уже открыта игра. После закрытия подожди до 35 секунд.");break;
     default:Notice("Перезапусти LPT Client и подтверди вход.");break;
    }
   }catch(Exception) when(!stop.IsCancellationRequested){Notice("Не удалось проверить доступ к игре. Проверь подключение к сайту.");}
   return false;
 }
 public static void Started(Process game){
   string id=epoch,token=secret;
   _=Task.Run(()=>Watch(game,id,token));
 }
 static async Task Watch(Process game,string id,string token){
   var badge=Convert.ToHexStringLower(SHA256.HashData(Encoding.ASCII.GetBytes(game.StartInfo.Environment["LPT_BADGE"]!)));
   try{
    var last=Stopwatch.StartNew();
    var exited=game.WaitForExitAsync();while(!game.HasExited){
     string reason="";
     try{
       string s=Status(await Call("beat",token,id,default,badge));
       if(s=="ok")last.Restart();
       else reason=s switch{"kick"=>"Овнер завершил эту игровую сессию.","blocked"=>"Овнер заблокировал запуск игры.",_=>"Сессия LPT завершена."};
     }catch{if(last.Elapsed.TotalSeconds>=90)reason="Потеряна связь с LPT более чем на 90 секунд.";}
     if(reason!=""&&!game.HasExited){
       Notice(reason+" Minecraft закроется. Сохрани мир.");
       await Task.Delay(5000);
       if(!game.HasExited){game.Refresh();game.CloseMainWindow();}
       await Task.Delay(12000);
       while(!game.HasExited){game.Refresh();game.CloseMainWindow();await Task.WhenAny(exited,Task.Delay(5000));}
       break;
     }
     await Task.WhenAny(exited,Task.Delay(10000));
    }
   }catch(InvalidOperationException){}
   finally{try{await Call("end",token,id,default);}catch{}}
 }
}
