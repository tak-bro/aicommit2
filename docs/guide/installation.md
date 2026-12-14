# Installation

## How do I install aicommit2?

Install aicommit2 with Homebrew (`brew install aicommit2`) on macOS or Linux, or with npm (`npm install -g aicommit2`, Node.js 18 or later). Then configure at least one AI provider and run `aicommit2` in a repository with staged changes.

1. Install _aicommit2_.

   Via Homebrew (recommended for macOS/Linux):

   ```bash
   brew install aicommit2
   ```

   Via npm:

   ```bash
   npm install -g aicommit2
   ```

   > **Note:** For npm installation, the minimum supported version of Node.js is v18. Check your Node.js version with `node --version`.
   > Git 2.13 or later is required (for `.gitattributes`-aware diff filtering).

   > **Note:** Homebrew installation does not include [Copilot SDK](../providers/copilot-sdk.md) support due to its proprietary dependency. Use npm if you need Copilot SDK.

2. Configure your AI provider(s). At least one provider must be configured.

   ### Option A: Interactive setup wizard (recommended)

   ```bash
   aicommit2 setup
   ```

   > **Tip:** The setup wizard guides you through provider selection, API key entry, and model configuration in one step.

   ### Option B: Manual configuration

   ```bash
   aicommit2 config set OPENAI.key="<your key>"
   aicommit2 config set ANTHROPIC.key="<your key>"
   # ... (similar commands for other providers)
   ```

3. Run _aicommit2_ in your Git or Jujutsu repository:

   ```bash
   # For Git repositories
   git add <files...>
   aicommit2

   # Works with Jujutsu too (auto-detected, no staging needed)
   aicommit2
   ```

> **Tip:** Use the `aic2` alias if `aicommit2` is too long for you.

### Alternative Installation Methods

#### Nix Installation

If you use the Nix package manager, aicommit2 can be installed directly using the provided flake:

```bash
# Install temporarily in your current shell
nix run github:tak-bro/aicommit2

# Install permanently to your profile
nix profile install github:tak-bro/aicommit2

# Use the shorter alias
nix run github:tak-bro/aic2 -- --help
```

##### Using in a Flake-based Project

Add aicommit2 to your flake inputs:

```nix
{
  # flake.nix configuration file
  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    aicommit2.url = "github:tak-bro/aicommit2";
  };
  # Rest of your flake.nix file
}
```

```nix
# Somewhere where you define your packages
{pkgs, inputs, ...}:{
  environment.systemPackages = [inputs.aicommit2.packages.x86_64-linux.default];
  # Or home packages
  home.packages = [inputs.aicommit2.packages.x86_64-linux.default];
}
```

##### Development Environment

To enter a development shell with all dependencies:

```bash
nix develop github:tak-bro/aicommit2
```

After setting up with Nix, you'll still need to configure API keys as described in the [Setup](#how-do-i-install-aicommit2) section.

#### From Source

```bash
git clone https://github.com/tak-bro/aicommit2.git
cd aicommit2
npm run build
npm install -g .
```

#### Via VSCode Devcontainer

Add [feature](https://github.com/kvokka/features/tree/main/src/aicommit2) to
your `devcontainer.json` file:

```json
"features": {
  "ghcr.io/kvokka/features/aicommit2:1": {}
}
```

## Upgrading

Check the installed version with:

```bash
aicommit2 --version
```

`aicommit2 doctor` also compares the installed version with the npm registry and prints the upgrade command for your install method. If it's not the [latest version](https://github.com/tak-bro/aicommit2/releases/latest), run:

```bash
# Via Homebrew
brew upgrade aicommit2

# Via npm
npm update -g aicommit2
```
