use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::{
    collections::{BTreeMap, HashSet},
    fs,
    io::ErrorKind,
    path::{Component, Path},
};

#[derive(Clone, Debug, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(default, rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct ApprovalSettings {
    pub prompts: PromptMode,
    pub reviewer: Reviewer,
    pub categories: PromptCategories,
    pub files: FileMode,
    pub network: bool,
    pub paths: Vec<PathRule>,
    pub server_default: Option<McpApproval>,
    pub tools: BTreeMap<String, ToolRule>,
    pub external_servers: BTreeMap<String, ExternalMcpRules>,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(default, rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct ExternalMcpRules {
    pub binding: String,
    pub server_default: Option<McpApproval>,
    pub tools: BTreeMap<String, ToolRule>,
}

pub(crate) fn valid_mcp_tool_name(name: &str) -> bool {
    !name.is_empty() && !name.chars().any(char::is_control)
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub(crate) enum PromptMode {
    #[default]
    OnRequest,
    Never,
    Granular,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub(crate) enum Reviewer {
    #[default]
    User,
    AutoReview,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, Serialize)]
#[serde(default, deny_unknown_fields)]
pub(crate) struct PromptCategories {
    sandbox_approval: bool,
    rules: bool,
    skill_approval: bool,
    request_permissions: bool,
    mcp_elicitations: bool,
}

impl Default for PromptCategories {
    fn default() -> Self {
        Self {
            sandbox_approval: true,
            rules: true,
            skill_approval: true,
            request_permissions: true,
            mcp_elicitations: true,
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub(crate) enum FileMode {
    #[default]
    Workspace,
    ReadOnly,
    Custom,
}

#[derive(Clone, Debug, PartialEq, Eq, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct PathRule {
    path: String,
    access: PathAccess,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
enum PathAccess {
    Read,
    Write,
    Deny,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub(crate) enum McpApproval {
    Auto,
    Prompt,
    Writes,
    Approve,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub(crate) enum ToolRule {
    Auto,
    Prompt,
    Writes,
    Approve,
    Disabled,
}

#[derive(Clone, Debug)]
pub(crate) struct TurnAccess {
    pub policy: Value,
    pub reviewer: &'static str,
    pub profile: &'static str,
}

const CHAT_PROFILE: &str = "lotse-chat-access";
const PLAN_PROFILE: &str = "lotse-plan-access";

impl ApprovalSettings {
    pub fn path(home: &Path) -> std::path::PathBuf {
        home.join("approvals-access.json")
    }

    pub fn load(home: &Path) -> Result<Self, String> {
        match fs::read(Self::path(home)) {
            Ok(contents) => {
                let mut settings: Self = serde_json::from_slice(&contents)
                    .map_err(|error| format!("Invalid Approvals & Access settings: {error}"))?;
                settings.validate()?;
                Ok(settings)
            }
            Err(error) if error.kind() == ErrorKind::NotFound => Ok(Self::default()),
            Err(error) => Err(format!("Cannot read Approvals & Access settings: {error}")),
        }
    }

    pub fn validate(&mut self) -> Result<(), String> {
        if self.external_servers.values().any(|rules| !rules.tools.keys().all(|name| valid_mcp_tool_name(name))) {
            return Err("Choose valid MCP tool names.".into());
        }
        if self.paths.len() > 100 {
            return Err("Use at most 100 path rules.".into());
        }
        let mut paths = HashSet::new();
        for rule in &mut self.paths {
            let path = Path::new(&rule.path);
            if rule.path.len() > 4096
                || rule.path.chars().any(|character| {
                    character.is_control()
                        || matches!(character, '*' | '?' | '[' | ']' | '{' | '}' | '\\')
                })
                || !path.is_absolute()
                || path
                    .components()
                    .any(|part| matches!(part, Component::ParentDir))
            {
                return Err(
                    "Each path rule needs an absolute path without wildcards or '..'.".into(),
                );
            }
            let normalized = path.components().collect::<std::path::PathBuf>();
            if normalized == Path::new("/") {
                return Err("Use a specific file or folder, not the filesystem root.".into());
            }
            rule.path = normalized.to_string_lossy().into_owned();
            if !paths.insert(rule.path.clone()) {
                return Err(format!("Use only one rule for {}.", rule.path));
            }
        }
        Ok(())
    }

    pub fn turn(&self, plan: bool) -> TurnAccess {
        TurnAccess {
            policy: match self.prompts {
                PromptMode::OnRequest => json!("on-request"),
                PromptMode::Never => json!("never"),
                PromptMode::Granular => json!({"granular": self.categories}),
            },
            reviewer: match self.reviewer {
                Reviewer::User => "user",
                Reviewer::AutoReview => "auto_review",
            },
            profile: if self.files == FileMode::Custom || self.network {
                if plan { PLAN_PROFILE } else { CHAT_PROFILE }
            } else if plan || self.files == FileMode::ReadOnly {
                ":read-only"
            } else {
                ":workspace"
            },
        }
    }

    pub fn profile_config(&self) -> String {
        let mut config = String::new();
        if !self.defines_profiles() {
            return config;
        }
        for (profile, plan) in [(CHAT_PROFILE, false), (PLAN_PROFILE, true)] {
            config.push_str(&format!("\n[permissions.{profile}]\n"));
            if self.files == FileMode::Custom {
                config.push_str(&format!(
                    "[permissions.{profile}.filesystem]\n\":minimal\" = \"read\"\n"
                ));
                for rule in &self.paths {
                    let access = match (rule.access, plan) {
                        (PathAccess::Read, _) | (PathAccess::Write, true) => "read",
                        (PathAccess::Write, false) => "write",
                        (PathAccess::Deny, _) => "deny",
                    };
                    config.push_str(&format!(
                        "{} = \"{access}\"\n",
                        crate::agent_runtime::toml_string(&rule.path)
                    ));
                }
            } else {
                let parent = if plan || self.files == FileMode::ReadOnly {
                    ":read-only"
                } else {
                    ":workspace"
                };
                config.push_str(&format!("extends = \"{parent}\"\n"));
            }
            config.push_str(&format!(
                "[permissions.{profile}.network]\nenabled = {}\n",
                self.network
            ));
        }
        config
    }

    pub fn defines_profiles(&self) -> bool {
        self.files == FileMode::Custom || self.network
    }

    pub fn apply_mcp(&self, server: &mut Value) {
        apply_mcp_rules(server, self.server_default, &self.tools);
    }
}

impl ExternalMcpRules {
    pub fn apply(&self, server: &mut Value) {
        apply_mcp_rules(server, self.server_default, &self.tools);
    }
}

fn apply_mcp_rules(server: &mut Value, server_default: Option<McpApproval>, rules: &BTreeMap<String, ToolRule>) {
    if let Some(default) = server_default {
        server["default_tools_approval_mode"] = json!(default);
        server["tools"] = json!({});
    }
    for (name, rule) in rules {
        if *rule == ToolRule::Disabled {
            if server.get("disabled_tools").is_none() {
                server["disabled_tools"] = json!([]);
            }
            if let Some(disabled) = server["disabled_tools"].as_array_mut() {
                let name = json!(name);
                if !disabled.contains(&name) {
                    disabled.push(name);
                }
            }
            if let Some(tools) = server["tools"].as_object_mut() {
                tools.remove(name);
            }
        } else {
            server["tools"][name]["approval_mode"] = json!(rule);
        }
    }
}
