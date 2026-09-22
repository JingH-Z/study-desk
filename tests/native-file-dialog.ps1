param([Parameter(Mandatory=$true)][string]$Title, [string]$FilePath, [switch]$Cancel)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$deadline = [DateTime]::UtcNow.AddSeconds(20)
$dialog = $null
while (!$dialog -and [DateTime]::UtcNow -lt $deadline) {
  $dialog = [System.Windows.Automation.AutomationElement]::RootElement.FindFirst([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty, $Title))
  if (!$dialog) { Start-Sleep -Milliseconds 150 }
}
if (!$dialog) { throw "Native file dialog was not found: $Title" }
Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public class NativePicker {
 public delegate bool Callback(IntPtr h, IntPtr p);
 [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr h, Callback c, IntPtr p);
 [DllImport("user32.dll")] public static extern int GetDlgCtrlID(IntPtr h);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr h,StringBuilder b,int n);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern IntPtr SendMessage(IntPtr h,uint m,IntPtr w,string l);
 public static IntPtr Find(IntPtr root,int id,string type){
  IntPtr result=IntPtr.Zero;
  EnumChildWindows(root,(h,p)=>{var b=new StringBuilder(256);GetClassName(h,b,256);if(GetDlgCtrlID(h)==id&&b.ToString()==type)result=h;return true;},IntPtr.Zero);
  return result;
 }
}
"@
Start-Sleep -Milliseconds 500
$handle = [IntPtr]$dialog.Current.NativeWindowHandle
if ($Cancel) { $button=[NativePicker]::Find($handle,2,'Button') }
else {
 $edit=[NativePicker]::Find($handle,1148,'Edit')
 if ($edit -eq [IntPtr]::Zero) { throw 'Native filename edit not found' }
 [NativePicker]::SendMessage($edit,0x000C,[IntPtr]::Zero,$FilePath) | Out-Null
 $button=[NativePicker]::Find($handle,1,'Button')
}
if ($button -eq [IntPtr]::Zero) { throw 'Native dialog button not found' }
[NativePicker]::SendMessage($button,0x00F5,[IntPtr]::Zero,$null) | Out-Null
