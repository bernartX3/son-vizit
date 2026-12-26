// Oyunun penceresi. Açılışta yalnız tabeladır; sayfa "hazır" deyince aynı pencere
// büyür ve yerini WebView2 yüzeyine bırakır. Tam ekran kenarlıksız penceredir: Esc onu bozmaz.

use std::cell::{Cell, OnceCell, RefCell};
use std::path::PathBuf;
use std::sync::mpsc::{Receiver, Sender, channel};
use std::{env, fs, thread};

use windows::Win32::Foundation::{ERROR_FILE_NOT_FOUND, HWND, LPARAM, LRESULT, POINT, RECT, WPARAM};
use windows::Win32::Graphics::Dwm::{
    DWMWA_USE_IMMERSIVE_DARK_MODE, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_DEFAULT, DWMWCP_ROUND, DWMWINDOWATTRIBUTE, DwmSetWindowAttribute,
};
use windows::Win32::Graphics::Gdi::{GetMonitorInfoW, InvalidateRect, MONITOR_DEFAULTTONEAREST, MONITORINFO, MonitorFromWindow};
use windows::Win32::System::Com::{COINIT_APARTMENTTHREADED, CoInitializeEx};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::HiDpi::GetDpiForSystem;
use windows::Win32::UI::Input::KeyboardAndMouse::{VK_F11, VK_RETURN};
use windows::Win32::UI::Shell::ShellExecuteW;
use windows::Win32::UI::WindowsAndMessaging::*;
use windows::core::w;

use crate::server::Server;
use crate::splash::{PLATE, Splash};
use crate::sys::{self, Wide};
use crate::web::{Signal, Web};
use crate::{Result, dil, install, log};

const KNOCK: u32 = WM_APP; // başka iş parçacığından haber var
const LEAVE: u32 = WM_APP + 1; // sormadan kapat
const LATE: usize = 1; // sayfa hiç "hazır" demezse yine de gösterilir
const LATE_MS: u32 = 20_000;
const WEBVIEW_SETUP: &str = "https://go.microsoft.com/fwlink/p/?LinkId=2124703";

enum News {
    Installing,
    Progress(f32),
    Installed(PathBuf),
    Served(Server),
    Failed(String),
}

struct App {
    news: Receiver<News>,
    splash: RefCell<Splash>,
    web: RefCell<Option<Web>>,
    server: RefCell<Option<Server>>,
    opened: Cell<bool>, // sayfaya gidildi
    shown: Cell<bool>,  // tabela yerini oyuna bıraktı
    failure: RefCell<Option<String>>,
    fullscreen: Cell<bool>,
    placement: Cell<WINDOWPLACEMENT>, // tam ekrandan dönülecek yer
    warn: Cell<bool>, // odada başkaları varken kapatırsa bir kez sorulur
}

thread_local! {
    static APP: OnceCell<App> = const { OnceCell::new() };
}

/// Pencere kurulmadan gelen iletilerde `None`.
fn with<T>(work: impl FnOnce(&App) -> T) -> Option<T> {
    APP.with(|app| app.get().map(work))
}

pub fn run() -> i32 {
    let class = install::lock_name();
    let Some(_lock) = sys::Lock::take(&class, 0).or_else(|| {
        // Açık olan öne gelsin; kapanmakta olansa bitmesi beklensin.
        if raise(&class) { None } else { sys::Lock::take(&class, 8000) }
    }) else {
        return 0;
    };
    match play(&class) {
        Ok(()) => 0,
        Err(error) => {
            log::write(&error.to_string());
            sys::error(&format!("{}\n\n{error}\n\n{} {}", dil::t("Son Vizit açılamadı."), dil::t("Ayrıntı:"), log::path().display()));
            1
        }
    }
}

fn raise(class: &str) -> bool {
    unsafe {
        let Ok(window) = FindWindowW(Wide::new(class).ptr(), None) else { return false };
        if IsIconic(window).as_bool() {
            let _ = ShowWindow(window, SW_RESTORE);
        }
        SetForegroundWindow(window).as_bool()
    }
}

