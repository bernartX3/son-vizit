// Windows'un küçük işleri: yazı çevirme, ileti kutusu, tek kopya kilidi.

use std::ffi::OsStr;
use std::os::windows::ffi::OsStrExt;

use windows::Win32::Foundation::{CloseHandle, HANDLE, HWND, WAIT_ABANDONED, WAIT_OBJECT_0};
use windows::Win32::System::Threading::{CreateMutexW, WaitForSingleObject};
use windows::Win32::UI::Input::KeyboardAndMouse::GetActiveWindow;
use windows::Win32::UI::WindowsAndMessaging::{
    IDYES, MB_ICONERROR, MB_ICONQUESTION, MB_OK, MB_YESNO, MESSAGEBOX_STYLE, MessageBoxW,
};
use windows::core::{PCWSTR, w};

/// Sonu sıfırlı UTF-16; `PCWSTR` yalnız bu yaşadıkça geçerlidir.
pub struct Wide(Vec<u16>);

impl Wide {
    pub fn new(text: impl AsRef<OsStr>) -> Self {
        Self(text.as_ref().encode_wide().chain([0]).collect())
    }

    pub fn ptr(&self) -> PCWSTR {
        PCWSTR(self.0.as_ptr())
    }

    pub fn bytes(&self) -> &[u8] {
        unsafe { std::slice::from_raw_parts(self.0.as_ptr().cast(), self.0.len() * 2) }
    }
}

fn message(text: &str, style: MESSAGEBOX_STYLE) -> bool {
    let owner: HWND = unsafe { GetActiveWindow() };
    unsafe { MessageBoxW(Some(owner), Wide::new(text).ptr(), w!("Son Vizit"), style) == IDYES }
}

pub fn say(text: &str) {
    message(text, MB_OK);
}

pub fn error(text: &str) {
    message(text, MB_OK | MB_ICONERROR);
}

pub fn ask(text: &str) -> bool {
    message(text, MB_YESNO | MB_ICONQUESTION)
}

/// Aynı klasörden iki kopya çalışmasın diye tutulan kilit.
pub struct Lock(HANDLE);

impl Lock {
    pub fn take(name: &str, wait_ms: u32) -> Option<Self> {
        let lock = Self(unsafe { CreateMutexW(None, false, Wide::new(name).ptr()) }.ok()?);
        let got = unsafe { WaitForSingleObject(lock.0, wait_ms) };
        (got == WAIT_OBJECT_0 || got == WAIT_ABANDONED).then_some(lock)
    }
}

impl Drop for Lock {
    fn drop(&mut self) {
        let _ = unsafe { CloseHandle(self.0) };
    }
}
