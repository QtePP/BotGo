#ifndef ReleaseVersion
  #error Use build.py with an approved account-uat manifest
#endif
#if TargetArch == "arm64"
  #define AllowedArch "arm64"
#elif TargetArch == "x64"
  #if Ver >= EncodeVer(6, 3, 0)
    #define AllowedArch "x64os"
  #else
    #define AllowedArch "x64"
  #endif
#else
  #error Unsupported BotGo target
#endif
#define AppKey "PaymentGo.UAT.Inno.v1"
#define InstallDir "{localappdata}\PaymentGo-UAT"

[Setup]
AppId={#AppKey}
AppName=BotGo UAT
AppVersion={#ReleaseVersion}
AppVerName=BotGo UAT {#ReleaseVersion} ({#TargetArch})
MinVersion=10.0.17763
ArchitecturesAllowed={#AllowedArch}
ArchitecturesInstallIn64BitMode={#AllowedArch}
DefaultDirName={#InstallDir}
DisableDirPage=yes
UsePreviousAppDir=no
PrivilegesRequired=lowest
SetupMutex=Local\PaymentGo.UAT.Inno.Setup.v1
OutputBaseFilename=BotGo-UAT-Setup
SetupIconFile=BotGo.ico
UseSetupLdr=yes
DiskSpanning=no
Compression=lzma2
SolidCompression=yes
ChangesAssociations=yes
CloseApplications=no
RestartApplications=no
UninstallDisplayIcon={app}\PaymentGo.exe

[Files]
#error Missing verified files. Use build.py.

[Icons]
Name: "{userprograms}\BotGo UAT"; Filename: "{app}\PaymentGo.exe"; WorkingDir: "{app}"; BeforeInstall: ValidateShortcut

[Run]
Filename: "{app}\PaymentGo.exe"; WorkingDir: "{app}"; Flags: postinstall nowait skipifsilent unchecked

[Code]
const
  Scheme = 'Software\Classes\paymentgo-uat';
  Pending = 'Software\Classes\{#AppKey}.pending';
  CommandKey = '\shell\open\command';
  Choice = 'Software\Microsoft\Windows\Shell\Associations\UrlAssociations\paymentgo-uat\UserChoice';
  Programs = 'Software\Microsoft\Windows\CurrentVersion\Uninstall\';
  EdgeKey = 'Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}';
  Conflict = 'paymentgo-uat 已被占用或无法安全注册。请先核对已有协议处理程序。';
  Previous = '检测到已有安装、目录或快捷方式。请先核对来源。如需重装，请用原安装器卸载旧版并保留用户数据。';
  InvalidLocation = '仅支持安装到当前用户的本机 PaymentGo-UAT 目录。';
  Busy = '另一项 BotGo UAT 安装或卸载任务正在运行，请稍后重试。';
var
  Published, Completed: Boolean;
  LockHandle: THandle;

function NewMutex(Security: THandle; InitialOwner: Longint; Name: String): THandle;
  external 'CreateMutexW@kernel32.dll stdcall';
function WaitForLock(Handle: THandle; Timeout: LongWord): LongWord;
  external 'WaitForSingleObject@kernel32.dll stdcall';
function ReleaseLock(Handle: THandle): Longint;
  external 'ReleaseMutex@kernel32.dll stdcall';
function CloseLock(Handle: THandle): Longint;
  external 'CloseHandle@kernel32.dll stdcall';
function OpenCurrentUser(Access: LongWord; var Key: THandle): Longint;
  external 'RegOpenCurrentUser@advapi32.dll stdcall';
function RenameKey(Key: THandle; Subkey, NewName: String): Longint;
  external 'RegRenameKey@advapi32.dll stdcall';
function CloseKey(Key: THandle): Longint;
  external 'RegCloseKey@advapi32.dll stdcall';
function Attributes(Name: String): LongWord;
  external 'GetFileAttributesW@kernel32.dll stdcall';
function DriveType(Root: String): LongWord;
  external 'GetDriveTypeW@kernel32.dll stdcall';

function AcquireInstallerLock: Boolean;
var
  Status: LongWord;
begin
  Result := LockHandle <> 0;
  if Result then Exit;
  LockHandle := NewMutex(0, 0, 'Local\PaymentGo-UAT-Install-Interop');
  if LockHandle = 0 then Exit;
  Status := WaitForLock(LockHandle, 0);
  Result := (Status = 0) or (Status = $80);
  if not Result then begin
    CloseLock(LockHandle);
    LockHandle := 0;
  end;
end;

procedure ReleaseInstallerLock;
begin
  if LockHandle = 0 then Exit;
  ReleaseLock(LockHandle);
  CloseLock(LockHandle);
  LockHandle := 0;
end;

function Missing(Name: String): Boolean;
var
  Error: LongWord;
begin
  Result := False;
  if Attributes(Name) <> $FFFFFFFF then Exit;
  Error := DLLGetLastError;
  Result := (Error = 2) or (Error = 3);
end;

function LocalFolder(Path: String): Boolean;
var
  Flags: LongWord;
  Parent: String;
begin
  Result := False;
  if (Copy(Path, 2, 2) <> ':\') or (DriveType(Copy(Path, 1, 3)) <> 3) then Exit;
  while Length(Path) > 3 do begin
    Flags := Attributes(Path);
    if (Flags = $FFFFFFFF) or ((Flags and $410) <> $10) then Exit;
    Parent := ExtractFileDir(Path);
    if Length(Parent) >= Length(Path) then Exit;
    Path := Parent;
  end;
  Result := True;
end;

function Command: String;
begin
  Result := ExpandConstant('"{#InstallDir}\PaymentGo.exe" --auth-callback "%1"');
end;

function Matches(Key, Name, Expected: String): Boolean;
var
  Actual: String;
begin
  Result := RegQueryStringValue(HKCU, Key, Name, Actual) and (Actual = Expected);
end;

function Counts(Key: String; Values, Children: Integer): Boolean;
var
  Names, ChildrenNames: TArrayOfString;
begin
  Result := RegGetValueNames(HKCU, Key, Names) and (GetArrayLength(Names) = Values) and
    RegGetSubkeyNames(HKCU, Key, ChildrenNames) and (GetArrayLength(ChildrenNames) = Children);
end;

function Owns(Key: String): Boolean;
begin
  Result := Matches(Key, 'PaymentGoOwner', '{#AppKey}') and
    Matches(Key, '', 'URL:BotGo UAT') and Matches(Key, 'URL Protocol', '') and
    Matches(Key + CommandKey, '', Command) and Counts(Key, 3, 1) and
    Counts(Key + '\shell', 0, 1) and Counts(Key + '\shell\open', 0, 1) and
    Counts(Key + CommandKey, 1, 0);
end;

procedure RemoveOwned(Key: String);
begin
  if not Owns(Key) then Exit;
  RegDeleteValue(HKCU, Key + CommandKey, '');
  RegDeleteKeyIfEmpty(HKCU, Key + CommandKey);
  RegDeleteKeyIfEmpty(HKCU, Key + '\shell\open');
  RegDeleteKeyIfEmpty(HKCU, Key + '\shell');
  RegDeleteValue(HKCU, Key, 'URL Protocol');
  RegDeleteValue(HKCU, Key, '');
  RegDeleteValue(HKCU, Key, 'PaymentGoOwner');
  RegDeleteKeyIfEmpty(HKCU, Key);
end;

function Registered(Key: String): Boolean;
begin
  Result := RegKeyExists(HKCU32, Key) or RegKeyExists(HKCU64, Key) or
    RegKeyExists(HKLM32, Key) or RegKeyExists(HKLM64, Key);
end;

function OtherAssociation: Boolean;
begin
  Result := RegKeyExists(HKLM32, Scheme) or RegKeyExists(HKLM64, Scheme) or
    RegKeyExists(HKCU, Choice) or RegKeyExists(HKCU, Choice + 'Latest');
end;

function ProtocolBusy: Boolean;
begin
  Result := OtherAssociation or RegKeyExists(HKCR, 'paymentgo-uat') or
    RegKeyExists(HKCU32, Scheme) or RegKeyExists(HKCU64, Scheme);
end;

function ShortcutsAvailable: Boolean;
begin
  Result := Missing(ExpandConstant('{userprograms}\BotGo UAT.lnk')) and
            Missing(ExpandConstant('{userprograms}\PaymentGo UAT.lnk'));
end;

procedure ValidateShortcut;
begin
  if not ShortcutsAvailable then RaiseException(Previous);
end;

procedure PublishProtocol;
var
  UserKey: THandle;
begin
  ValidateShortcut;
  if Registered(Programs + 'PaymentGo-UAT') then RaiseException(Previous);
  if ProtocolBusy or Registered(Pending) then RaiseException(Conflict);
  if OpenCurrentUser($2001F, UserKey) <> 0 then RaiseException(Conflict);
  try
    if not RegWriteStringValue(HKCU, Pending, 'PaymentGoOwner', '{#AppKey}') or
       not RegWriteStringValue(HKCU, Pending, '', 'URL:BotGo UAT') or
       not RegWriteStringValue(HKCU, Pending, 'URL Protocol', '') or
       not RegWriteStringValue(HKCU, Pending + CommandKey, '', Command) or
       not Owns(Pending) or ProtocolBusy then RaiseException(Conflict);
    { A same-name key created since the initial check makes this rename fail. }
    if RenameKey(UserKey, Pending, 'paymentgo-uat') <> 0 then RaiseException(Conflict);
    Published := True;
    if not Owns(Scheme) or OtherAssociation then RaiseException(Conflict);
  finally
    CloseKey(UserKey);
    if not Published then RemoveOwned(Pending);
  end;
end;

function HasWebView: Boolean;
var
  V: String;
begin
  Result := False;
  if RegQueryStringValue(HKCU, EdgeKey, 'pv', V) then
    Result := StrToIntDef(Copy(V, 1, Pos('.', V) - 1), 0) > 0;
  if not Result then
    if RegQueryStringValue(HKLM32, EdgeKey, 'pv', V) then
      Result := StrToIntDef(Copy(V, 1, Pos('.', V) - 1), 0) > 0;
end;

function InitializeSetup: Boolean;
var
  I: Integer;
begin
  Result := False;
  for I := 1 to ParamCount do
    if Copy(ParamStr(I), 1, 2) = '--' then begin
      SuppressibleMsgBox('此为 Inno 安装包，不支持原生安装器的参数。未执行安装。', mbError, MB_OK, IDOK);
      Exit;
    end;
  Result := True;
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  ReleaseNumber: Cardinal;
begin
  Result := '';
  if not AcquireInstallerLock then
    Result := Busy
  else if (CompareText(ExpandConstant('{app}'), ExpandConstant('{#InstallDir}')) <> 0) or
     (Pos('%', ExpandConstant('{app}')) <> 0) or
     not LocalFolder(ExpandConstant('{localappdata}')) or not LocalFolder(ExpandConstant('{userprograms}')) then
    Result := InvalidLocation
  else if not Missing(ExpandConstant('{app}')) or
          not ShortcutsAvailable or
          Registered(Programs + 'PaymentGo-UAT') or Registered(Programs + '{#AppKey}_is1') then
    Result := Previous
  else if ProtocolBusy or Registered(Pending) then
    Result := Conflict
  else begin
    if not RegQueryDWordValue(HKLM32, 'SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full',
      'Release', ReleaseNumber) or (ReleaseNumber < 528040) then
      Result := '需要 .NET Framework 4.8 或更高版本。' + #13#10;
    if not HasWebView then Result := Result + '需要 Microsoft Edge WebView2 Evergreen Runtime。';
  end;
  if Result <> '' then ReleaseInstallerLock;
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if CurStep = ssPostInstall then Completed := True;
end;

procedure DeinitializeSetup;
begin
  if Published and not Completed then RemoveOwned(Scheme);
  ReleaseInstallerLock;
end;

function InitializeUninstall: Boolean;
begin
  Result := AcquireInstallerLock;
  if not Result then SuppressibleMsgBox(Busy, mbError, MB_OK, IDOK);
end;

procedure DeinitializeUninstall;
begin
  ReleaseInstallerLock;
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usPostUninstall then RemoveOwned(Scheme);
end;
