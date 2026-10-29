mod demo;

/// Devuelve los días restantes de la demo (null si NO es una build demo).
/// Si la demo expiró o hay manipulación, cierra el proceso.
#[tauri::command]
fn demo_status(app: tauri::AppHandle) -> Option<u64> {
    match demo::check(&demo::dirs_of(&app)) {
        demo::State::NotDemo => None,
        demo::State::Ok { days_left } => Some(days_left),
        demo::State::Blocked => std::process::exit(1),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            // Comprobación al arrancar (código nativo, no editable desde JS)
            if let demo::State::Blocked = demo::check(&demo::dirs_of(app.handle())) {
                std::process::exit(1);
            }

            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![demo_status])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
