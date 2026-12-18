fn is_assignment(word: &str) -> bool {
    word.split_once('=').is_some_and(|(name, _)| {
        !name.is_empty()
            && name
                .chars()
                .next()
                .is_some_and(|ch| ch.is_ascii_alphabetic() || ch == '_')
            && name
                .chars()
                .all(|ch| ch.is_ascii_alphanumeric() || ch == '_')
    })
}

fn tokenize(command: &str) -> Option<Vec<Vec<String>>> {
    let mut groups: Vec<Vec<String>> = vec![Vec::new()];
    let mut word = String::new();
    let mut started = false;
    let mut quote = None;
    let mut quoted_prefix = false;
    let mut redirect_target = false;
    let mut redirect_pending = false;
    let mut chars = command.chars().peekable();
    while let Some(ch) = chars.next() {
        if ch.is_control() && ch != '\t' || matches!(ch, '`' | '\\') {
            return None;
        }
        if ch == '$' && quote != Some('\'') {
            let next = *chars.peek()?;
            if next == '{' {
                chars.next();
                let mut name = String::new();
                let mut closed = false;
                for part in chars.by_ref() {
                    if part == '}' {
                        closed = true;
                        break;
                    }
                    name.push(part);
                }
                if !closed
                    || name.is_empty()
                    || !name.chars().next()?.is_ascii_alphabetic() && !name.starts_with('_')
                    || !name
                        .chars()
                        .all(|part| part.is_ascii_alphanumeric() || part == '_')
                {
                    return None;
                }
            } else if next.is_ascii_alphabetic() || next == '_' {
                while chars
                    .peek()
                    .is_some_and(|part| part.is_ascii_alphanumeric() || *part == '_')
                {
                    chars.next();
                }
            } else {
                return None;
            }
            word.push('$');
            started = true;
            continue;
        }
        if let Some(delimiter) = quote {
            if ch == delimiter {
                quote = None;
            } else {
                if ch == '='
                    && quoted_prefix
                    && groups.last()?.iter().all(|word| is_assignment(word))
                {
                    return None;
                }
                word.push(ch);
            }
            continue;
        }
        match ch {
            '\'' | '"' => {
                if !word.contains('=') {
                    quoted_prefix = true;
                }
                quote = Some(ch);
                started = true;
            }
            ' ' | '\t' => {
                if started {
                    if redirect_target {
                        word.clear();
                        redirect_target = false;
                    } else {
                        groups.last_mut()?.push(std::mem::take(&mut word));
                    }
                    started = false;
                    quoted_prefix = false;
                }
            }
            '|' | '&' | ';' => {
                if started {
                    if redirect_target {
                        word.clear();
                        redirect_target = false;
                    } else {
                        groups.last_mut()?.push(std::mem::take(&mut word));
                    }
                    started = false;
                    quoted_prefix = false;
                }
                if redirect_target || redirect_pending {
                    return None;
                }
                if groups.last()?.is_empty() {
                    return None;
                }
                if ch == '&' && chars.next_if_eq(&'&').is_none() {
                    return None;
                }
                if ch == '|' {
                    chars.next_if_eq(&'|');
                }
                groups.push(Vec::new());
                if groups.len() > 4 {
                    return None;
                }
            }
            '<' | '>' => {
                if redirect_target || redirect_pending {
                    return None;
                }
                if started {
                    if !word.chars().all(|part| part.is_ascii_digit()) {
                        groups.last_mut()?.push(std::mem::take(&mut word));
                    } else {
                        word.clear();
                    }
                    started = false;
                    quoted_prefix = false;
                }
                if chars.peek() == Some(&ch) {
                    chars.next();
                    if ch == '<' {
                        return None;
                    }
                }
                if chars.next_if_eq(&'&').is_some() {
                    let mut descriptor = String::new();
                    while chars.peek().is_some_and(|part| part.is_ascii_digit()) {
                        descriptor.push(chars.next()?);
                    }
                    if descriptor.is_empty() {
                        return None;
                    }
                    redirect_pending = true;
                } else {
                    redirect_target = true;
                }
            }
            '(' | ')' | '{' | '}' | '#' => return None,
            _ => {
                if redirect_pending {
                    return None;
                }
                if ch == '='
                    && quoted_prefix
                    && groups.last()?.iter().all(|word| is_assignment(word))
                {
                    return None;
                }
                started = true;
                word.push(ch);
            }
        }
        if redirect_pending
            && chars
                .peek()
                .is_none_or(|next| matches!(next, ' ' | '\t' | '|' | ';' | '&'))
        {
            redirect_pending = false;
        }
    }
    if quote.is_some() {
        return None;
    }
    if started {
        if redirect_target {
            redirect_target = false;
        } else {
            groups.last_mut()?.push(word);
        }
    }
    if redirect_target || redirect_pending || groups.last()?.is_empty() {
        return None;
    }
    Some(groups)
}

