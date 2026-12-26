// Oyunun çizildiği WebView2 yüzeyi: pencerenin içini kaplar, tarayıcıya ait
// hiçbir şey (sekme, adres, sağ tık menüsü, kısayollar) göstermez.

use std::ffi::c_void;
use std::path::Path;

use webview2_com::Microsoft::Web::WebView2::Win32::*;
use webview2_com::*;
use windows::Win32::Foundation::{E_POINTER, HWND, RECT};
use windows::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryW};
use windows::Win32::UI::Input::KeyboardAndMouse::{VK_F11, VK_RETURN};
use windows::core::{Error, HRESULT, Interface, PCWSTR, PWSTR, Result, s};

use crate::log;
use crate::sys::Wide;

/// WebView2Loader.dll'in tek kullanılan işlevi. Exe tek dosya kalsın diye
/// kütüphane açılışta değil, kurulumdan sonra yüklenir.
type CreateEnvironment = unsafe extern "system" fn(PCWSTR, PCWSTR, *mut c_void, *mut c_void) -> HRESULT;

const NIGHT: COREWEBVIEW2_COLOR = COREWEBVIEW2_COLOR { A: 255, R: 4, G: 9, B: 19 };

/// Sayfadan ya da yüzeyden pencereye gelen haberler.
pub enum Signal {
    Message(String),
    ToggleFullscreen,
    Quit,
    Crashed,
}

#[derive(Clone)]
pub struct Web {
    controller: ICoreWebView2Controller,
    view: ICoreWebView2,
}

impl Web {
    /// Sonuç, ileti döngüsü dönerken `done` ile gelir.
    pub fn create(
        window: HWND,
        folder: &Path,
        profile: &Path,
        arguments: String,
        signal: impl Fn(Signal) + Clone + 'static,
        done: impl FnOnce(Result<Self>) + 'static,
    ) -> Result<()> {
        let options = CoreWebView2EnvironmentOptions::default();
        unsafe {
            options.set_additional_browser_arguments(arguments);
            let options: ICoreWebView2EnvironmentOptions = options.into();
            let library = LoadLibraryW(Wide::new(folder.join("WebView2Loader.dll")).ptr())?;
            let create = GetProcAddress(library, s!("CreateCoreWebView2EnvironmentWithOptions")).ok_or_else(Error::from_thread)?;
            let create: CreateEnvironment = std::mem::transmute(create);

            let ready = CreateCoreWebView2EnvironmentCompletedHandler::create(Box::new(move |code, environment| {
                let environment = match code.and_then(|()| environment.ok_or_else(|| E_POINTER.into())) {
                    Ok(environment) => environment,
                    Err(error) => {
                        done(Err(error));
                        return Ok(());
                    }
                };
                let ready = CreateCoreWebView2ControllerCompletedHandler::create(Box::new(move |code, controller| {
                    let web = code
                        .and_then(|()| controller.ok_or_else(|| E_POINTER.into()))
                        .and_then(|controller| Self::prepare(controller, signal));
                    done(web);
                    Ok(())
                }));
                environment.CreateCoreWebView2Controller(window, &ready)
            }));
            create(PCWSTR::null(), Wide::new(profile).ptr(), options.as_raw(), ready.as_raw()).ok()
        }
    }

