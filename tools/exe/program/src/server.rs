// Oda sunucusu: pakette gelen Node.js ile arka planda, penceresiz çalışır.

use std::io::{BufRead, BufReader};
use std::mem::size_of;
use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::{Child, Command, Stdio};
use std::thread;
use std::time::{Duration, Instant};

use windows::Win32::Foundation::HANDLE;
use windows::Win32::System::JobObjects::{
    AssignProcessToJobObject, CreateJobObjectW, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION, JobObjectExtendedLimitInformation, SetInformationJobObject,
};
use windows::Win32::System::Threading::CREATE_NO_WINDOW;

use crate::{Result, dil, log};

pub struct Server {
    pub port: u16,
    child: Child,
    _job: OwnedHandle,
}

impl Server {
    pub fn start(folder: &Path) -> Result<Self> {
        let mut child = Command::new(folder.join("node.exe"))
            .arg("sunucu.mjs")
            .current_dir(folder)
            .env_remove("NODE_OPTIONS")
            .stdin(Stdio::piped()) // kapanınca sunucu odadakilere haber verip biter
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .creation_flags(CREATE_NO_WINDOW.0)
            .spawn()?;
        let job = job(&child)?;

        let errors = BufReader::new(child.stderr.take().ok_or("stderr yok")?);
        thread::spawn(move || errors.split(b'\n').map_while(|l| l.ok()).for_each(|l| log::write(String::from_utf8_lossy(&l).trim_end())));

        let mut lines = BufReader::new(child.stdout.take().ok_or("stdout yok")?).lines();
        let port = lines
            .by_ref()
            .map_while(|line| line.ok())
            .find_map(|line| line.strip_prefix("HAZIR ")?.trim().parse().ok())
            .ok_or_else(|| dil::t("Oda sunucusu başlamadı."))?;
        thread::spawn(move || lines.for_each(drop)); // boru dolup sunucuyu bekletmesin
        Ok(Self { port, child, _job: job })
    }

    pub fn stop(mut self) {
        drop(self.child.stdin.take());
        let limit = Instant::now() + Duration::from_secs(4);
        while Instant::now() < limit {
            if !matches!(self.child.try_wait(), Ok(None)) {
                return;
            }
            thread::sleep(Duration::from_millis(20));
        }
        let _ = self.child.kill();
    }
}

/// Bu program çökse bile sunucu ve davet hattı arkada kalmasın.
fn job(child: &Child) -> Result<OwnedHandle> {
    unsafe {
        let job = OwnedHandle::from_raw_handle(CreateJobObjectW(None, None)?.0);
        let mut limits = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
        limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        let handle = HANDLE(job.as_raw_handle());
        SetInformationJobObject(
            handle,
            JobObjectExtendedLimitInformation,
            (&raw const limits).cast(),
            size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
        )?;
        AssignProcessToJobObject(handle, HANDLE(child.as_raw_handle()))?;
        Ok(job)
    }
}
