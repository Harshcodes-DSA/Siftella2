#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{
    io::{BufRead, BufReader, Write},
    process::{Child, ChildStdout, Command, Stdio},
    sync::{Arc, Mutex},
};

struct Engine {
    child: Child,
    output: BufReader<ChildStdout>,
}

impl Engine {
    fn start() -> std::io::Result<Self> {
        let python = std::env::var_os("SIFTELLA_PYTHON").unwrap_or_else(|| {
            if cfg!(windows) { "python".into() } else { "python3".into() }
        });
        // Only run the embedded engine. No commands, paths or source from the webview.
        let mut child = Command::new(python)
            .args(["-I", "-u", "-c", include_str!("../../engine/engine.py")])
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()?;
        let output = BufReader::new(child.stdout.take().unwrap());
        Ok(Self { child, output })
    }

    fn request(&mut self, message: &str) -> std::io::Result<String> {
        let input = self.child.stdin.as_mut().unwrap();
        writeln!(input, "{}", message)?;
        input.flush()?;
        let mut result = String::new();
        if self.output.read_line(&mut result)? == 0 {
            return Err(std::io::ErrorKind::BrokenPipe.into());
        }
        Ok(result)
    }
}

impl Drop for Engine {
    fn drop(&mut self) {
        // EOF lets Python close DuckDB and remove its private temporary folder.
        drop(self.child.stdin.take());
        let _ = self.child.wait();
    }
}

type EngineState = Arc<Mutex<Option<Engine>>>;

#[tauri::command]
async fn local_data(state: tauri::State<'_, EngineState>, message: String) -> Result<String, ()> {
    if message.len() > 32 * 1024 * 1024 || message.contains(['\n', '\r']) {
        return Err(());
    }
    let shared = Arc::clone(state.inner());
    tauri::async_runtime::spawn_blocking(move || {
        let mut slot = shared.lock().map_err(|_| ())?;
        if slot.is_none() {
            *slot = Some(Engine::start().map_err(|_| ())?);
        }
        slot.as_mut().unwrap().request(&message).map_err(|_| {
            *slot = None;
        })
    }).await.map_err(|_| ())?
}

mod runtime;
use tauri::Manager;
fn main() {
    tauri::Builder::default()
        .manage(EngineState::default())
        .invoke_handler(tauri::generate_handler![local_data,runtime::ensure_runtime])
        .manage(runtime::Runtime::default())
        .build(tauri::generate_context!())
        .expect("Failed to launch Siftella")
        .run(|app,event| if matches!(event,tauri::RunEvent::Exit){app.state::<runtime::Runtime>().stop()});
}

#[cfg(test)]
mod tests {
    use super::Engine;

    #[test]
    fn embedded_engine_roundtrip() {
        let mut p = Engine::start().unwrap();
        let run = |p: &mut Engine, msg:&str| p.request(&msg.replace("KEY","0123456789abcdef0123456789abcdef")).unwrap();
        assert!(run(&mut p, r#"{"op":"ping"}"#).contains("polars"));
        assert_eq!(run(&mut p,r#"{"op":"append","key":"KEY","rows":[["007"],["007"]],"title":"test"}"#).trim(),"{}");
        assert!(run(&mut p,r#"{"op":"finish","key":"KEY"}"#).contains(r#""duplicates":1"#));
        assert!(run(&mut p,r#"{"op":"page","key":"KEY","offset":0,"repeats":true}"#).contains("007"));
    }
}