fn play(class: &str) -> Result<()> {
    fs::create_dir_all(install::home())?;
    log::clear();
    unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED).ok()? };
    let (sender, news) = channel();
    APP.with(|app| {
        let _ = app.set(App {
            news,
            splash: RefCell::new(Splash::new()),
            web: RefCell::new(None),
            server: RefCell::new(None),
            opened: Cell::new(false),
            shown: Cell::new(false),
            failure: RefCell::new(None),
            fullscreen: Cell::new(false),
            placement: Cell::new(frame()),
            warn: Cell::new(false),
        });
    });
    let window = create(class)?;
    let address = window.0 as isize;
    thread::spawn(move || prepare(sender, address));

    let mut message = MSG::default();
    unsafe {
        while GetMessageW(&mut message, None, 0, 0).as_bool() {
            let _ = TranslateMessage(&message);
            DispatchMessageW(&message);
        }
    }
    // Pencere hemen gider; sunucu odadakilere haber verip arkadan kapanır.
    if let Some(server) = with(|app| app.server.take()).flatten() {
        server.stop();
    }
    match with(|app| app.failure.take()).flatten() {
        Some(failure) => Err(failure.into()),
        None => Ok(()),
    }
}

/// Pencere açılırken arkada kurar ve sunucuyu başlatır.
fn prepare(sender: Sender<News>, window: isize) {
    let tell = |news| {
        let _ = sender.send(news);
        let _ = unsafe { PostMessageW(Some(HWND(window as _)), KNOCK, WPARAM(0), LPARAM(0)) };
    };
    let mut last = 0.0;
    let work = || -> Result<Server> {
        let folder = install::install(
            || tell(News::Installing),
            |value| {
                if value > last + 0.004 {
                    last = value;
                    tell(News::Progress(value));
                }
            },
        )?;
        tell(News::Installed(folder.clone()));
        Server::start(&folder)
    };
    match { work }() {
        Ok(server) => tell(News::Served(server)),
        Err(error) => tell(News::Failed(error.to_string())),
    }
}

// ---------- Pencere ----------

fn create(class: &str) -> Result<HWND> {
    unsafe {
        let instance = GetModuleHandleW(None)?;
        let class = Wide::new(class);
        let icon = |size| LoadImageW(Some(instance.into()), w!("#1"), IMAGE_ICON, size, size, LR_SHARED).map(|i| HICON(i.0));
        RegisterClassExW(&WNDCLASSEXW {
            cbSize: size_of::<WNDCLASSEXW>() as u32,
            lpfnWndProc: Some(procedure),
            hInstance: instance.into(),
            hIcon: icon(GetSystemMetrics(SM_CXICON)).unwrap_or_default(),
            hIconSm: icon(GetSystemMetrics(SM_CXSMICON)).unwrap_or_default(),
            hCursor: LoadCursorW(None, IDC_ARROW)?,
            lpszClassName: class.ptr(),
            ..Default::default()
        });
        // Tabelanın kendisi kadar, çerçevesiz ve ekranın ortasında.
        let dpi = GetDpiForSystem() as i32;
        let (width, height) = (PLATE.0 * dpi / 96, PLATE.1 * dpi / 96);
        let (x, y) = ((GetSystemMetrics(SM_CXSCREEN) - width) / 2, (GetSystemMetrics(SM_CYSCREEN) - height) / 2);
        let window = CreateWindowExW(
            WS_EX_APPWINDOW, class.ptr(), w!("Son Vizit"), WS_POPUP | WS_CLIPCHILDREN, x, y, width, height,
            None, None, Some(instance.into()), None,
        )?;
        dwm(window, DWMWA_USE_IMMERSIVE_DARK_MODE, 1);
        dwm(window, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_ROUND.0);
        if trial_area().is_some() {
            let _ = ShowWindow(window, SW_SHOWNOACTIVATE);
        } else {
            let _ = ShowWindow(window, SW_SHOWNORMAL);
            let _ = SetForegroundWindow(window);
        }
        Ok(window)
    }
}

