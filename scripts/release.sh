#!/bin/sh
# Publish a Godspeed update that installed panels will offer to install.
#
#   sh scripts/release.sh 0.2.0 "What changed in this version"
#
# Sets the version in CSXS/manifest.xml, commits and tags it, pushes, and
# creates a GitHub release with Godspeed-<version>.zip attached.
#
# While CHANNEL is "beta", tags are v<version>-beta and titles end in
# "Beta". They are still normal releases, not pre-releases, so GitHub shows
# the newest one as Latest. Set CHANNEL="" for stable releases.
set -e

OWNER="shawnfrostdev"
REPO="$OWNER/Godspeed"
CHANNEL="beta"
VERSION="$1"
NOTES="$2"

if [ -z "$VERSION" ] || [ -z "$NOTES" ]; then
    echo "Usage: sh scripts/release.sh <version> \"<release notes>\"" >&2
    exit 1
fi
case "$VERSION" in
    *[!0-9.]*|.*|*.) echo "Version must look like 1.2.3" >&2; exit 1 ;;
esac

cd "$(dirname "$0")/.."

ACTIVE="$(gh api user -q .login)"
if [ "$ACTIVE" != "$OWNER" ]; then
    echo "Active GitHub account is $ACTIVE, not $OWNER." >&2
    echo "Run: gh auth switch --user $OWNER" >&2
    exit 1
fi
if [ -n "$(git status --porcelain)" ]; then
    echo "Commit or stash your changes before releasing." >&2
    exit 1
fi
if [ -n "$CHANNEL" ]; then
    TAG="v$VERSION-$CHANNEL"
    TITLE="Godspeed $VERSION Beta"
else
    TAG="v$VERSION"
    TITLE="Godspeed $VERSION"
fi

if git rev-parse "$TAG" >/dev/null 2>&1; then
    echo "Tag $TAG already exists." >&2
    exit 1
fi

# Both the bundle and the panel carry the version
sed -i '' -E \
    -e "s/ExtensionBundleVersion=\"[^\"]+\"/ExtensionBundleVersion=\"$VERSION\"/" \
    -e "s/(<Extension Id=\"com.godspeed.ae.panel\" Version=)\"[^\"]+\"/\1\"$VERSION\"/" \
    CSXS/manifest.xml

git add CSXS/manifest.xml
git commit -q -m "Release version $VERSION"
git tag "$TAG"
git push -q origin HEAD "$TAG"

ZIP="$(mktemp -d)/Godspeed-$VERSION.zip"
git archive --format=zip --prefix=Godspeed/ -o "$ZIP" "$TAG"

gh release create "$TAG" "$ZIP" --repo "$REPO" --title "$TITLE" --notes "$NOTES" --latest
echo "Released $TITLE"
