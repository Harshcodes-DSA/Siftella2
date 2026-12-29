use std::{net::{TcpListener,TcpStream},process::{Command,Child,Stdio},sync::Mutex,time::Duration};
use tauri::Manager;

#[derive(Default)]
pub struct Runtime(Mutex<Option<Child>>);
const HOST:&str="127.0.0.1:11435";
impl Runtime {
    pub fn stop(&self){
        if let Ok(mut slot)=self.0.lock(){
            if let Some(mut child)=slot.take(){
                let _=child.kill();
                let _=child.wait();
            }
        }
    }
}
impl Drop for Runtime { fn drop(&mut self){ self.stop() } }

#[tauri::command]
pub async fn ensure_runtime(app:tauri::AppHandle)->Result<(),String>{
    tauri::async_runtime::spawn_blocking(move || {
        let runtime=app.state::<Runtime>();
        let mut slot=runtime.0.lock().map_err(|_|"Runtime busy")?;
        if let Some(child)=slot.as_mut(){
            if let Ok(None)=child.try_wait(){return Ok(())}
        }
        let base=app.path().resource_dir().map_err(|_|"Missing resource directory")?.join("runtime");
        let exe=base.join(if cfg!(windows){"ollama.exe"}else{"bin/ollama"});
        let data=app.path().app_local_data_dir().map_err(|_|"Storage unavailable")?.join("models");
        std::fs::create_dir_all(&data).map_err(|_|"Cannot create model storage")?;
        drop(TcpListener::bind(HOST).map_err(|_|"Port 11435 is busy. Close other Siftella windows and retry.")?);
        let mut cmd=Command::new(exe);
        #[cfg(windows)]
        { use std::os::windows::process::CommandExt; cmd.creation_flags(0x08000000); }
        let mut child=cmd.arg("serve").env("OLLAMA_HOST",HOST)
            .env("OLLAMA_ORIGINS","tauri://localhost,http://tauri.localhost,https://tauri.localhost")
            .env("OLLAMA_NO_CLOUD","1").env("OLLAMA_MODELS",data)
            .env("OLLAMA_NOHISTORY","1").stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null())
            .spawn().map_err(|_|"Bundled Ollama unavailable. Use the full Siftella desktop package.")?;
        for _ in 0..100 {
            std::thread::sleep(Duration::from_millis(50));
            if !matches!(child.try_wait(),Ok(None)){return Err("Bundled Ollama exited during startup.".into())}
            if TcpStream::connect(HOST).is_ok(){*slot=Some(child);return Ok(())}
        }
        let _=child.kill();let _=child.wait();
        Err("Bundled Ollama did not start in time.".into())
    }).await.map_err(|_|"Runtime unavailable")?
}