/// Eski Windows bu görünüm seçeneklerini tanımaz; o zaman yok sayılır.
fn dwm(window: HWND, attribute: DWMWINDOWATTRIBUTE, value: i32) {
    let _ = unsafe { DwmSetWindowAttribute(window, attribute, (&raw const value).cast(), 4) };
}

/// Tam ekran değilken pencerenin ilk yeri.
fn frame() -> WINDOWPLACEMENT {
    let trial = trial_area();
    let [x, y, width, height] = trial.unwrap_or([120, 80, 1280, 800]);
    WINDOWPLACEMENT {
        length: size_of::<WINDOWPLACEMENT>() as u32,
        showCmd: if trial.is_some() { SW_SHOWNOACTIVATE } else { SW_SHOWMAXIMIZED }.0 as u32,
        rcNormalPosition: RECT { left: x, top: y, right: x + width, bottom: y + height },
        ..Default::default()
    }
}

/// Otomatik denemeler için: "x y en boy"; pencere öne gelmeden orada açılır.
fn trial_area() -> Option<[i32; 4]> {
    let text = env::var("SONVIZIT_ALAN").ok().filter(|_| install::is_trial())?;
    text.split_whitespace().map(|v| v.parse().ok()).collect::<Option<Vec<_>>>()?.try_into().ok()
}

fn mode_file() -> PathBuf {
    install::home().join("pencere.txt")
}

fn starts_fullscreen() -> bool {
    trial_area().is_none() && fs::read_to_string(mode_file()).map_or(true, |mode| mode != "pencere")
}

fn shown() -> bool {
    with(|app| app.shown.get()).unwrap_or(false)
}

fn set_fullscreen(window: HWND, on: bool) {
    if !shown() || with(|app| app.fullscreen.replace(on)) == Some(on) {
        return;
    }
    if on {
        let mut placement = frame();
        let _ = unsafe { GetWindowPlacement(window, &mut placement) };
        with(|app| app.placement.set(placement));
    }
    dress(window, on);
    let _ = fs::write(mode_file(), if on { "tam" } else { "pencere" });
    tell_fullscreen();
}

/// Pencereye çerçevesini giydirir ya da çerçevesiz bütün ekranı kaplatır.
fn dress(window: HWND, fullscreen: bool) {
    unsafe {
        if fullscreen {
            let area = screen(window);
            SetWindowLongPtrW(window, GWL_STYLE, (WS_POPUP | WS_VISIBLE | WS_CLIPCHILDREN).0 as isize);
            let _ = SetWindowPos(
                window, Some(HWND_TOP), area.left, area.top, area.right - area.left, area.bottom - area.top,
                SWP_FRAMECHANGED | SWP_NOOWNERZORDER,
            );
        } else {
            SetWindowLongPtrW(window, GWL_STYLE, (WS_OVERLAPPEDWINDOW | WS_VISIBLE | WS_CLIPCHILDREN).0 as isize);
            with(|app| SetWindowPlacement(window, &app.placement.get()));
            let still = SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOOWNERZORDER | SWP_NOACTIVATE;
            let _ = SetWindowPos(window, None, 0, 0, 0, 0, SWP_FRAMECHANGED | still);
        }
    }
}

fn screen(window: HWND) -> RECT {
    let mut monitor = MONITORINFO { cbSize: size_of::<MONITORINFO>() as u32, ..Default::default() };
    let _ = unsafe { GetMonitorInfoW(MonitorFromWindow(window, MONITOR_DEFAULTTONEAREST), &mut monitor) };
    monitor.rcMonitor
}

fn tell_fullscreen() {
    with(|app| {
        if let Some(web) = web(app) {
            web.tell(if app.fullscreen.get() { "tamekran 1" } else { "tamekran 0" });
        }
    });
}

/// Ödünç uzun tutulmaz: WebView2 çağrıları bu iş parçacığına yeniden ileti düşürebilir.
fn web(app: &App) -> Option<Web> {
    app.web.borrow().clone()
}

