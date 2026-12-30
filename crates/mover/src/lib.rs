//! The only code that moves files. It knows nothing about Tauri.
//!
//! It is a crate of its own so that a Linux machine can compile-check its macOS and Windows code
//! with `cargo check --target`, which the app crate can't do.