pub(super) fn label(command: &str) -> Option<String> {
    label_inner(command, 0)
}

fn label_inner(command: &str, depth: usize) -> Option<String> {
    if depth > 2 || command.len() > 16_384 {
        return None;
    }
    let groups = tokenize(command)?;
    let mut labels: Vec<String> = Vec::new();
    for words in groups {
        let words = words
            .iter()
            .skip_while(|word| is_assignment(word))
            .cloned()
            .collect::<Vec<_>>();
        let executable = words.first()?;
        if executable.contains('$') {
            return None;
        }
        let program = executable.rsplit('/').next()?;
        if executable.contains('/')
            && !executable.starts_with('/')
            && executable.strip_prefix("./") != Some(program)
        {
            return None;
        }
        let name = if matches!(program, "sh" | "bash" | "zsh") {
            if words.len() != 3 || !matches!(words[1].as_str(), "-c" | "-lc" | "-cl") {
                return None;
            }
            if words[2].contains('$') {
                return None;
            }
            label_inner(&words[2], depth + 1)?
        } else {
            classify(program, &words[1..])
                .unwrap_or("Shell command")
                .to_owned()
        };
        if !labels.contains(&name) {
            labels.push(name);
        }
    }
    Some(labels.join(" · "))
}

fn classify(program: &str, args: &[String]) -> Option<&'static str> {
    let first = args.first().map(String::as_str).unwrap_or("");
    if program == "command" {
        return (matches!(first, "-v" | "-V") && args.len() == 2).then_some("Locate command");
    }
    let safe_options =
        |options: &[&str]| args[1..].iter().all(|arg| options.contains(&arg.as_str()));
    let help = args
        .iter()
        .any(|arg| matches!(arg.as_str(), "--help" | "-h" | "--version" | "-V"));
    let result = match program {
        "git" => {
            let mut sub = args;
            while let Some(option) = sub.first().map(String::as_str) {
                if option == "--no-pager" {
                    sub = &sub[1..];
                } else if option == "-C" && sub.len() >= 2 {
                    sub = &sub[2..];
                } else {
                    break;
                }
            }
            let cmd = sub.first().map(String::as_str).unwrap_or("");
            let rest = sub.get(1..).unwrap_or_default();
            let only = |allowed: &[&str]| rest.iter().all(|arg| allowed.contains(&arg.as_str()));
            if help {
                "Git · Command"
            } else {
                match cmd {
                    "status"
                        if only(&[
                            "--short",
                            "-s",
                            "--porcelain",
                            "--porcelain=v1",
                            "--porcelain=v2",
                            "--branch",
                            "-b",
                            "--untracked-files=no",
                        ]) =>
                    {
                        "Git · Check working tree"
                    }
                    "diff"
                        if rest.iter().all(|arg| {
                            !arg.starts_with('-')
                                || [
                                    "--stat",
                                    "--cached",
                                    "--staged",
                                    "--name-only",
                                    "--name-status",
                                    "--check",
                                    "--",
                                    "--no-ext-diff",
                                ]
                                .contains(&arg.as_str())
                        }) =>
                    {
                        "Git · Show changes"
                    }
                    "check-ref-format" if rest.len() == 2 && rest[0] == "--branch" => {
                        "Git · Validate branch name"
                    }
                    "log" => "Git · Show history",
                    "show" => "Git · Show object",
                    "branch" => "Git · Branch command",
                    "rev-parse" => "Git · Inspect revision",
                    "remote" => "Git · Remote command",
                    "fetch" => "Git · Fetch",
                    "pull" => "Git · Pull",
                    "push" => "Git · Push",
                    "add" => "Git · Stage changes",
                    "commit" => "Git · Commit",
                    "restore" => "Git · Restore files",
                    "checkout" | "switch" => "Git · Switch or restore",
                    "merge" => "Git · Merge",
                    "rebase" => "Git · Rebase",
                    "tag" => "Git · Tag command",
                    "ls-files" => "Git · List tracked files",
                    "ls-remote" => "Git · Inspect remote refs",
                    "worktree" => "Git · Worktree command",
                    "stash" => "Git · Stash command",
                    _ => "Git · Command",
                }
            }
        }
        "gh" => match first {
            "pr" => "GitHub · Pull requests",
            "issue" => "GitHub · Issues",
            "run" => "GitHub · Workflow runs",
            "workflow" => "GitHub · Workflows",
            "repo" => "GitHub · Repository",
            "auth" => "GitHub · Authentication",
            "api" => "GitHub · API request",
            _ => "GitHub · CLI",
        },
        "pwd" => "Show working directory",
        "cd" => "Change directory",
        "echo" | "printf" => "Shell · Text output",
        "ls" => "List files",
        "cat" => "Read files",
        "head" | "tail" | "less" | "more" => "View file contents",
        "mkdir" => "Create directories",
        "touch" => "Touch files",
        "cp" => "Copy files",
        "mv" => "Move files",
        "rm" | "rmdir" => "Remove files",
        "ln" => "Link files",
        "stat" | "file" | "du" | "df" => "Inspect files",
        "chmod" | "chown" | "chgrp" => "Change file metadata",
        "rg" | "grep" | "egrep" | "fgrep" => "Search files",
        "find" | "fd" => "Find · File tool",
        "sed" => "sed · Text processing",
        "awk" => "awk · Text processing",
        "cut" | "sort" | "uniq" | "tr" | "wc" | "diff" => "Process text",
        "jq" => "jq · JSON processing",
        "ps" | "top" | "pgrep" | "pkill" | "kill" | "lsof" => "Inspect or manage processes",
        "uname" | "whoami" | "id" | "date" | "uptime" => "Inspect system",
        "which" | "whereis" => "Locate command",
        "curl" => "curl · Network request",
        "wget" => "wget · Network request",
        "ssh" | "scp" | "rsync" => "Remote connection or transfer",
        "tar" | "zip" | "unzip" | "gzip" | "gunzip" | "xz" => "Archive · File operation",
        "npm" | "pnpm" | "yarn" | "bun" => {
            let category = match program {
                "npm" => "npm · Package tool",
                "pnpm" => "pnpm · Package tool",
                "yarn" => "yarn · Package tool",
                _ => "bun · Package tool",
            };
            let action = match args {
                [cmd] if cmd == "test" => "test",
                [cmd, script]
                    if cmd == "run"
                        && matches!(script.as_str(), "test" | "typecheck" | "lint" | "build") =>
                {
                    script.as_str()
                }
                [cmd]
                    if program != "npm"
                        && matches!(cmd.as_str(), "typecheck" | "lint" | "build") =>
                {
                    cmd.as_str()
                }
                [cmd] if matches!(cmd.as_str(), "install" | "ci") => "install",
                _ => "",
            };
            match (program, action) {
                ("npm", "test") => "npm · Run tests",
                ("npm", "typecheck") => "npm · Typecheck",
                ("npm", "lint") => "npm · Lint",
                ("npm", "build") => "npm · Build",
                ("npm", "install") => "npm · Install packages",
                ("pnpm", "test") => "pnpm · Run tests",
                ("pnpm", "typecheck") => "pnpm · Typecheck",
                ("pnpm", "lint") => "pnpm · Lint",
                ("pnpm", "build") => "pnpm · Build",
                ("pnpm", "install") => "pnpm · Install packages",
                ("yarn", "test") => "yarn · Run tests",
                ("yarn", "typecheck") => "yarn · Typecheck",
                ("yarn", "lint") => "yarn · Lint",
                ("yarn", "build") => "yarn · Build",
                ("yarn", "install") => "yarn · Install packages",
                ("bun", "test") => "bun · Run tests",
                ("bun", "typecheck") => "bun · Typecheck",
                ("bun", "lint") => "bun · Lint",
                ("bun", "build") => "bun · Build",
                ("bun", "install") => "bun · Install packages",
                _ => category,
            }
        }
        "npx" | "pnpx" | "bunx" => "Package · Run tool",
        "node" => "Node.js · Runtime",
        "tsx" | "ts-node" | "tsc" => "TypeScript · Tool",
        "eslint" | "biome" | "stylelint" | "ruff" | "flake8" | "pylint" | "clippy" => {
            "Lint · Code check"
        }
        "prettier" | "black" | "isort" | "rustfmt" | "gofmt" => "Format · Code tool",
        "vitest" | "jest" | "mocha" | "playwright" | "pytest" | "tox" => "Tests · Test runner",
        "cargo"
            if first == "test"
                && safe_options(&[
                    "--workspace",
                    "--all",
                    "--all-targets",
                    "--quiet",
                    "-q",
                    "--lib",
                ])
                && !help =>
        {
            "Cargo · Run Rust tests"
        }
        "cargo" if first == "check" && !help => "Cargo · Check Rust code",
        "cargo" if first == "build" && !help => "Cargo · Build Rust code",
        "cargo" if first == "clippy" && !help => "Cargo · Lint Rust code",
        "cargo" if first == "fmt" && !help => "Cargo · Format Rust code",
        "cargo" => "Cargo · Rust tool",
        "rustc" | "rustup" => "Rust · Tool",
        "python" | "python3" | "python3.11" | "python3.12" | "python3.13"
            if first == "-m"
                && args
                    .get(1)
                    .is_some_and(|module| module == "pytest" || module == "unittest")
                && !help =>
        {
            "Python · Run tests"
        }
        "python" | "python3" | "python3.11" | "python3.12" | "python3.13" => "Python · Runtime",
        "pip" | "pip3" | "uv" | "poetry" => "Python · Package tool",
        "go" if first == "test" && !help => "Go · Run tests",
        "go" if first == "build" && !help => "Go · Build",
        "go" if first == "vet" && !help => "Go · Analyze code",
        "go" => "Go · Tool",
        "ruby" | "gem" | "bundle" | "bundler" | "rake" => "Ruby · Tool",
        "java" | "javac" | "mvn" | "mvnw" | "gradle" | "gradlew" => "Java · Build tool",
        "swift" if first == "test" && !help => "Swift · Run tests",
        "swift" if first == "build" && !help => "Swift · Build",
        "swift" | "swiftc" => "Swift · Tool",
        "xcodebuild" | "xcrun" => "Xcode · Tool",
        "adb" | "fastboot" => "Android · Device tool",
        "make" | "gmake" | "cmake" | "ninja" => "Build · Tool",
        "docker" | "docker-compose" | "podman" => "Containers · Tool",
        "kubectl" | "helm" => "Kubernetes · Tool",
        _ => return None,
    };
    Some(if help { "Command · Tool" } else { result })
}

