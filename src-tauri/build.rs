use std::{env, path::PathBuf, process::Command};

fn main() {
    println!("cargo:rerun-if-changed=icons/icon.icns");
    if env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        println!("cargo:rerun-if-changed=src/audio_capture.m");
        cc::Build::new().file("src/audio_capture.m").flag("-fobjc-arc").compile("lotse_audio_capture");
        for framework in ["AVFoundation", "CoreAudio", "CoreMedia"] {
            println!("cargo:rustc-link-lib=framework={framework}");
        }
        if env::var("TARGET").as_deref() == Ok("aarch64-apple-darwin") {
            build_local_speech();
        }
    }
    tauri_build::build()
}

fn build_local_speech() {
    println!("cargo:rerun-if-changed=src/audio_transcription.swift");
    println!("cargo:rerun-if-env-changed=DEVELOPER_DIR");
    println!("cargo:rerun-if-env-changed=SDKROOT");
    let output = Command::new("xcrun").args(["--sdk", "macosx", "--show-sdk-path"])
        .output().expect("Could not locate the macOS SDK");
    assert!(output.status.success(), "Could not locate the macOS SDK");
    let sdk = PathBuf::from(String::from_utf8_lossy(&output.stdout).trim());
    let output = Command::new("xcrun").args(["--toolchain", "default", "--find", "swiftc"])
        .output().expect("Could not locate the Swift compiler");
    assert!(output.status.success(), "Could not locate the Swift compiler");
    let compiler = PathBuf::from(String::from_utf8_lossy(&output.stdout).trim());
    let toolchain = compiler.parent().and_then(|path| path.parent()).expect("Unexpected Swift compiler location");
    let directory = PathBuf::from(env::var_os("OUT_DIR").expect("Cargo did not provide OUT_DIR"));
    let status = Command::new(&compiler)
        .args(["-sdk"]).arg(&sdk)
        .arg("-module-cache-path").arg(directory.join("swift-module-cache"))
        .args(["-target", "arm64-apple-macosx11.0", "-O", "-emit-library", "-static", "-module-name", "LotseAudioTranscription", "-o"])
        .arg(directory.join("liblotse_audio_transcription.a"))
        .arg("src/audio_transcription.swift").status().expect("Could not run swiftc");
    assert!(status.success(), "Local speech requires the macOS 26 SDK or newer");
    println!("cargo:rustc-link-search=native={}", directory.display());
    println!("cargo:rustc-link-search=native={}", sdk.join("usr/lib/swift").display());
    println!("cargo:rustc-link-search=native={}", toolchain.join("lib/swift/macosx").display());
    println!("cargo:rustc-link-lib=static=lotse_audio_transcription");
    println!("cargo:rustc-link-arg=-Wl,-weak_framework,Speech,-weak_framework,FoundationModels,-weak-lswift_Concurrency");
    println!("cargo:rustc-link-arg=-Wl,-rpath,/usr/lib/swift");
}
