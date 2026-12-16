fn main() {
    println!("cargo:rerun-if-changed=../dist");
    println!("cargo:rerun-if-changed=../dist/index.html");
    println!("cargo:rerun-if-changed=../dist/assets/tailwind.css");
    println!("cargo:rerun-if-changed=../dist/assets/app.js");
    tauri_build::build()
}
