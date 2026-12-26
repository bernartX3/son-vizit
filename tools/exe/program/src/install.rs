// Kurulum. Oyunun dosyaları exe'nin sonuna eklenmiş zip'tedir; ilk açılışta
// %LOCALAPPDATA%\SonVizit altına açılır. Yönetici izni gerekmez.

use std::env;
use std::fs::{self, File};
use std::io::{self, BufReader, Read, Write};
use std::os::windows::process::CommandExt;
use std::path::{Component, Path, PathBuf};
use std::process::Command;
use std::sync::LazyLock;
use std::thread::sleep;
use std::time::Duration;

use windows::Win32::Foundation::{ERROR_FILE_NOT_FOUND, HANDLE};
use windows::Win32::System::Com::{
    CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED, CoCreateInstance, CoInitializeEx, CoTaskMemFree, IPersistFile,
};
use windows::Win32::System::Registry::{HKEY_CURRENT_USER, REG_DWORD, REG_SZ, RegDeleteKeyW, RegSetKeyValueW};
use windows::Win32::System::Threading::CREATE_NO_WINDOW;
use windows::Win32::UI::Shell::{
    FOLDERID_Desktop, FOLDERID_LocalAppData, FOLDERID_Programs, IShellLinkW, KNOWN_FOLDER_FLAG, SHGetKnownFolderPath, ShellLink,
};
use windows::core::{GUID, Interface, PCWSTR, w};

use crate::sys::{self, Wide};
use crate::{Result, dil, log};

const UNINSTALL_KEY: PCWSTR = w!(r"Software\Microsoft\Windows\CurrentVersion\Uninstall\SonVizit");

/// Deneme için başka klasöre kurulabilir; o zaman kısayol ve kayıt bırakmaz.
static TRIAL: LazyLock<Option<PathBuf>> = LazyLock::new(|| env::var_os("SONVIZIT_KLASOR").map(PathBuf::from));

pub fn home() -> PathBuf {
    TRIAL.clone().unwrap_or_else(|| known(&FOLDERID_LocalAppData).join("SonVizit"))
}

pub fn is_trial() -> bool {
    TRIAL.is_some()
}

/// Ayarların ve izinlerin saklandığı WebView2 klasörü.
pub fn profile() -> PathBuf {
    home().join("ekran")
}

pub fn lock_name() -> String {
    format!("SonVizit-{}", home().display().to_string().to_lowercase().replace('\\', "-"))
}

fn installed_exe() -> PathBuf {
    home().join("SonVizit.exe")
}

/// Oyunun klasörünü döndürür; bu sürüm kurulu değilse önce kurar.
pub fn install(starting: impl FnOnce(), mut progress: impl FnMut(f32)) -> Result<PathBuf> {
    let me = env::current_exe()?;
    let mut pack = zip::ZipArchive::new(BufReader::new(File::open(&me)?)).map_err(|_| dil::t("Dosya eksik inmiş. Yeniden indir."))?;
    let mut version = String::new();
    pack.by_name("surum.txt")?.read_to_string(&mut version)?;
    let version = version.trim();
    let folder = home().join(format!("surum-{version}"));
    if folder.is_dir() {
        return Ok(folder);
    }

    starting();
    let half = folder.with_extension("yarim"); // yarıda kesilen kurulum tamam sanılmasın
    if half.exists() {
        fs::remove_dir_all(&half)?;
    }
    let mut sizes = 0;
    for i in 0..pack.len() {
        sizes += pack.by_index_raw(i)?.size();
    }
    let (mut done, mut buffer) = (0, vec![0; 1 << 17]);
    for i in 0..pack.len() {
        let mut entry = pack.by_index(i)?;
        let relative = PathBuf::from(entry.name()?.replace('/', "\\"));
        if entry.is_dir() || !relative.components().all(|c| matches!(c, Component::Normal(_))) {
            continue;
        }
        let path = half.join(relative);
        fs::create_dir_all(path.parent().ok_or("Paket bozuk.")?)?;
        let mut file = File::create(path)?;
        loop {
            let n = entry.read(&mut buffer)?;
            if n == 0 {
                break;
            }
            file.write_all(&buffer[..n])?;
            done += n as u64;
            progress(done as f32 / sizes as f32);
        }
    }
    move_when_free(&half, &folder)?;

    for old in versions() {
        if old != folder {
            let _ = fs::remove_dir_all(old);
        }
    }
    bring_settings();
    if !same_file(&me, &installed_exe()) {
        fs::copy(&me, installed_exe())?;
    }
    if !is_trial() {
        register(version)?;
    }
    Ok(folder)
}

fn versions() -> Vec<PathBuf> {
    let Ok(entries) = fs::read_dir(home()) else { return Vec::new() };
    entries
        .flatten()
        .filter(|e| e.file_name().to_string_lossy().starts_with("surum-"))
        .map(|e| e.path())
        .collect()
}

