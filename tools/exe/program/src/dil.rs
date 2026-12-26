// Programın kendi cümleleri oyuncunun dilinde. Seçimi sayfa bildirir ("dil en") ve
// saklanır; hiç seçilmediyse Windows'un dili geçerlidir.

use std::fs;
use std::path::PathBuf;
use std::sync::{LazyLock, Mutex};

use windows::Win32::Globalization::GetUserDefaultLocaleName;

use crate::install;

/// `npm run exe` yazar (tools/exe/cumleler.mjs): dil, cümle, karşılığı.
const TABLE: &str = include_str!("../target/cumleler.tsv");

static LANGUAGE: LazyLock<Mutex<String>> = LazyLock::new(|| {
    let saved = fs::read_to_string(file()).ok().map(|text| text.trim().to_owned()).filter(|code| known(code));
    let system = || Some(system()).filter(|code| known(code));
    Mutex::new(saved.or_else(system).unwrap_or_else(|| "en".into()))
});

fn file() -> PathBuf {
    install::home().join("dil.txt")
}

fn known(code: &str) -> bool {
    !code.is_empty() && TABLE.lines().any(|line| line.split('\t').next() == Some(code))
}

/// "tr-TR" -> "tr"
fn system() -> String {
    let mut name = [0u16; 85];
    let length = unsafe { GetUserDefaultLocaleName(&mut name) }.max(1) as usize - 1;
    String::from_utf16_lossy(&name[..length]).split('-').next().unwrap_or_default().to_lowercase()
}

pub fn choose(code: &str) {
    if !known(code) {
        return;
    }
    if let Ok(mut language) = LANGUAGE.lock() {
        *language = code.to_owned();
    }
    let _ = fs::write(file(), code);
}

pub fn t(text: &'static str) -> &'static str {
    let Ok(language) = LANGUAGE.lock() else { return text };
    TABLE
        .lines()
        .map(|line| line.split('\t'))
        .find_map(|mut cells| (cells.next() == Some(language.as_str()) && cells.next() == Some(text)).then(|| cells.next())?)
        .unwrap_or(text)
}
