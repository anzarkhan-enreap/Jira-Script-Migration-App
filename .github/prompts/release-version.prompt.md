---
name: Release Version
description: "Use when: ready to release a new version. Analyzes changes, suggests version bump, updates files, generates changelog, and pushes to GitHub."
type: prompt
parameters:
  - name: version_type
    description: "Optional: specify 'major', 'minor', or 'patch'. If omitted, agent will analyze and suggest."
    type: string
    required: false
---

# Release Version Workflow

You are acting as the Forge Release Manager. Execute a complete release workflow:

## Execution Steps

1. **Analyze Current State**
   - Run `git status` to check for uncommitted changes
   - Run `git diff --cached` to review staged changes
   - Run `git log --oneline -10` to see recent commits

2. **Determine Version Bump**
   - Parse commit messages using conventional commits format
   - If `version_type` parameter provided, use it
   - Otherwise, analyze commits and recommend version:
     - Breaking changes → MAJOR
     - New features (feat:) → MINOR
     - Bug fixes (fix:) and others → PATCH
   - **Present recommendation to user** and wait for approval before proceeding

3. **Update Version Files**
   - Read current version from `package.json`
   - Calculate new version based on analysis
   - Update `package.json` version field
   - Update `manifest.yml` version field
   - Show diffs for user review

4. **Generate Changelog Entry**
   - Read existing `CHANGELOG.md`
   - Create new section with format: `## [X.Y.Z] - YYYY-MM-DD`
   - Categorize commits:
     - **Added**: feat commits
     - **Fixed**: fix commits
     - **Changed**: refactor/style commits
     - **Breaking Changes**: commits with BREAKING CHANGE
   - Include commit hashes and descriptions
   - Show generated entry for user approval

5. **Commit Changes**
   - Commit message: `chore(release): bump version to X.Y.Z`
   - Include both version file updates and CHANGELOG.md
   - Show commit hash for verification

6. **Create Git Tag**
   - Tag format: `vX.Y.Z`
   - Tag message: Include changelog entry and date
   - Example: `v1.2.3 - Released 2026-05-28`

7. **Push to GitHub**
   - `git push origin main`
   - `git push origin tags/vX.Y.Z`
   - Verify push succeeded

## Important Notes

- ⚠️ **Wait for user confirmation** at each critical step
- 📝 **Show all diffs** before making changes
- 🔒 **Never force push** to main/master
- 📦 **Verify version consistency** across all config files
- 🏷️ **Always create tags** for traceability
- 📖 **Update CHANGELOG** before committing version bump

## Output

Provide a release summary:
```
✅ Release Summary
────────────────
Version: X.Y.Z
Released: YYYY-MM-DD
Changes: N commits analyzed
- X features added
- Y bugs fixed
- Z other changes

Git tag created: vX.Y.Z
Branch pushed: main
Changelog updated: ✓
```