extern "system" fn procedure(window: HWND, message: u32, w: WPARAM, l: LPARAM) -> LRESULT {
    unsafe {
        match message {
            KNOCK => {
                while let Some(Ok(news)) = with(|app| app.news.try_recv()) {
                    hear(window, news);
                }
            }
            WM_ERASEBKGND => return LRESULT(1),
            WM_PAINT => {
                with(|app| app.splash.borrow().paint(window, !app.shown.get()));
            }
            WM_NCHITTEST if !shown() => return LRESULT(HTCAPTION as isize), // tabela sürüklenebilsin
            WM_SIZE => {
                with(|app| {
                    if let Some(web) = web(app) {
                        let small = w.0 as u32 == SIZE_MINIMIZED;
                        web.show(!small); // simge durumundayken ekran kartı boşa çalışmasın
                        if !small {
                            place(window, app, &web);
                        }
                    }
                });
                let _ = InvalidateRect(Some(window), None, false);
            }
            WM_MOVE => {
                with(|app| web(app).inspect(Web::moved));
            }
            WM_SETFOCUS => {
                with(|app| web(app).filter(|_| app.shown.get()).inspect(Web::focus));
            }
            WM_KEYDOWN | WM_SYSKEYDOWN if shown() && (w.0 == VK_F11.0 as usize || (message == WM_SYSKEYDOWN && w.0 == VK_RETURN.0 as usize)) => {
                set_fullscreen(window, with(|app| !app.fullscreen.get()).unwrap_or(false));
            }
            WM_GETMINMAXINFO if shown() => {
                (*(l.0 as *mut MINMAXINFO)).ptMinTrackSize = POINT { x: 800, y: 520 };
            }
            WM_DPICHANGED => {
                let area = *(l.0 as *const RECT);
                let _ = SetWindowPos(
                    window, None, area.left, area.top, area.right - area.left, area.bottom - area.top, SWP_NOZORDER | SWP_NOACTIVATE,
                );
            }
            WM_TIMER if w.0 == LATE => reveal(window),
            WM_CLOSE => {
                let sure = with(|app| !app.warn.get()).unwrap_or(true)
                    || sys::ask(dil::t("Odayı sen açtın. Çıkarsan arkadaşlarının oyunu da biter. Yine de çıkılsın mı?"));
                if sure {
                    let _ = DestroyWindow(window);
                }
            }
            LEAVE => {
                let _ = DestroyWindow(window);
            }
            WM_DESTROY => {
                with(|app| app.web.take().inspect(Web::close));
                PostQuitMessage(0);
            }
            _ => return DefWindowProcW(window, message, w, l),
        }
        LRESULT(0)
    }
}

/// Oyun hazır olana kadar yüzey tabelanın altında, görünmeyen yerde ve son boyunda
/// çizilir: gizlenseydi WebView2 kare üretmez, oyun hazır olamazdı.
fn place(window: HWND, app: &App, web: &Web) {
    let mut area = RECT::default();
    let _ = unsafe { GetClientRect(window, &mut area) };
    if app.shown.get() {
        web.place(area.right, area.bottom, 0);
    } else {
        let full = screen(window);
        web.place(full.right - full.left, full.bottom - full.top, area.bottom);
    }
}

// ---------- Haberler ----------