#[cfg(test)]
mod tests {
    use super::label;

    #[test]
    fn maps_common_tools_and_complete_chains() {
        for (command, expected) in [
            (
                "/usr/bin/git -C /private status --short",
                "Git · Check working tree",
            ),
            ("git diff --stat HEAD", "Git · Show changes"),
            (
                "git check-ref-format --branch feature/private",
                "Git · Validate branch name",
            ),
            ("git log --oneline -5", "Git · Show history"),
            ("git rev-parse HEAD", "Git · Inspect revision"),
            ("gh pr view 123", "GitHub · Pull requests"),
            ("gh issue list", "GitHub · Issues"),
            ("pwd", "Show working directory"),
            ("echo secret", "Shell · Text output"),
            ("printf '%s' secret", "Shell · Text output"),
            ("command -v secret", "Locate command"),
            ("command -V secret", "Locate command"),
            ("rm --help", "Command · Tool"),
            ("cd /secret", "Change directory"),
            ("ls -la /secret", "List files"),
            ("cat /secret", "Read files"),
            ("mkdir -p /secret", "Create directories"),
            ("cp a b", "Copy files"),
            ("mv a b", "Move files"),
            ("rm -rf a", "Remove files"),
            ("rg --files", "Search files"),
            ("find . -name secret", "Find · File tool"),
            ("sed -i '' secret", "sed · Text processing"),
            ("awk '{print secret}' file", "awk · Text processing"),
            ("jq '.secret' file", "jq · JSON processing"),
            ("ps aux", "Inspect or manage processes"),
            ("uname -a", "Inspect system"),
            ("curl -fsS https://secret.invalid", "curl · Network request"),
            ("tar -czf secret.tar.gz dir", "Archive · File operation"),
            ("npm test", "npm · Run tests"),
            ("npm run typecheck", "npm · Typecheck"),
            ("npm run build", "npm · Build"),
            ("npm run lint", "npm · Lint"),
            ("pnpm test", "pnpm · Run tests"),
            ("yarn build", "yarn · Build"),
            ("bun install", "bun · Install packages"),
            ("npx vitest run", "Package · Run tool"),
            ("node secret.js", "Node.js · Runtime"),
            ("tsc --noEmit", "TypeScript · Tool"),
            ("eslint src", "Lint · Code check"),
            ("prettier --check src", "Format · Code tool"),
            ("pytest -q", "Tests · Test runner"),
            ("cargo test --workspace", "Cargo · Run Rust tests"),
            ("rustc main.rs", "Rust · Tool"),
            ("python3 -m pytest", "Python · Run tests"),
            ("pip install pkg", "Python · Package tool"),
            ("uv run pytest", "Python · Package tool"),
            ("go test ./...", "Go · Run tests"),
            ("bundle exec rake", "Ruby · Tool"),
            ("./gradlew test", "Java · Build tool"),
            ("mvn test", "Java · Build tool"),
            ("swift test", "Swift · Run tests"),
            ("xcodebuild test -scheme App", "Xcode · Tool"),
            ("xcrun simctl list", "Xcode · Tool"),
            ("adb devices", "Android · Device tool"),
            ("make test", "Build · Tool"),
            ("cmake --build build", "Build · Tool"),
            ("docker compose ps", "Containers · Tool"),
            ("kubectl get pods", "Kubernetes · Tool"),
            (
                "git status && cat secret",
                "Git · Check working tree · Read files",
            ),
            ("rg secret file | wc -l", "Search files · Process text"),
            (
                "bash -lc 'git status && npm test'",
                "Git · Check working tree · npm · Run tests",
            ),
            ("git status; git status", "Git · Check working tree"),
            ("npm run secret", "npm · Package tool"),
            ("git status --help", "Command · Tool"),
        ] {
            assert_eq!(label(command).as_deref(), Some(expected), "{command}");
        }
    }

