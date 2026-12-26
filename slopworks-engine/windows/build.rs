// Gives the program its icon and says what it is, for the Explorer and the task bar.
fn main() {
    println!("cargo:rerun-if-changed=icon.ico");
    #[cfg(windows)]
    {
        let mut about = winresource::WindowsResource::new();
        about.set_icon("icon.ico").set("ProductName", "Slopworks Engine").set("FileDescription", "Slopworks Engine");
        about.compile().expect("the icon can be built in (this needs the Windows SDK, which comes with the C++ build tools)");
    }
}
