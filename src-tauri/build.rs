fn main() {
    println!("cargo:rerun-if-changed=icons/icon.icns");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        println!("cargo:rerun-if-changed=src/audio_capture.m");
        cc::Build::new().file("src/audio_capture.m").flag("-fobjc-arc").compile("lotse_audio_capture");
        for framework in ["AVFoundation", "CoreMedia"] {
            println!("cargo:rustc-link-lib=framework={framework}");
        }
        println!("cargo:rustc-link-arg=-Wl,-weak_framework,ScreenCaptureKit");
    }
    tauri_build::build()
}
