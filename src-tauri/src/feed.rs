use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{fs, os::fd::AsRawFd, path::{Path, PathBuf}, sync::{atomic::{AtomicU64, Ordering}, Mutex, MutexGuard}, time::{SystemTime, UNIX_EPOCH}};

static FEED_LOCK: Mutex<()> = Mutex::new(());
static NEXT_ID: AtomicU64 = AtomicU64::new(0);
const MAX_MARKDOWN_LENGTH: usize = 20_000;

fn lock(directory: &Path) -> Result<(MutexGuard<'static, ()>, fs::File), String> {
    let guard = FEED_LOCK.lock().map_err(|error| error.to_string())?;
    fs::create_dir_all(directory).map_err(|error| error.to_string())?;
    let file = fs::OpenOptions::new().create(true).write(true).truncate(false).open(directory.join("feed.lock")).map_err(|error| error.to_string())?;
    if unsafe { libc::flock(file.as_raw_fd(), libc::LOCK_EX) } != 0 {
        return Err(std::io::Error::last_os_error().to_string());
    }
    Ok((guard, file))
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct FeedEntry {
    pub id: String,
    pub task_id: String,
    pub task_title: String,
    pub task_number: Option<u64>,
    pub agent_name: Option<String>,
    pub created_at: u64,
    pub markdown: String,
}

fn repository_file(directory: &Path, repository: &str) -> Result<PathBuf, String> {
    if repository.is_empty() || repository.len() > 4096 || repository.contains('\0') {
        return Err("Invalid repository path".into());
    }
    Ok(directory.join("feed").join(format!("{:x}.json", Sha256::digest(repository.as_bytes()))))
}

fn read_entries(path: &Path) -> Result<Vec<FeedEntry>, String> {
    match fs::read(path) {
        Ok(bytes) => serde_json::from_slice(&bytes).map_err(|error| format!("Invalid feed data: {error}")),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(Vec::new()),
        Err(error) => Err(format!("Cannot read feed: {error}")),
    }
}

fn write_json(path: &Path, value: &impl Serialize) -> Result<(), String> {
    fs::create_dir_all(path.parent().ok_or("Invalid feed path")?).map_err(|error| error.to_string())?;
    let temporary = path.with_extension("json.tmp");
    fs::write(&temporary, serde_json::to_vec(value).map_err(|error| error.to_string())?).map_err(|error| error.to_string())?;
    fs::rename(temporary, path).map_err(|error| error.to_string())
}

fn enabled_unlocked(directory: &Path) -> Result<bool, String> {
    match fs::read(directory.join("feed-settings.json")) {
        Ok(bytes) => serde_json::from_slice(&bytes).map_err(|error| format!("Invalid feed settings: {error}")),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(false),
        Err(error) => Err(format!("Cannot read feed settings: {error}")),
    }
}

pub(crate) fn enabled(directory: &Path) -> Result<bool, String> {
    let _guard = lock(directory)?;
    enabled_unlocked(directory)
}

pub(crate) fn set_enabled(directory: &Path, value: bool) -> Result<(), String> {
    let _guard = lock(directory)?;
    write_json(&directory.join("feed-settings.json"), &value)
}

pub(crate) fn list(directory: &Path, repository: &str) -> Result<Vec<FeedEntry>, String> {
    let _guard = lock(directory)?;
    let mut entries = read_entries(&repository_file(directory, repository)?)?;
    entries.reverse();
    Ok(entries)
}

pub(crate) fn post(directory: &Path, repository: &str, task_id: &str, task_title: &str, task_number: Option<u64>, agent_name: Option<String>, markdown: &str) -> Result<FeedEntry, String> {
    if markdown.trim().is_empty() || markdown.chars().count() > MAX_MARKDOWN_LENGTH {
        return Err(format!("Markdown must contain 1–{MAX_MARKDOWN_LENGTH} characters."));
    }
    let _guard = lock(directory)?;
    if !enabled_unlocked(directory)? { return Err("Feed is disabled.".into()); }
    let path = repository_file(directory, repository)?;
    let mut entries = read_entries(&path)?;
    let timestamp = SystemTime::now().duration_since(UNIX_EPOCH).map_err(|error| error.to_string())?;
    let entry = FeedEntry {
        id: format!("{}-{}-{}", timestamp.as_nanos(), std::process::id(), NEXT_ID.fetch_add(1, Ordering::Relaxed)),
        task_id: task_id.to_owned(), task_title: task_title.to_owned(), task_number, agent_name,
        created_at: timestamp.as_millis().try_into().map_err(|error: std::num::TryFromIntError| error.to_string())?,
        markdown: markdown.to_owned(),
    };
    entries.push(entry.clone());
    write_json(&path, &entries)?;
    Ok(entry)
}

pub(crate) fn delete(directory: &Path, repository: &str, id: &str) -> Result<bool, String> {
    let _guard = lock(directory)?;
    let path = repository_file(directory, repository)?;
    let mut entries = read_entries(&path)?;
    let old_len = entries.len();
    entries.retain(|entry| entry.id != id);
    if entries.len() == old_len { return Ok(false); }
    write_json(&path, &entries)?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn feed_is_opt_in_persistent_and_repository_scoped() {
        let directory = std::env::temp_dir().join(format!("lotse-feed-{}-{}", std::process::id(), NEXT_ID.fetch_add(1, Ordering::Relaxed)));
        assert!(!enabled(&directory).unwrap());
        assert!(post(&directory, "/one", "task", "Title", Some(1), None, "hello").is_err());
        set_enabled(&directory, true).unwrap();
        assert!(post(&directory, "/one", "task", "Title", Some(1), None, "  ").is_err());
        assert!(post(&directory, "/one", "task", "Title", Some(1), None, &"x".repeat(MAX_MARKDOWN_LENGTH + 1)).is_err());
        let entry = post(&directory, "/one", "task", "Title", Some(1), Some("Agent".into()), "**hello**").unwrap();
        assert_eq!(list(&directory, "/one").unwrap()[0].markdown, "**hello**");
        assert!(list(&directory, "/two").unwrap().is_empty());
        set_enabled(&directory, false).unwrap();
        assert!(post(&directory, "/one", "task", "Title", Some(1), None, "later").is_err());
        assert_eq!(list(&directory, "/one").unwrap().len(), 1);
        assert!(delete(&directory, "/one", &entry.id).unwrap());
        assert!(!delete(&directory, "/one", &entry.id).unwrap());
        assert!(list(&directory, "/one").unwrap().is_empty());
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn concurrent_posts_are_not_lost() {
        let directory = std::env::temp_dir().join(format!("lotse-feed-{}-{}", std::process::id(), NEXT_ID.fetch_add(1, Ordering::Relaxed)));
        set_enabled(&directory, true).unwrap();
        std::thread::scope(|scope| {
            for index in 0..20 {
                let directory = &directory;
                scope.spawn(move || { post(directory, "/one", "task", "Title", None, None, &index.to_string()).unwrap(); });
            }
        });
        let entries = list(&directory, "/one").unwrap();
        assert_eq!(entries.len(), 20);
        assert_eq!(entries.iter().map(|entry| &entry.id).collect::<std::collections::HashSet<_>>().len(), 20);
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn concurrent_posts_and_deletes_are_not_lost() {
        let directory = std::env::temp_dir().join(format!("lotse-feed-{}-{}", std::process::id(), NEXT_ID.fetch_add(1, Ordering::Relaxed)));
        set_enabled(&directory, true).unwrap();
        let original: Vec<_> = (0..20).map(|index| post(&directory, "/one", "task", "Title", None, None, &format!("old-{index}")).unwrap()).collect();
        std::thread::scope(|scope| {
            for (index, entry) in original.iter().enumerate() {
                let directory = &directory;
                scope.spawn(move || { assert!(delete(directory, "/one", &entry.id).unwrap()); });
                scope.spawn(move || { post(directory, "/one", "task", "Title", None, None, &format!("new-{index}")).unwrap(); });
            }
        });
        let entries = list(&directory, "/one").unwrap();
        assert_eq!(entries.len(), 20);
        assert!(entries.iter().all(|entry| entry.markdown.starts_with("new-")));
        fs::remove_dir_all(directory).unwrap();
    }
}
