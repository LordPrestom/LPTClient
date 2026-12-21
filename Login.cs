using System;
using System.Diagnostics;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

namespace LPT;

public partial class MainWindow
{
    private bool loginBusy;
    private string? identity;

    private void MinimizeLauncher(object sender, System.Windows.RoutedEventArgs e) => WindowState = System.Windows.WindowState.Minimized;
    private void DragLauncher(object sender, System.Windows.Input.MouseButtonEventArgs e)
    {
        if (e.LeftButton == System.Windows.Input.MouseButtonState.Pressed) DragMove();
    }
    private void CloseSignIn(object sender, System.Windows.RoutedEventArgs e) => Close();
    private readonly CancellationTokenSource loginLifetime = new();
    private async void StartSignIn(object sender, System.Windows.RoutedEventArgs e)
    {
        if(loginBusy)return;
        loginBusy=true;
        SignInButton.IsEnabled=false;
        try {
            SignInStatus.Text="Подтверди вход на сайте LPT в открывшемся браузере.";
            using var timeout=CancellationTokenSource.CreateLinkedTokenSource(loginLifetime.Token);
            timeout.CancelAfter(TimeSpan.FromMinutes(5));
            identity=await LptPlay.Play.Login(timeout.Token);
            if(identity is not null){
                if(Browser.CoreWebView2 is null) await OpenLauncherAsync();
                else {
                    Browser.Visibility=System.Windows.Visibility.Visible;SignInScreen.Visibility=System.Windows.Visibility.Collapsed;
                    ModPost(new {kind="discordOnline",message=identity});
                    
                }
            }
        } catch (OperationCanceledException) { SignInStatus.Text="Время ожидания истекло. Открой вход снова."; }
        catch (InvalidOperationException ex) { SignInStatus.Text=ex.Message; }
        catch (Exception) { SignInStatus.Text="Не удалось войти. Проверь соединение и попробуй снова."; }
        finally { loginBusy=false; SignInButton.IsEnabled=true; }
    }
}
