// Sorun çıkınca bakılacak günlük: %LOCALAPPDATA%\SonVizit\gunluk.txt

use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::sync::Mutex;

use crate::install;

static TURN: Mutex<()> = Mutex::new(());

pub fn path() -> PathBuf {
    install::home().join("gunluk.txt")
}

pub fn clear() {
    let _ = fs::write(path(), "");
}

pub fn write(text: &str) {
    let _turn = TURN.lock();
    if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(path()) {
        let _ = writeln!(file, "{text}");
    }
}
