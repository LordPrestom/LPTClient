using System.IO;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

namespace LptPlay;
public static partial class Play {
 static Button? signIn;
 static bool automatic;
 static string expiredKey="";
 static readonly Dictionary<TextBlock,string> originalText=new();
 static void ConfigureSignIn(Button b, TextBlock t){
   signIn=b;label=t;
   if(!File.Exists(PathName)){ShowLogin();return;}
   b.Visibility=Visibility.Hidden;
   t.Text="Проверяем привязку аккаунта…";
   BeginWheel();
   b.Loaded+=RestoreOnce;
 }
 static void RestoreOnce(object sender,RoutedEventArgs e){
   var b=(Button)sender;
   b.Loaded-=RestoreOnce;
   // Reuse the normal account grant path, including the server's access checks.
   if(ReadSession().Length!=64){ShowLogin();return;}
   automatic=true;
   try{b.RaiseEvent(new RoutedEventArgs(Button.ClickEvent,b));}
   finally{automatic=false;}
 }
 static void Heading(string? title){
   if(signIn==null)return;
   if(originalText.Count==0){
     DependencyObject? node=signIn;
     while(node!=null && node is not Window){
       if(node is Panel panel){
         foreach(var child in panel.Children.OfType<TextBlock>())
           if(child!=label && (child.Text.Contains("Вход в лаунчер")||child.Text.Contains("Войди в свой аккаунт")))
             originalText.TryAdd(child,child.Text);
       }
       node=VisualTreeHelper.GetParent(node);
     }
   }
   foreach(var item in originalText)
     item.Key.Text=title==null?item.Value:item.Value.Contains("Вход в лаунчер")?title:"";
 }
 static void ShowLogin(){
   ClearWheel();
   Heading(null);
   if(signIn!=null){signIn.Content="Войти через сайт LPT";signIn.Visibility=Visibility.Visible;}
   if(label!=null)label.Text="Подтверди вход на lptclient.online";
 }
 static void Checking(){
   BeginWheel();
   Heading("Проверяем аккаунт");
   if(label!=null)label.Text="Подключаемся к LPT…";
   if(signIn!=null)signIn.Visibility=Visibility.Hidden;
 }
 static void Retry(){
   ClearWheel();
   Heading("Проверка аккаунта");
   if(signIn!=null){signIn.Content="Повторить проверку";signIn.Visibility=Visibility.Visible;}
 }
 static string ReadSession(){
   try{
     var key=Encoding.ASCII.GetString(ProtectedData.Unprotect(File.ReadAllBytes(PathName),null,DataProtectionScope.CurrentUser));
     return key.Length==64&&key.All(char.IsAsciiHexDigit)&&key!=expiredKey?key:"";
   }catch(Exception ex) when(ex is IOException or UnauthorizedAccessException or CryptographicException){return "";}
 }
 static void SaveSession(string key){
   string temp=PathName+"."+Guid.NewGuid().ToString("N")+".tmp";
   try{
     Directory.CreateDirectory(Path.GetDirectoryName(PathName)!);
     var data=ProtectedData.Protect(Encoding.ASCII.GetBytes(key),null,DataProtectionScope.CurrentUser);
     File.WriteAllBytes(temp,data);
     File.Move(temp,PathName,true);
     expiredKey="";
   }catch(Exception ex) when(ex is IOException or UnauthorizedAccessException or CryptographicException){
     Notice("Вход выполнен, но сохранить привязку не удалось. Проверь доступ к папке LPTClient в LocalAppData.");
   }finally{try{File.Delete(temp);}catch(IOException){}catch(UnauthorizedAccessException){}}
 }
 static async Task<JsonElement> CheckSession(string key,CancellationToken stop){
   try{
     var result=await Call("check",key,"",stop);
     if(Status(result)=="ok" && (string.IsNullOrWhiteSpace(result.GetProperty("login").GetString())||
        result.GetProperty("owner").ValueKind is not (JsonValueKind.True or JsonValueKind.False)))throw new JsonException();
     return result;
   }catch(Exception ex) when(ex is HttpRequestException or OperationCanceledException or JsonException or KeyNotFoundException or InvalidOperationException or IOException){
     Retry();
     stop.ThrowIfCancellationRequested();
     throw new InvalidOperationException("Сайт LPT не ответил. Проверь интернет и повтори проверку.",ex);
   }
 }
}
