# Forge Release Manager - Quick Reference

## How It Works

The **Forge Release Manager** agent automates your versioning and release workflow. Here's the workflow:

1. **You make changes** to your code
2. **Agent analyzes commits** using conventional commit format
3. **Agent suggests version bump** (MAJOR/MINOR/PATCH)
4. **You approve** the version
5. **Agent updates** version files, CHANGELOG, creates git tag
6. **Agent pushes** everything to GitHub
7. **You get a changelog** for that specific version

## Using the Agent

### Quick Release
Use the `/release-version` prompt:

```
/release-version
```

The agent will:
- Analyze your staged changes
- Suggest a version bump with reasoning
- Ask for confirmation
- Update `package.json` and `manifest.yml`
- Generate/update `CHANGELOG.md`
- Create git commit and tag
- Push to GitHub

### Manual Version Control
Specify the version type explicitly:

```
/release-version major
/release-version minor
/release-version patch
```

## Commit Format Requirements

For the agent to work properly, use **conventional commits**:

```
feat(auth): add OAuth support
fix(ui): resolve button alignment issue
docs: update README with setup steps
refactor(api): simplify request handling
chore(deps): update dependencies
```

### Commit Types → Version Impact

| Type | Version Impact | Example |
|------|---|---|
| `feat:` | MINOR (1.0.0 → 1.1.0) | New features |
| `fix:` | PATCH (1.0.0 → 1.0.1) | Bug fixes |
| `BREAKING CHANGE:` | MAJOR (1.0.0 → 2.0.0) | Incompatible changes |
| `docs:`, `style:`, `refactor:`, `chore:` | No version change | Code maintenance |

## Version Numbers

Your app uses **Semantic Versioning (SemVer)**: `MAJOR.MINOR.PATCH`

- **MAJOR**: Breaking changes (rare)
- **MINOR**: New features, backward-compatible
- **PATCH**: Bug fixes

Example progression:
- 1.0.0 (initial)
- 1.1.0 (added features)
- 1.1.1 (bug fix)
- 2.0.0 (breaking change)

## What Gets Updated

Each release updates:

### `package.json`
```json
{
  "version": "1.2.3"
}
```

### `manifest.yml`
```yaml
version: 1.2.3
```

### `CHANGELOG.md`
```markdown
## [1.2.3] - 2026-05-28

### Added
- New API endpoint for scripts

### Fixed
- Fixed script parsing edge case

[1.2.3]: https://github.com/.../releases/tag/v1.2.3
```

### Git Tags
```
v1.2.3 (on GitHub for easy release tracking)
```

## Viewing Version History

On GitHub, all versions are tagged and released:
- **Releases**: https://github.com/anzark07/jira-script-migration-forgeV4/releases
- **Tags**: https://github.com/anzark07/jira-script-migration-forgeV4/tags
- **CHANGELOG**: Click the CHANGELOG.md file in the repo

Each release tag includes:
- Version number
- Release date
- All changes in that version
- Links to compare with previous version

## Best Practices

1. **Commit frequently** with proper conventional commit format
2. **Keep commits focused** - one feature/fix per commit
3. **Use the agent** to handle all versioning - don't manually edit version numbers
4. **Review diffs** before agent commits - agent will show you everything first
5. **Keep CHANGELOG in sync** - agent handles this automatically
6. **Use git tags** to mark releases - makes finding version history easy

## Example Workflow

```bash
# 1. You make changes to your code
# 2. Stage changes
git add src/newFeature.js

# 3. Trigger release in VS Code
/release-version

# 4. Agent analyzes (finds 2 feat commits)
# → Suggests MINOR version bump: 1.0.0 → 1.1.0

# 5. You approve

# 6. Agent:
#    ✓ Updates package.json to 1.1.0
#    ✓ Updates manifest.yml to 1.1.0
#    ✓ Adds changelog entry with features
#    ✓ Commits: "chore(release): bump version to 1.1.0"
#    ✓ Creates tag: v1.1.0
#    ✓ Pushes to GitHub
#    ✓ Shows release summary

# 7. On GitHub, v1.1.0 appears in releases with full changelog
```

## Troubleshooting

**Q: Agent didn't suggest a version bump?**
- Ensure commits follow conventional format: `type(scope): message`
- Check: `git log --oneline` to see recent commits

**Q: CHANGELOG not updating?**
- Ensure CHANGELOG.md exists (use template above)
- Check format follows Keep a Changelog standard

**Q: Version not updating in manifest.yml?**
- Check the file path and YAML format
- Ensure version field exists

**Q: Tag not pushed?**
- Verify GitHub credentials are configured
- Check network connectivity

## Files Involved

- `.github/agents/forge-release-manager.md` - Main agent instructions
- `.github/prompts/release-version.prompt.md` - Release workflow prompt
- `CHANGELOG.md` - Version history and changes
- `package.json` - App version + metadata
- `manifest.yml` - Forge app version configuration

## Support

This system implements industry standards:
- [Semantic Versioning](https://semver.org/)
- [Conventional Commits](https://www.conventionalcommits.org/)
- [Keep a Changelog](https://keepachangelog.com/)
