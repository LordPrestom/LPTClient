using System.Diagnostics;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

namespace LptPlay;
public static partial class Play {
 static LoginWheel? wheel;
 static UIElement? card;
 static void BeginWheel(){
   if(wheel!=null||signIn==null)return;
   DependencyObject child=signIn;
   while(VisualTreeHelper.GetParent(child) is DependencyObject parent){
     if(parent is Grid {Name:"SignInScreen"} grid && child is UIElement elem){
       card=elem;
       card.SetCurrentValue(UIElement.OpacityProperty,0d);
       card.SetCurrentValue(UIElement.IsHitTestVisibleProperty,false);
       wheel=new LoginWheel{IsHitTestVisible=false,ClipToBounds=true};
       Grid.SetRowSpan(wheel,Math.Max(1,grid.RowDefinitions.Count));
       Grid.SetColumnSpan(wheel,Math.Max(1,grid.ColumnDefinitions.Count));
       Panel.SetZIndex(wheel,100);
       grid.Children.Add(wheel);
       return;
     }
     child=parent;
   }
 }
 static void ClearWheel(bool restore=true){
   if(wheel?.Parent is Grid g)g.Children.Remove(wheel);
   wheel=null;
   if(restore && card!=null){
     card.SetCurrentValue(UIElement.OpacityProperty,1d);
     card.SetCurrentValue(UIElement.IsHitTestVisibleProperty,true);
     card=null;
   }
 }
 static async Task FinishWheel(CancellationToken token){
   BeginWheel();
   if(wheel is not {} w)return;
   try{
     await w.Break(token);
     ClearWheel(false);
   }catch(OperationCanceledException){Retry();throw;}
 }
}
internal sealed class LoginWheel:FrameworkElement {
 readonly Stopwatch timer=new();
 double fracture=-1;
 public LoginWheel(){
   Loaded+=(_,_)=>{timer.Start();CompositionTarget.Rendering+=Tick;};
   Unloaded+=(_,_)=>{CompositionTarget.Rendering-=Tick;timer.Stop();};
 }
 void Tick(object? sender,EventArgs e){if(IsVisible)InvalidateVisual();}
 internal async Task Break(CancellationToken token){
   var wait=590-(int)timer.ElapsedMilliseconds;
   if(wait>0)await Task.Delay(wait,token);
   fracture=timer.Elapsed.TotalSeconds;
   await Task.Delay(740,token);
 }
 protected override void OnRender(DrawingContext dc){
   double now=timer.Elapsed.TotalSeconds;
   Paint(dc,ActualWidth,ActualHeight,fracture<0?now:fracture,fracture<0?-1:now-fracture);
 }
 static Brush ColorBrush(byte a,byte r,byte g,byte b){
   var brush=new SolidColorBrush(Color.FromArgb(a,r,g,b));brush.Freeze();return brush;
 }
 static readonly Brush mint=ColorBrush(255,151,255,211);
 static readonly Brush glow=ColorBrush(28,43,255,168);
 static readonly Brush[] trail=Enumerable.Range(0,16).Select(i=>ColorBrush((byte)(76+179*i*i/225),(byte)(25+9*i),(byte)(194+4*i),(byte)(139+5*i))).ToArray();
 static readonly Brush halo=Halo();
 static Brush Halo(){
   var b=new RadialGradientBrush(Color.FromArgb(44,41,245,161),Color.FromArgb(0,41,245,161));b.Freeze();return b;
 }
 internal static void Paint(DrawingContext dc,double width,double height,double spin,double fall){
   double x=width/2,y=height/2,t=Math.Max(0,fall);
   if(t>=.74)return;
   dc.PushOpacity(Math.Max(0,1-t*4));
   dc.DrawEllipse(halo,null,new Point(x,y),137,137);
   dc.Pop();
   double drop=(height*.5+400)*t*t/.53;
   for(int i=0;i<16;i++){
     double a=spin*7.5+i*Math.PI/8,c=Math.Cos(a),s=Math.Sin(a);
     double r=47+(75+i*41%120)*t;
     double px=x+r*c-203*t*s,py=y+r*s+203*t*c+drop-94*t;
     dc.PushTransform(new TranslateTransform(px,py));
     dc.PushTransform(new RotateTransform(a*180/Math.PI+90+t*(i%2==0?413:-332)));
     double h=4+i*.23;
     dc.DrawRoundedRectangle(glow,null,new Rect(-11,-h/2-4,22,h+8),6,6);
     dc.DrawRoundedRectangle(trail[i],null,new Rect(-7,-h/2,14,h),2.3,2.3);
     dc.Pop();dc.Pop();
   }
   for(int i=0;i<2;i++){
     dc.PushTransform(new TranslateTransform(x+(i==0?-10-100*t:5+85*t),y+(i==0?-1-121*t:10-45*t)+drop));
     dc.PushTransform(new RotateTransform((i==0?-290:370)*t));
     dc.DrawRoundedRectangle(mint,null,i==0?new Rect(-4,-15,8,30):new Rect(-11,-4,22,8),1,1);
     dc.Pop();dc.Pop();
   }
 }
}