fn hear(window: HWND, news: News) {
    let paint = || {
        let _ = unsafe { InvalidateRect(Some(window), None, false) };
    };
    match news {
        News::Installing => {
            with(|app| app.splash.borrow_mut().status = dil::t("Kuruluyor"));
            paint();
        }
        News::Progress(value) => {
            with(|app| app.splash.borrow_mut().progress = value);
            paint();
        }
        News::Installed(folder) => {
            with(|app| {
                let mut splash = app.splash.borrow_mut();
                splash.status = dil::t("Açılıyor");
                splash.progress = 0.0;
            });
            paint();
            let arguments = format!(
                "--autoplay-policy=no-user-gesture-required --force_high_performance_gpu {}",
                env::var("SONVIZIT_PENCERE").ok().filter(|_| install::is_trial()).unwrap_or_default()
            );
            let done = move |web| match web {
                Ok(web) => {
                    with(|app| {
                        place(window, app, &web);
                        app.web.replace(Some(web));
                    });
                    open(window);
                }
                Err(error) => no_surface(window, error),
            };
            let started = Web::create(window, &folder, &install::profile(), arguments, move |s| on_signal(window, s), done);
            if let Err(error) = started {
                no_surface(window, error);
            }
        }
        News::Served(server) => {
            with(|app| app.server.replace(Some(server)));
            open(window);
        }
        News::Failed(reason) => fail(window, reason),
    }
}

/// Sunucu ile yüzey yan yana hazırlanır; ikisi de hazır olunca oyun açılır.
fn open(window: HWND) {
    with(|app| {
        let port = app.server.borrow().as_ref().map(|s| s.port);
        if let (Some(web), Some(port), false) = (web(app), port, app.opened.get()) {
            app.opened.set(true);
            unsafe { SetTimer(Some(window), LATE, LATE_MS, None) };
            if let Err(error) = web.open(port) {
                fail(window, error.to_string());
            }
        }
    });
}

fn reveal(window: HWND) {
    let _ = unsafe { KillTimer(Some(window), LATE) };
    if with(|app| app.shown.replace(true)) == Some(false) {
        let full = starts_fullscreen();
        with(|app| app.fullscreen.set(full));
        dwm(window, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_DEFAULT.0); // tam ekranın köşeleri düz olsun
        dress(window, full);
        with(|app| {
            if let Some(web) = web(app) {
                place(window, app, &web);
                if unsafe { GetForegroundWindow() } == window {
                    web.focus();
                }
            }
        });
    }
    tell_fullscreen();
}

fn on_signal(window: HWND, signal: Signal) {
    match signal {
        Signal::Message(text) => match text.as_str() {
            "hazir" => reveal(window),
            "tamekran 1" => set_fullscreen(window, true),
            "tamekran 0" => set_fullscreen(window, false),
            "uyar 1" => drop(with(|app| app.warn.set(true))),
            "uyar 0" => drop(with(|app| app.warn.set(false))),
            _ => match text.strip_prefix("dil ") {
                Some(code) => dil::choose(code),
                None => log::write(&format!("Bilinmeyen ileti: {text}")),
            },
        },
        Signal::ToggleFullscreen => set_fullscreen(window, with(|app| !app.fullscreen.get()).unwrap_or(false)),
        // Yüzey kendi olayının içinden kapatılamaz: iş kuyruğa bırakılır.
        Signal::Quit => {
            let _ = unsafe { PostMessageW(Some(window), LEAVE, WPARAM(0), LPARAM(0)) };
        }
        Signal::Crashed => fail(window, dil::t("Görüntü bileşeni durdu. Oyunu yeniden aç.").into()),
    }
}

fn fail(window: HWND, reason: String) {
    with(|app| app.failure.replace(Some(reason)));
    let _ = unsafe { PostMessageW(Some(window), LEAVE, WPARAM(0), LPARAM(0)) };
}

fn no_surface(window: HWND, error: windows::core::Error) {
    if error.code() != ERROR_FILE_NOT_FOUND.to_hresult() {
        return fail(window, error.to_string());
    }
    if sys::ask(dil::t("Oyunun görüntüsü için Microsoft WebView2 gerekiyor ama bu bilgisayarda yok. Microsoft’un sitesinden indirilsin mi? Kurduktan sonra oyunu yeniden aç.")) {
        unsafe { ShellExecuteW(None, w!("open"), Wide::new(WEBVIEW_SETUP).ptr(), None, None, SW_SHOWNORMAL) };
    }
    let _ = unsafe { PostMessageW(Some(window), LEAVE, WPARAM(0), LPARAM(0)) };
}
