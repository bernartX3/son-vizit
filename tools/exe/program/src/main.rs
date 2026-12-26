// SonVizit.exe: oyunu kurar, oda sunucusunu arka planda çalıştırır ve oyunu
// kendi penceresinde açar. Görüntüyü Windows'un WebView2 bileşeni çizer;
// tarayıcı penceresi açılmaz.

#![windows_subsystem = "windows"]

mod dil;
mod install;
mod log;
mod server;
mod splash;
mod sys;
mod web;
mod window;

pub type Result<T> = std::result::Result<T, Box<dyn std::error::Error + Send + Sync>>;

fn main() {
    std::panic::set_hook(Box::new(|info| {
        log::write(&info.to_string());
        sys::error(&format!("{}\n\n{} {}", dil::t("Son Vizit beklenmedik biçimde durdu."), dil::t("Ayrıntı:"), log::path().display()));
    }));
    let has = |flag: &str| std::env::args().skip(1).any(|a| a.eq_ignore_ascii_case(flag));
    let code = if has("/kaldir") { install::uninstall(has("/sessiz")) } else { window::run() };
    std::process::exit(code);
}
