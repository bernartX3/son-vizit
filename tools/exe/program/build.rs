// Exe'nin simgesi, sürüm bilgisi ve bildirimi (manifest) burada gömülür.

use std::path::{Path, PathBuf};
use std::{env, fs, process::Command};

const VERSION: &str = r#"
1 VERSIONINFO
FILEVERSION 1,0,0,0
PRODUCTVERSION 1,0,0,0
{
  BLOCK "StringFileInfo"
  {
    BLOCK "041F04B0"
    {
      VALUE "FileDescription", "Son Vizit"
      VALUE "ProductName", "Son Vizit"
      VALUE "InternalName", "SonVizit"
      VALUE "OriginalFilename", "SonVizit.exe"
      VALUE "FileVersion", "1.0.0.0"
      VALUE "ProductVersion", "1.0.0.0"
    }
  }
  BLOCK "VarFileInfo" { VALUE "Translation", 0x41F, 1200 }
}
"#;

fn main() {
    let shared = Path::new(&env::var("CARGO_MANIFEST_DIR").unwrap()).join("..");
    let path = |name: &str| shared.join(name).display().to_string().replace('\\', "/");
    let resources = compile("kaynak", &format!("1 ICON \"{}\"\n{VERSION}", path("simge.ico")));
    println!("cargo:rustc-link-arg-bins={}", resources.display());
    // MinGW kendi varsayılan bildirimini ekler ve ikisi çakışır: -B ile onun yerine bizimki bulunur.
    let manifest = compile("default-manifest", &format!("1 24 \"{}\"\n", path("uygulama.manifest")));
    println!("cargo:rustc-link-arg-bins=-B{}", manifest.parent().unwrap().display());
    for name in ["simge.ico", "uygulama.manifest"] {
        println!("cargo:rerun-if-changed={}", path(name));
    }
    println!("cargo:rerun-if-changed=build.rs");
}

fn compile(name: &str, source: &str) -> PathBuf {
    let out = PathBuf::from(env::var("OUT_DIR").unwrap());
    let (script, object) = (out.join(name).with_extension("rc"), out.join(name).with_extension("o"));
    fs::write(&script, source).unwrap();
    let status = Command::new("windres").args(["-O", "coff", "-i"]).arg(&script).arg("-o").arg(&object).status();
    assert!(status.expect("windres bulunamadı (MinGW-w64 gerekir)").success(), "windres {name} dosyasını derleyemedi");
    object
}