    #[test]
    fn recognizes_safe_shell_parts_without_exposing_arguments() {
        for (command, expected) in [
            (
                "npm test 2>&1 | tail -20",
                "npm · Run tests · View file contents",
            ),
            ("CI=1 npm test", "npm · Run tests"),
            (
                "cd \"$PWD\" && npm test",
                "Change directory · npm · Run tests",
            ),
            (
                "git status && custom-tool secret",
                "Git · Check working tree · Shell command",
            ),
            (
                "custom-tool secret | npm test",
                "Shell command · npm · Run tests",
            ),
            (
                "TOKEN=secret git status > '$TOKEN'",
                "Git · Check working tree",
            ),
            ("cat \"${SECRET}\" 2>>private", "Read files"),
            (
                "sh -c 'git status && unknown secret'",
                "Git · Check working tree · Shell command",
            ),
        ] {
            let result = label(command).unwrap();
            assert_eq!(result, expected);
            assert!(!result.contains("secret") && !result.contains("private"));
        }
        for command in [
            "$PROGRAM test",
            "${PROGRAM} test",
            "git status && $PROGRAM test",
            "git status $(secret)",
            "git status ${SECRET:-private}",
            "git status ${SECRET",
            "git status <<EOF",
            "git status >",
            "git status 2>&$FD",
            "sh -c \"$SECRET\"",
            "sh -c 'git status' extra",
            "git status && 'unterminated",
            "'CI=1' npm test",
            "git status > file; ; npm test",
        ] {
            assert_eq!(label(command), None);
        }
    }

    #[test]
    fn rejects_ambiguous_shell_without_leaking_input() {
        for command in [
            "git status &",
            "git status ||",
            "git\nstatus",
            "git status # secret",
            "git status $(secret)",
            "git status `secret`",
            "git status \\\"secret\\\"",
            "sh -c 'git status' extra",
            "sh -c 'unterminated",
            "./secret/git status",
            "git status; ; rm secret",
            "git status | cat | cat | cat | cat",
            "(git status)",
            "{ git status; }",
        ] {
            assert_eq!(label(command), None, "{command}");
        }
        for command in [
            "git diff secret-token",
            "cat /private/secret",
            "npm run private-script",
            "curl 'https://secret.invalid/key'",
            "echo secret-token",
            "printf '%s' private-token",
            "command -V private-token",
        ] {
            let result = label(command).unwrap();
            for secret in ["secret", "private", "https", "token"] {
                assert!(!result.contains(secret));
            }
        }
    }
}