    fn prepare(controller: ICoreWebView2Controller, signal: impl Fn(Signal) + Clone + 'static) -> Result<Self> {
        unsafe {
            let view = controller.CoreWebView2()?;
            controller.cast::<ICoreWebView2Controller2>()?.SetDefaultBackgroundColor(NIGHT)?;

            let settings = view.Settings()?;
            settings.SetAreDefaultContextMenusEnabled(false)?;
            settings.SetAreDevToolsEnabled(false)?;
            settings.SetIsStatusBarEnabled(false)?;
            settings.SetIsZoomControlEnabled(false)?;
            settings.SetIsBuiltInErrorPageEnabled(false)?;
            settings.cast::<ICoreWebView2Settings3>()?.SetAreBrowserAcceleratorKeysEnabled(false)?;
            let form = settings.cast::<ICoreWebView2Settings4>()?;
            form.SetIsGeneralAutofillEnabled(false)?;
            form.SetIsPasswordAutosaveEnabled(false)?;
            settings.cast::<ICoreWebView2Settings5>()?.SetIsPinchZoomEnabled(false)?;
            settings.cast::<ICoreWebView2Settings6>()?.SetIsSwipeNavigationEnabled(false)?;

            let mut token = 0;
            let send = signal.clone();
            view.add_WebMessageReceived(
                &WebMessageReceivedEventHandler::create(Box::new(move |_, event| {
                    let mut text = PWSTR::null();
                    if let Some(event) = event
                        && event.TryGetWebMessageAsString(&mut text).is_ok()
                    {
                        send(Signal::Message(CoTaskMemPWSTR::from(text).to_string()));
                    }
                    Ok(())
                })),
                &mut token,
            )?;
            // Mikrofonu oyuncu oyunun içinden açar; Windows'un kendi izni yine geçerlidir.
            view.add_PermissionRequested(
                &PermissionRequestedEventHandler::create(Box::new(|_, event| {
                    let Some(event) = event else { return Ok(()) };
                    let mut kind = COREWEBVIEW2_PERMISSION_KIND::default();
                    event.PermissionKind(&mut kind)?;
                    event.SetState(if kind == COREWEBVIEW2_PERMISSION_KIND_MICROPHONE {
                        COREWEBVIEW2_PERMISSION_STATE_ALLOW
                    } else {
                        COREWEBVIEW2_PERMISSION_STATE_DENY
                    })
                })),
                &mut token,
            )?;
            view.add_NewWindowRequested(
                &NewWindowRequestedEventHandler::create(Box::new(|_, event| event.map_or(Ok(()), |e| e.SetHandled(true)))),
                &mut token,
            )?;
            let send = signal.clone();
            view.add_WindowCloseRequested(
                &WindowCloseRequestedEventHandler::create(Box::new(move |_, _| {
                    send(Signal::Quit);
                    Ok(())
                })),
                &mut token,
            )?;
            let send = signal.clone();
            view.add_ProcessFailed(
                &ProcessFailedEventHandler::create(Box::new(move |view, event| {
                    let mut kind = COREWEBVIEW2_PROCESS_FAILED_KIND::default();
                    if let Some(event) = event {
                        event.ProcessFailedKind(&mut kind)?;
                    }
                    log::write(&format!("WebView2 süreci durdu, tür {}", kind.0));
                    match kind {
                        COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED => send(Signal::Crashed),
                        COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED => view.map_or(Ok(()), |v| v.Reload())?,
                        _ => {} // ekran kartı süreci kendiliğinden yeniden açılır
                    }
                    Ok(())
                })),
                &mut token,
            )?;
            controller.add_AcceleratorKeyPressed(
                &AcceleratorKeyPressedEventHandler::create(Box::new(move |_, event| {
                    let Some(event) = event else { return Ok(()) };
                    let (mut kind, mut key) = (COREWEBVIEW2_KEY_EVENT_KIND::default(), 0);
                    let mut status = COREWEBVIEW2_PHYSICAL_KEY_STATUS::default();
                    event.KeyEventKind(&mut kind)?;
                    event.VirtualKey(&mut key)?;
                    event.PhysicalKeyStatus(&mut status)?;
                    let pressed = kind == COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN || kind == COREWEBVIEW2_KEY_EVENT_KIND_SYSTEM_KEY_DOWN;
                    let wanted = key == VK_F11.0 as u32 || (key == VK_RETURN.0 as u32 && status.IsMenuKeyDown.as_bool());
                    if pressed && wanted {
                        event.SetHandled(true)?;
                        if !status.WasKeyDown.as_bool() {
                            signal(Signal::ToggleFullscreen);
                        }
                    }
                    Ok(())
                })),
                &mut token,
            )?;
            Ok(Self { controller, view })
        }
    }

    /// Oyunun sayfasını açar; başka hiçbir adrese gidilemez.
    pub fn open(&self, port: u16) -> Result<()> {
        let origin = format!("http://localhost:{port}/");
        let address = Wide::new(&origin);
        unsafe {
            let mut token = 0;
            self.view.add_NavigationStarting(
                &NavigationStartingEventHandler::create(Box::new(move |_, event| {
                    let Some(event) = event else { return Ok(()) };
                    let mut uri = PWSTR::null();
                    event.Uri(&mut uri)?;
                    event.SetCancel(!CoTaskMemPWSTR::from(uri).to_string().starts_with(&origin))
                })),
                &mut token,
            )?;
            self.view.Navigate(address.ptr())
        }
    }

    pub fn place(&self, width: i32, height: i32, top: i32) {
        let _ = unsafe { self.controller.SetBounds(RECT { left: 0, top, right: width, bottom: top + height }) };
    }

    pub fn moved(&self) {
        let _ = unsafe { self.controller.NotifyParentWindowPositionChanged() };
    }

    pub fn focus(&self) {
        let _ = unsafe { self.controller.MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC) };
    }

    pub fn show(&self, visible: bool) {
        let _ = unsafe { self.controller.SetIsVisible(visible) };
    }

    pub fn tell(&self, message: &str) {
        let _ = unsafe { self.view.PostWebMessageAsString(Wide::new(message).ptr()) };
    }

    pub fn close(&self) {
        let _ = unsafe { self.controller.Close() };
    }
}

