use hmac::{Hmac, Mac};
use sha2::Sha256;
use std::{
    fs,
    hint::black_box,
    path::PathBuf,
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::Manager;

type HmacSha256 = Hmac<Sha256>;

// Estos valores los inyecta GitHub Actions en tiempo de compilación.
// Si no existen (build normal o desarrollo), la app NO tiene caducidad.
const SECRET: &str = match option_env!("DEMO_SECRET") {
    Some(s) => s,
    None => "dev-only",
};
// Marca de agua: identifica a quién se le entregó este build
const BUYER: &str = match option_env!("DEMO_BUYER") {
    Some(s) => s,
    None => "",
};

// Margen por sincronizaciones automáticas del reloj (NTP)
const TOLERANCIA: u64 = 300;
// Nombres discretos para los archivos de estado (uno por carpeta)
const NOMBRES: [&str; 3] = [".lc", "cfg.idx", ".sync"];

pub enum State {
    NotDemo,
    Ok { days_left: u64 },
    Blocked, // expirada o manipulada (no distinguimos a propósito)
}

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn sign(ts: u64) -> String {
    let mut mac = HmacSha256::new_from_slice(SECRET.as_bytes()).unwrap();
    mac.update(ts.to_string().as_bytes());
    mac.finalize()
        .into_bytes()
        .iter()
        .map(|b| format!("{:02x}", b))
        .collect()
}

// Ok(None) = no existe todavía; Err = existe pero fue editado
fn read_last(p: &PathBuf) -> Result<Option<u64>, ()> {
    match fs::read_to_string(p) {
        Err(_) => Ok(None),
        Ok(s) => {
            let (ts, sig) = s.trim().split_once(':').ok_or(())?;
            let t: u64 = ts.parse().map_err(|_| ())?;
            if sign(t) == sig {
                Ok(Some(t))
            } else {
                Err(())
            }
        }
    }
}

fn write_last(p: &PathBuf, t: u64) {
    let _ = fs::write(p, format!("{}:{}", t, sign(t)));
}

/// Tres carpetas distintas donde guardar la "última hora vista"
pub fn dirs_of<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> Vec<PathBuf> {
    let p = app.path();
    [p.app_data_dir(), p.app_cache_dir(), p.app_config_dir()]
        .into_iter()
        .filter_map(|r| r.ok())
        .collect()
}

pub fn check(dirs: &[PathBuf]) -> State {
    let Some(exp) = option_env!("DEMO_EXPIRY_UNIX").and_then(|s| s.parse::<u64>().ok()) else {
        return State::NotDemo;
    };
    let build = option_env!("BUILD_UNIX")
        .and_then(|s| s.parse::<u64>().ok())
        .unwrap_or(0);

    // Evita que el compilador elimine la marca de agua del binario
    let _ = black_box(BUYER);

    let t = now();

    // 1. Reloj anterior a la compilación: imposible en un uso legítimo
    if t + TOLERANCIA < build {
        return State::Blocked;
    }

    // 2. Leer la última hora vista (en todas las ubicaciones)
    let files: Vec<PathBuf> = dirs
        .iter()
        .zip(NOMBRES.iter())
        .map(|(d, n)| {
            let _ = fs::create_dir_all(d);
            d.join(n)
        })
        .collect();

    let mut last = build;
    for f in &files {
        match read_last(f) {
            Ok(Some(v)) => last = last.max(v),
            Ok(None) => {}
            Err(_) => return State::Blocked, // archivo editado a mano
        }
    }

    // 3. Retroceso del reloj detectado
    if t + TOLERANCIA < last {
        return State::Blocked;
    }

    // 4. Registrar y evaluar con la hora "confiable" (nunca menor a la ya vista)
    let trusted = t.max(last);
    for f in &files {
        write_last(f, trusted);
    }

    if trusted >= exp {
        State::Blocked
    } else {
        State::Ok {
            days_left: (exp - trusted + 86_399) / 86_400,
        }
    }
}
