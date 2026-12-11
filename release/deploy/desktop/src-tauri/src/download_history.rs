use serde::{Deserialize, Serialize};
use std::{fs, io, path::{Path, PathBuf}};

#[derive(Deserialize, Serialize)]
pub struct CompletedDownload {
    pub request_id: String,
    pub account_id: u64,
    pub server: String,
    pub path: PathBuf,
    pub completed_at: u64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum FileStatus {
    Available,
    Missing,
    Unavailable,
}

impl CompletedDownload {
    pub fn belongs_to(&self, server: &str, account_id: u64) -> bool {
        self.server == server && self.account_id == account_id
    }
}

pub fn file_status(path: &Path) -> FileStatus {
    match fs::metadata(path) {
        Ok(metadata) if metadata.is_file() => FileStatus::Available,
        Ok(_) => FileStatus::Missing,
        Err(error) if error.kind() == io::ErrorKind::NotFound => {
            if path.ancestors().last().is_some_and(Path::is_dir) {
                FileStatus::Missing
            } else {
                FileStatus::Unavailable
            }
        }
        Err(_) => FileStatus::Unavailable,
    }
}

pub fn read(path: &Path) -> io::Result<Vec<CompletedDownload>> {
    match fs::read(path) {
        Ok(bytes) => serde_json::from_slice(&bytes).map_err(io::Error::other),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(Vec::new()),
        Err(error) => Err(error),
    }
}

// The caller serializes access across downloads before replacing the saved list.
pub fn append(path: &Path, record: CompletedDownload) -> io::Result<()> {
    let mut records = read(path)?;
    records.retain(|item| {
        item.request_id != record.request_id || !item.belongs_to(&record.server, record.account_id)
    });
    records.push(record);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let temporary = path.with_extension("tmp");
    fs::write(&temporary, serde_json::to_vec(&records).map_err(io::Error::other)?)?;
    fs::rename(temporary, path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn completed_records_survive_reload_and_show_moved_or_deleted_files() -> io::Result<()> {
        let root = std::env::temp_dir().join(format!(
            "course-assistant-history-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir(&root)?;
        let result = (|| {
            let history = root.join("history.json");
            let original = root.join("成绩.xlsx");
            let moved = root.join("改名成绩.xlsx");
            fs::write(&original, "content")?;
            let record = || CompletedDownload {
                request_id: "download-123".into(),
                account_id: 7,
                server: "http://nas.example".into(),
                path: original.clone(),
                completed_at: 100,
            };
            append(&history, record())?;
            append(&history, record())?;
            let records = read(&history)?;
            assert_eq!(records.len(), 1);
            let saved = &records[0];
            assert!(saved.belongs_to("http://nas.example", 7));
            assert!(!saved.belongs_to("http://nas.example", 8));
            assert!(!saved.belongs_to("http://other.example", 7));
            assert_eq!(file_status(&saved.path), FileStatus::Available);
            fs::rename(&original, &moved)?;
            assert_eq!(file_status(&saved.path), FileStatus::Missing);
            fs::rename(&moved, &original)?;
            fs::remove_file(&original)?;
            assert_eq!(file_status(&saved.path), FileStatus::Missing);
            assert_eq!(read(&history)?.len(), 1);
            Ok(())
        })();
        fs::remove_dir_all(root)?;
        result
    }
}
