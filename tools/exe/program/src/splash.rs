// Oyun hazır olana kadar ekranda yalnız duran tabela: ne yapıldığı ve kurulum çubuğu.

use std::ffi::c_void;

use windows::Win32::Foundation::{COLORREF, HWND, RECT};
use windows::Win32::Graphics::Gdi::*;
use windows::Win32::UI::HiDpi::GetDpiForWindow;
use windows::Win32::UI::WindowsAndMessaging::GetClientRect;
use windows::core::w;

use crate::dil;

const ART: &[u8] = include_bytes!("../../acilis.png");
pub const PLATE: (i32, i32) = (560, 320); // 96 dpi'daki boy
const NIGHT: COLORREF = rgb(4, 9, 19);
const ENAMEL: COLORREF = rgb(223, 226, 216);
const FAINT: COLORREF = rgb(52, 66, 94);

pub struct Splash {
    width: i32,
    height: i32,
    pixels: Vec<u8>, // BGRX
    pub status: &'static str,
    pub progress: f32,
}

const fn rgb(r: u32, g: u32, b: u32) -> COLORREF {
    COLORREF(r | g << 8 | b << 16)
}

impl Splash {
    pub fn new() -> Self {
        let mut reader = png::Decoder::new(std::io::Cursor::new(ART)).read_info().expect("açılış resmi");
        let mut data = vec![0; reader.output_buffer_size().expect("açılış resmi")];
        let info = reader.next_frame(&mut data).expect("açılış resmi");
        assert_eq!(info.color_type, png::ColorType::Rgb);
        let pixels = data.chunks_exact(3).flat_map(|p| [p[2], p[1], p[0], 0]).collect();
        Self { width: info.width as i32, height: info.height as i32, pixels, status: dil::t("Açılıyor"), progress: 0.0 }
    }

    /// `plate` kapalıysa düz karanlık: pencere büyürken oyunun ilk karesi gelene kadar.
    pub fn paint(&self, window: HWND, plate: bool) {
        unsafe {
            let mut paint = PAINTSTRUCT::default();
            let screen = BeginPaint(window, &mut paint);
            let mut area = RECT::default();
            let _ = GetClientRect(window, &mut area);
            // Önce belleğe çizilir: çubuk ilerlerken titremesin.
            let canvas = CreateCompatibleDC(Some(screen));
            let bitmap = CreateCompatibleBitmap(screen, area.right.max(1), area.bottom.max(1));
            let before = SelectObject(canvas, bitmap.into());
            if plate {
                self.draw(canvas, area, GetDpiForWindow(window) as f32 / 96.0);
            } else {
                fill(canvas, area, NIGHT);
            }
            let _ = BitBlt(screen, 0, 0, area.right, area.bottom, Some(canvas), 0, 0, SRCCOPY);
            SelectObject(canvas, before);
            let _ = DeleteObject(bitmap.into());
            let _ = DeleteDC(canvas);
            let _ = EndPaint(window, &paint);
        }
    }

    unsafe fn draw(&self, canvas: HDC, area: RECT, dpi: f32) {
        unsafe {
            let px = |v: i32| (v as f32 * dpi).round() as i32;
            let info = BITMAPINFO {
                bmiHeader: BITMAPINFOHEADER {
                    biSize: size_of::<BITMAPINFOHEADER>() as u32,
                    biWidth: self.width,
                    biHeight: -self.height, // satırlar yukarıdan aşağı
                    biPlanes: 1,
                    biBitCount: 32,
                    ..Default::default()
                },
                ..Default::default()
            };
            SetStretchBltMode(canvas, HALFTONE);
            let pixels: *const c_void = self.pixels.as_ptr().cast();
            StretchDIBits(canvas, 0, 0, area.right, area.bottom, 0, 0, self.width, self.height, Some(pixels), &info, DIB_RGB_COLORS, SRCCOPY);

            let font = CreateFontW(
                -px(15), 0, 0, 0, FW_NORMAL.0 as i32, 0, 0, 0, DEFAULT_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS,
                CLEARTYPE_QUALITY, 0, w!("Segoe UI"),
            );
            let before = SelectObject(canvas, font.into());
            SetBkMode(canvas, TRANSPARENT);
            SetTextColor(canvas, ENAMEL);
            let mut line = RECT { left: px(46), top: px(224), right: area.right, bottom: px(250) };
            let mut text: Vec<u16> = self.status.encode_utf16().collect();
            DrawTextW(canvas, &mut text, &mut line, DT_SINGLELINE | DT_LEFT);
            SelectObject(canvas, before);
            let _ = DeleteObject(font.into());

            if self.progress > 0.0 {
                let mut bar = RECT { left: px(46), top: px(256), right: px(514), bottom: px(262) };
                fill(canvas, bar, FAINT);
                bar.right = bar.left + ((bar.right - bar.left) as f32 * self.progress.min(1.0)) as i32;
                fill(canvas, bar, ENAMEL);
            }
        }
    }
}

unsafe fn fill(canvas: HDC, area: RECT, color: COLORREF) {
    unsafe {
        let brush = CreateSolidBrush(color);
        FillRect(canvas, &area, brush);
        let _ = DeleteObject(brush.into());
    }
}