/// Virüs tarayıcı yeni yazılan dosyaları kısa süre tutabilir.
fn move_when_free(from: &Path, to: &Path) -> io::Result<()> {
    for _ in 0..40 {
        if fs::rename(from, to).is_ok() {
            return Ok(());
        }
        sleep(Duration::from_millis(250));
    }
    fs::rename(from, to)
}

fn same_file(a: &Path, b: &Path) -> bool {
    matches!((a.canonicalize(), b.canonicalize()), (Ok(a), Ok(b)) if a == b)
}

/// Önceki sürüm oyunu Edge penceresinde açıyordu; oyuncunun adı ve ayarları oradaydı.
fn bring_settings() {
    let old = home().join("pencere");
    let saved = old.join(r"Default\Local Storage\leveldb");
    let target = profile().join(r"EBWebView\Default\Local Storage\leveldb");
    if saved.is_dir() && !profile().exists() {
        let copied = fs::create_dir_all(&target).and_then(|()| {
            for file in fs::read_dir(&saved)?.flatten().filter(|f| f.file_name() != "LOCK") {
                fs::copy(file.path(), target.join(file.file_name()))?;
            }
            Ok(())
        });
        if let Err(error) = copied {
            log::write(&format!("Eski ayarlar alınamadı: {error}"));
        }
    }
    let _ = fs::remove_dir_all(old);
}

// ---------- Windows kayıtları ----------

fn known(id: &GUID) -> PathBuf {
    unsafe {
        let Ok(text) = SHGetKnownFolderPath(id, KNOWN_FOLDER_FLAG(0), Some(HANDLE::default())) else {
            return env::temp_dir();
        };
        let path = PathBuf::from(text.to_string().unwrap_or_default());
        CoTaskMemFree(Some(text.0.cast()));
        path
    }
}

fn shortcuts() -> [PathBuf; 2] {
    [&FOLDERID_Desktop, &FOLDERID_Programs].map(|id| known(id).join("Son Vizit.lnk"))
}

fn register(version: &str) -> Result<()> {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let link: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER)?;
        link.SetPath(Wide::new(installed_exe()).ptr())?;
        link.SetWorkingDirectory(Wide::new(home()).ptr())?;
        let file: IPersistFile = link.cast()?;
        for path in shortcuts() {
            file.Save(Wide::new(path).ptr(), true)?;
        }
    }
    let exe = installed_exe().display().to_string();
    for (name, value) in [
        (w!("DisplayName"), "Son Vizit".to_owned()),
        (w!("DisplayVersion"), version.to_owned()),
        (w!("DisplayIcon"), exe.clone()),
        (w!("InstallLocation"), home().display().to_string()),
        (w!("UninstallString"), format!("\"{exe}\" /kaldir")),
        (w!("QuietUninstallString"), format!("\"{exe}\" /kaldir /sessiz")),
    ] {
        set_value(name, REG_SZ.0, Wide::new(value).bytes())?;
    }
    for name in [w!("NoModify"), w!("NoRepair")] {
        set_value(name, REG_DWORD.0, &1u32.to_le_bytes())?;
    }
    Ok(())
}

fn set_value(name: PCWSTR, kind: u32, data: &[u8]) -> Result<()> {
    unsafe { RegSetKeyValueW(HKEY_CURRENT_USER, UNINSTALL_KEY, name, kind, Some(data.as_ptr().cast()), data.len() as u32) }.ok()?;
    Ok(())
}

pub fn uninstall(silent: bool) -> i32 {
    if !silent && !sys::ask(dil::t("Son Vizit bu bilgisayardan kaldırılsın mı?")) {
        return 0;
    }
    let lock = sys::Lock::take(&lock_name(), 5000);
    if lock.is_none() || remove().is_err() {
        if !silent {
            sys::say(dil::t("Önce oyunu kapat, sonra yeniden dene."));
        }
        return 1;
    }
    // Çalışan exe kendini silemez: çıktıktan sonra komut satırı siler.
    let (exe, home) = (installed_exe(), home());
    let _ = Command::new("cmd.exe")
        .raw_arg(format!("/c ping -n 3 127.0.0.1 >nul & del \"{}\" & rmdir \"{}\"", exe.display(), home.display()))
        .current_dir(env::temp_dir())
        .creation_flags(CREATE_NO_WINDOW.0)
        .spawn();
    0
}

/// Yalnız bu programın koyduğu şeyleri siler.
fn remove() -> Result<()> {
    for folder in versions().into_iter().chain([profile(), home().join("pencere")]) {
        if folder.exists() {
            fs::remove_dir_all(folder)?;
        }
    }
    for file in ["gunluk.txt", "pencere.txt", "dil.txt"] {
        let _ = fs::remove_file(home().join(file));
    }
    if !is_trial() {
        for path in shortcuts() {
            let _ = fs::remove_file(path);
        }
        let gone = unsafe { RegDeleteKeyW(HKEY_CURRENT_USER, UNINSTALL_KEY) };
        if gone != ERROR_FILE_NOT_FOUND {
            gone.ok()?;
        }
    }
    Ok(())
}
